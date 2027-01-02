<script lang="ts">
  import { credentialViewport } from '$lib/account/credentialViewport';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import { onDestroy, tick } from 'svelte';
  import { useClerkContext } from 'svelte-clerk';
  import Button from '$lib/components/common/Button.svelte';
  import { accountFailure, type Verification } from '$lib/account/profile';
  import { clearFormErrors, showFormErrors } from '$lib/forms/formFeedback';
  const ctx = useClerkContext();
  const uid = $props.id();
  let title: HTMLHeadingElement;
  let input = $state<HTMLInputElement>();

  async function focusStep(token: number, target: 'code' | 'method') {
    await tick();
    if (token !== request || !dialog?.open || busy) return;
    const active = document.activeElement;
    if (
      active &&
      ![document.body, dialog, title].includes(active as HTMLElement) &&
      !active.closest('.account-factor-options')
    )
      return;
    const next =
      target === 'code'
        ? input
        : dialog.querySelector<HTMLButtonElement>('.account-factor-options button');
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  let dialog: HTMLDialogElement;
  let form: HTMLFormElement;
  let resource = $state<Verification | null>(null);
  let selected = $state('');
  let secret = $state('');
  let busy = $state(false);
  let notice = $state('');
  let request = 0;
  let settle: ((ok: boolean) => void) | null = null;
  const second = $derived(resource?.status === 'needs_second_factor');
  const factors = $derived(
    second ? (resource?.supportedSecondFactors ?? []) : (resource?.supportedFirstFactors ?? []),
  );
  const factor = $derived(factors.find((_, i) => String(i) === selected));
  const labels: Record<string, string> = {
    password: 'Palavra-passe',
    email_code: 'Código por email',
    phone_code: 'Código por SMS',
    totp: 'Aplicação autenticadora',
    backup_code: 'Código de recuperação',
    passkey: 'Chave de acesso',
  };
  const supported = (strategy: string) => strategy in labels;
  export function cancel() {
    request++;
    secret = '';
    resource = null;
    selected = '';
    busy = false;
    dialog?.close();
    settle?.(false);
    settle = null;
  }
  onDestroy(cancel);
  export async function verify(
    level: 'first_factor' | 'second_factor' | 'multi_factor',
  ): Promise<boolean> {
    cancel();
    const current = ++request;
    const result = new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    await tick();
    if (current !== request || !dialog?.isConnected) return result;
    clearFormErrors(form);
    dialog.showModal();
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
    busy = true;
    notice = 'A preparar a confirmação de identidade…';
    try {
      if (!ctx.session) throw new Error('Session unavailable');
      const response = await ctx.session.startVerification({ level });
      if (current !== request) return result;
      resource = response;
      notice = '';
      if (response.status === 'complete') complete();
    } catch {
      if (current === request)
        notice = 'Não foi possível iniciar a confirmação. Fecha a janela e tenta de novo.';
    } finally {
      if (current === request) busy = false;
    }
    if (current === request && resource) void focusStep(current, 'method');
    return result;
  }
  function complete() {
    secret = '';
    dialog.close();
    settle?.(true);
    settle = null;
    resource = null;
    selected = '';
  }
  async function choose(index: string) {
    if (busy || !ctx.session) return;
    const current = request;
    selected = index;
    secret = '';
    notice = '';
    clearFormErrors(form);
    const choice = factors[Number(index)];
    if (!choice) return;
    busy = true;
    try {
      if (choice.strategy === 'email_code') {
        await ctx.session.prepareFirstFactorVerification({
          strategy: 'email_code',
          emailAddressId: choice.emailAddressId,
        });
      } else if (choice.strategy === 'phone_code') {
        if (second)
          await ctx.session.prepareSecondFactorVerification({
            strategy: 'phone_code',
            phoneNumberId: choice.phoneNumberId,
          });
        else
          await ctx.session.prepareFirstFactorVerification({
            strategy: 'phone_code',
            phoneNumberId: choice.phoneNumberId,
          });
      }
      if (current === request && ['email_code', 'phone_code'].includes(choice.strategy))
        notice = 'Código enviado.';
    } catch (error) {
      if (current === request) {
        selected = '';
        showFormErrors(form, accountFailure(error, 'verification'));
      }
    } finally {
      if (current === request) busy = false;
    }
    if (current === request && selected === index && choice.strategy !== 'passkey')
      void focusStep(current, 'code');
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !ctx.session || !factor) return;
    clearFormErrors(form);
    if (!secret.trim() && factor.strategy !== 'passkey') {
      showFormErrors(form, {
        issues: [{ path: ['verification'], message: 'Preenche a confirmação de identidade.' }],
      });
      return;
    }
    const current = request;
    busy = true;
    try {
      let response: Verification;
      if (factor.strategy === 'passkey' && !second)
        response = await ctx.session.verifyWithPasskey();
      else if (factor.strategy === 'password' && !second)
        response = await ctx.session.attemptFirstFactorVerification({
          strategy: 'password',
          password: secret,
        });
      else if (second && ['phone_code', 'totp', 'backup_code'].includes(factor.strategy)) {
        response = await ctx.session.attemptSecondFactorVerification({
          strategy: factor.strategy as 'phone_code' | 'totp' | 'backup_code',
          code: secret.trim(),
        });
      } else if (factor.strategy === 'email_code' || factor.strategy === 'phone_code') {
        response = await ctx.session.attemptFirstFactorVerification({
          strategy: factor.strategy,
          code: secret.trim(),
        });
      } else throw new Error('Unsupported verification');
      if (current !== request) return;
      secret = '';
      resource = response;
      if (response.status === 'complete') complete();
      else {
        selected = '';
        notice = 'Falta o segundo fator de autenticação.';
      }
    } catch (error) {
      if (current === request) showFormErrors(form, accountFailure(error, 'verification'));
    } finally {
      if (current === request) busy = false;
    }
    if (current === request && !selected && second) void focusStep(current, 'method');
  }
