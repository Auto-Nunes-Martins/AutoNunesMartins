<script lang="ts">
  import { credentialViewport } from '$lib/account/credentialViewport';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import { onDestroy, tick } from 'svelte';
  import { useClerkContext } from 'svelte-clerk';
  import { goto } from '$app/navigation';
  import { Trash2, TriangleAlert } from 'lucide-svelte';
  import Button from '$lib/components/common/Button.svelte';
  import AccountVerification from './AccountVerification.svelte';
  import {
    accountErrors,
    accountFailure,
    accountSettings,
    canDeleteSelf,
    needsReverification,
    verificationLevel,
    type AccountUser,
  } from '$lib/account/profile';
  import { clearFormErrors, showFormErrors } from '$lib/forms/formFeedback';
  import { listNavigationCache } from '$lib/lists/navigationCache';
  import { crmPath } from '$lib/paths';
  let {
    disabled = false,
    onbusychange,
  }: { disabled?: boolean; onbusychange?: (busy: boolean) => void } = $props();
  const ctx = useClerkContext();
  const allowed = $derived(!!ctx.user && canDeleteSelf(ctx.user, accountSettings(ctx.clerk)));
  let dialog: HTMLDialogElement;
  let form: HTMLFormElement;
  let verification: AccountVerification;
  let account = $state<AccountUser | null>(null);
  let identityLabel = $state('');
  let accountId = '';
  let sessionId = '';
  let opener = $state<HTMLButtonElement>();
  let generation = 0;
  let active = true;
  let phrase = $state('');
  let acknowledged = $state(false);
  let message = $state('');
  let phase = $state<
    'closed' | 'confirm' | 'verifying' | 'deleting' | 'uncertain' | 'checking' | 'deleted'
  >('closed');
  const working = $derived(['verifying', 'deleting', 'checking'].includes(phase));
  const sameIdentity = () =>
    !!accountId && ctx.user?.id === accountId && ctx.session?.id === sessionId;
  const stillAllowed = () => !!ctx.user && canDeleteSelf(ctx.user, accountSettings(ctx.clerk));
  function reset() {
    phrase = '';
    acknowledged = false;
    account = null;
    accountId = '';
    sessionId = '';
    identityLabel = '';
  }
  function cancel() {
    if (['deleting', 'checking', 'uncertain', 'deleted'].includes(phase)) return;
    const restore = active && sameIdentity();
    const token = ++generation;
    verification?.cancel();
    dialog?.close();
    phase = 'closed';
    reset();
    onbusychange?.(false);
    if (restore)
      void tick().then(() => {
        if (active && token === generation && opener?.isConnected && !opener.disabled)
          opener.focus({ preventScroll: true });
      });
  }
  onDestroy(() => {
    active = false;
    generation++;
    verification?.cancel();
    reset();
    onbusychange?.(false);
  });
  $effect(() => {
    const id = ctx.user?.id,
      currentSession = ctx.session?.id;
    // A completed deletion clears the identity. A different identity must never
    // inherit a pending confirmation or a verification retry.
    if (
      account &&
      (id !== accountId || currentSession !== sessionId) &&
      ['confirm', 'verifying'].includes(phase)
    )
      cancel();
  });
  async function open() {
    if (disabled || !allowed || !ctx.user || !ctx.session || phase !== 'closed') return;
    generation++;
    account = ctx.user;
    accountId = ctx.user.id;
    sessionId = ctx.session.id;
    identityLabel =
      ctx.user.primaryEmailAddress?.emailAddress ||
      ctx.user.username ||
      ctx.user.fullName ||
      ctx.user.id;
    phrase = '';
    acknowledged = false;
    message = '';
    phase = 'confirm';
    onbusychange?.(true);
    await tick();
    clearFormErrors(form);
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector<HTMLElement>('#account-delete-title')?.focus({ preventScroll: true });
  }
  async function goToEntry(deleted: boolean) {
    if (ctx.user && ctx.user.id !== accountId) {
      message = 'A conta aberta mudou. A conta atualmente aberta não foi alterada.';
      return;
    }
    // User.delete emits Clerk's UserSignOut event. Finish only the captured
    // session if it is still active; never sign out another signed-in identity.
    if (ctx.session?.id === sessionId) {
      try {
        await ctx.clerk?.signOut({ sessionId });
      } catch {
        message = deleted
          ? 'Conta eliminada. Não foi possível terminar a sessão no navegador. Abre a página de entrada.'
          : 'Não foi possível terminar a sessão. Abre a página de entrada para confirmar o acesso.';
        return;
      }
    }
    listNavigationCache.clear(401);
    try {
      await goto(crmPath(deleted ? '/?conta=eliminada' : '/'), {
        replaceState: true,
        invalidateAll: true,
      });
    } catch {
      message = deleted
        ? 'Conta eliminada. Abre a página de entrada para continuar.'
        : 'Abre a página de entrada para confirmar o acesso.';
    }
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (phase !== 'confirm' || !account || !sameIdentity() || !stillAllowed()) return;
    clearFormErrors(form);
    const issues = [];
    if (phrase.trim() !== 'ELIMINAR')
      issues.push({
        path: ['deleteConfirmation'],
        message: 'Escreve ELIMINAR para confirmar esta ação.',
      });
    if (!acknowledged)
      issues.push({
        path: ['sharedAccess'],
        message:
          'Confirma que compreendes a perda de acesso nas aplicações que partilham esta conta.',
      });
    if (issues.length) {
      showFormErrors(form, { issues });
      return;
    }
    const target = account,
      attempt = generation;
    phase = 'deleting';
    message = '';
    try {
      try {
        await target.delete();
      } catch (error) {
        if (!needsReverification(error)) throw error;
        phase = 'verifying';
        const verified = await verification.verify(verificationLevel(error));
        if (!active || attempt !== generation) return;
        if (!verified) {
          phase = 'confirm';
          showFormErrors(form, { error: 'Confirmação cancelada. A conta não foi eliminada.' });
          return;
        }
        if (!sameIdentity() || !stillAllowed()) {
          cancel();
          return;
        }
        // Only retry a request explicitly rejected before mutation by Clerk,
        // after completing the requested step-up. Never retry an unknown result.
        phase = 'deleting';
        await target.delete();
      }
      if (!active || attempt !== generation) return;
      phase = 'deleted';
      phrase = '';
      acknowledged = false;
      message =
        'A conta de acesso foi eliminada. Os dados e o histórico da empresa foram preservados.';
      await goToEntry(true);
    } catch (error) {
      if (!active || attempt !== generation) return;
      if (accountErrors(error).length) {
        phase = 'confirm';
        showFormErrors(form, {
          ...accountFailure(error),
          error: 'Não foi possível eliminar a conta.',
        });
      } else {
        phase = 'uncertain';
        message =
          'O pedido foi enviado, mas não foi possível confirmar o resultado. Não será repetido automaticamente. Verifica o estado da conta antes de continuar.';
      }
    }
  }
  async function checkAccount() {
    if (phase !== 'uncertain' || !account) return;
    phase = 'checking';
    try {
      const result = await account.reload();
      if (!active) return;
      if (result.id !== accountId || !sameIdentity()) throw new Error('Identity changed');
      phase = 'confirm';
      message =
        'A conta continua disponível. Nenhum novo pedido de eliminação foi enviado. Podes cancelar ou confirmar de novo.';
    } catch {
      if (active) {
        phase = 'uncertain';
        message =
          'Ainda não foi possível confirmar o estado. Uma sessão terminada não prova que a conta foi eliminada. Volta à entrada para verificar o acesso. Não foi enviado outro pedido de eliminação.';
      }
    }
  }