</script>

<dialog
  use:credentialViewport
  bind:this={dialog}
  class="account-verification crm-dialog-motion crm-entry"
  aria-labelledby={uid + '-verify-title'}
  oncancel={(e) => {
    e.preventDefault();
    cancel();
  }}
>
  <form bind:this={form} onsubmit={submit} novalidate class="account-form">
    <span class="account-eyebrow">Segurança da conta</span>
    <h2 id={uid + '-verify-title'} bind:this={title} tabindex="-1">Confirma a tua identidade</h2>
    <p>
      Esta alteração exige uma confirmação adicional. O formulário continua preenchido se
      cancelares.
    </p>
    {#if notice}<p role="status">{notice}</p>{/if}
    {#if resource && resource.status !== 'complete'}
      <fieldset disabled={busy}>
        <legend>{second ? 'Segundo fator' : 'Escolhe como confirmar'}</legend>
        <div class="account-factor-options">
          {#each factors as option, i}
            {#if supported(option.strategy)}
              <button
                type="button"
                aria-pressed={selected === String(i)}
                onclick={() => choose(String(i))}
              >
                <span>{labels[option.strategy]}</span>
                {#if 'safeIdentifier' in option && option.safeIdentifier}<small
                    >{option.safeIdentifier}</small
                  >{/if}
              </button>
            {/if}
          {/each}
        </div>
        {#if !factors.some((f) => supported(f.strategy))}
          <p>
            Esta conta exige um método que esta página ainda não suporta. Cancela e volta a iniciar
            sessão com o método da tua organização antes de repetir a alteração.
          </p>
        {/if}
        {#if factor && factor.strategy !== 'passkey'}
          <label for={uid + '-verify-field'}
            >{factor.strategy === 'password'
              ? 'Palavra-passe atual'
              : 'Código de confirmação'}</label
          >
          <input
            bind:this={input}
            id={uid + '-verify-field'}
            inputmode={['totp', 'phone_code', 'email_code'].includes(factor.strategy)
              ? 'numeric'
              : undefined}
            name="verification"
            type={factor.strategy === 'password' ? 'password' : 'text'}
            autocomplete={factor.strategy === 'password' ? 'current-password' : 'one-time-code'}
            bind:value={secret}
          />
          {#if ['email_code', 'phone_code'].includes(factor.strategy)}<button
              class="account-text-action"
              type="button"
              onclick={() => choose(selected)}>Reenviar código</button
            >{/if}
        {/if}
      </fieldset>
    {/if}
    <div class="account-actions">
      <button type="button" class="cancel-check" onclick={cancel} aria-label="Cancelar confirmação"
        >Cancelar</button
      >
      {#if factor}<Button type="submit" loading={busy}
          ><span>Confirmar<span class="identity-term">&nbsp;identidade</span></span></Button
        >{/if}
    </div>
  </form>
  <DialogDismiss ondismiss={cancel} />
</dialog>

<style>
  .account-verification {
    inset: var(--challenge-top, 0) 0 var(--challenge-bottom, 0);
    margin: auto;
    width: min(480px, calc(100vw - 24px));
    max-width: none;
    overscroll-behavior: contain;
    scroll-padding-block: 16px;
    max-height: calc(var(--challenge-height, 100dvh) - 24px);
    overflow: auto;
    padding: clamp(18px, 4vw, 27px);
    border: none;
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  .account-verification :global(.dialog-dismiss) {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    inset: 5px 5px auto auto;
  }
  .account-actions {
    justify-content: flex-end;
  }
  .cancel-check {
    font: 650 14px/1.28 var(--font-sans);
    border-radius: 24px;
    padding-inline: 16px;
    min-height: 44px;
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  @media (hover: hover) {
    .cancel-check:hover {
      background: var(--color-bg-3);
    }
  }
  .cancel-check:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  @media (max-width: 410px) {
    .account-actions:has(:global([type='submit'])) {
      display: grid;
      grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
      gap: 8px;
    }
    .account-actions :global(button) {
      padding-inline: 7px;
      min-width: 0;
    }
    .identity-term {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  .account-verification::backdrop {
    background: #0009;
    backdrop-filter: blur(3px);
  }
</style>