</script>

{#if ctx.isLoaded && ctx.user}
  <section
    class="account-danger-zone status-surface"
    data-tone="danger"
    aria-labelledby="account-delete-heading"
  >
    <div>
      <h2 id="account-delete-heading">
        <TriangleAlert size={16} aria-hidden="true" />Eliminar conta
      </h2>
      <p>
        Elimina a tua conta de acesso, incluindo nas outras aplicações e no ambiente de teste que a
        partilham. No CRM, as viaturas, clientes, vendas, fotografias e histórico da empresa são
        preservados.
      </p>
    </div>
    {#if allowed}<button
        bind:this={opener}
        class="account-delete-action status-surface-action"
        type="button"
        disabled={disabled || phase !== 'closed'}
        onclick={open}><Trash2 size={15} aria-hidden="true" />Eliminar a minha conta</button
      >
    {:else}<p>
        A eliminação da própria conta não está permitida para este acesso. Esta opção tem de ser
        disponibilizada pelo responsável pela configuração das contas.
      </p>{/if}
  </section>
{/if}
<dialog
  use:credentialViewport
  bind:this={dialog}
  class="account-delete-dialog crm-dialog-motion crm-entry"
  aria-labelledby="account-delete-title"
  oncancel={(e) => {
    e.preventDefault();
    cancel();
  }}
>
  <form bind:this={form} class="account-form" onsubmit={submit} novalidate>
    <span class="account-eyebrow">Eliminar conta de acesso</span>
    <h2 id="account-delete-title" tabindex="-1">Esta ação é permanente</h2>
    <p>Conta a eliminar: <strong>{identityLabel}</strong></p>
    <p>
      Deixas de poder entrar com esta identidade no CRM, nas outras aplicações e no ambiente de
      teste que usam a mesma conta de acesso.
    </p>
    <p>
      No CRM, esta ação não apaga viaturas, clientes, vendas, fotografias nem histórico da empresa.
      As referências e a auditoria do trabalho realizado são preservadas.
    </p>
    {#if message}<p role="status">{message}</p>{/if}
    {#if phase === 'deleted'}<Button onclick={() => goToEntry(true)}>Ir para a entrada</Button>
    {:else if phase === 'uncertain' || phase === 'checking'}<div class="account-actions">
        <Button variant="outline" loading={phase === 'checking'} onclick={checkAccount}
          >Verificar estado da conta</Button
        ><Button variant="ghost" disabled={working} onclick={() => goToEntry(false)}
          >Voltar à entrada</Button
        >
      </div>
    {:else}
      <fieldset disabled={working}>
        <label for="account-delete-confirmation">Escreve ELIMINAR para confirmar</label><input
          id="account-delete-confirmation"
          name="deleteConfirmation"
          autocomplete="off"
          spellcheck="false"
          bind:value={phrase}
        />
        <label class="account-check"
          ><input name="sharedAccess" type="checkbox" bind:checked={acknowledged} />Compreendo que
          também perco o acesso nas aplicações que partilham esta conta.</label
        >
      </fieldset>
      <div class="account-actions">
        <Button variant="outline" disabled={phase === 'deleting'} onclick={cancel}
          >Manter a conta</Button
        ><Button variant="danger" type="submit" loading={working} disabled={working}
          >Eliminar definitivamente a minha conta</Button
        >
      </div>
    {/if}
  </form>
  <DialogDismiss
    ondismiss={cancel}
    disabled={['deleting', 'checking', 'uncertain', 'deleted'].includes(phase)}
  />
</dialog>
<AccountVerification bind:this={verification} />

<style>
  .account-danger-zone {
    margin-top: 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: clamp(14px, 1.65vw, 22px);
    border-radius: var(--radius-card);
  }
  .account-danger-zone h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 650;
    color: var(--status-foreground);
    margin: 0 0 6px;
  }
  .account-danger-zone p {
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.7;
    max-width: 75ch;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .account-delete-dialog h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 720 clamp(21px, 4vw, 24px)/1.2 var(--font-display);
    margin: 6px 0 10px;
    color: var(--color-danger);
  }
  .account-delete-dialog p {
    font-size: 13px;
    line-height: 1.7;
    color: var(--color-text-muted);
    max-width: 85ch;
    overflow-wrap: anywhere;
  }
  strong {
    color: var(--color-text);
  }
  .account-delete-dialog {
    inset: var(--challenge-top, 0) 0 var(--challenge-bottom, 0);
    margin: auto;
    overscroll-behavior: contain;
    scroll-padding-block: 16px;
    max-width: none;
    width: min(550px, calc(100vw - 24px));
    max-height: calc(var(--challenge-height, 100dvh) - 24px);
    overflow: auto;
    padding: 0;
    border: none;
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  .account-delete-dialog :global(.dialog-dismiss) {
    width: 44px;
    height: 44px;
    inset: 5px 5px auto auto;
    border-radius: 50%;
  }
  .account-delete-dialog :global(.account-actions .crm-action) {
    height: auto;
    min-height: 44px;
    padding-block: 10px;
    white-space: normal;
    line-height: 1.35;
    max-width: 100%;
  }
  @media (max-width: 490px) {
    .account-delete-dialog :global(.account-actions .crm-action) {
      width: 100%;
    }
  }
  .account-delete-dialog::backdrop {
    background: #0009;
    backdrop-filter: blur(3px);
  }
  @media (max-width: 600px) {
    .account-danger-zone {
      flex-direction: column;
      align-items: start;
      gap: 14px;
    }
    .account-delete-action {
      min-height: 44px;
    }
  }
</style>
