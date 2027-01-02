<script lang="ts">
  import { beforeNavigate, goto } from '$app/navigation';
  import type { BeforeNavigate } from '@sveltejs/kit';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { toast } from 'svelte-sonner';
  import { hasUnsavedForms } from '$lib/forms/formFeedback';
  import { isSessionNavigationDeferred } from '$lib/auth/session';
  import { activeDraftGuard } from '$lib/forms/automaticDraft';
  type Departure = {
    href: string;
    traversal?: { from: string; delta: number; restored: Promise<boolean> };
  };
  let open = $state(false);
  let destination: Departure | undefined;
  let approved: Departure | undefined;
  let automaticFailure = $state(false);
  let pending = $state(false);

  function deferDeparture(navigation: BeforeNavigate): Departure | undefined {
    navigation.cancel();
    const href = navigation.to?.url.href;
    if (!href) return;
    const from = navigation.from?.url.href;
    if (navigation.type !== 'popstate' || !from) return { href };
    // Kit undoes a cancelled traversal before it can be resumed.
    const restored = new Promise<boolean>((resolve) => {
      window.addEventListener('popstate', () => resolve(location.href === from), { once: true });
    });
    return { href, traversal: { from, delta: navigation.delta, restored } };
  }

  async function protectAndLeave() {
    if (pending) return;
    pending = true;
    try {
      await activeDraftGuard()?.flush();
      await leave();
    } catch {
      automaticFailure = true;
      open = true;
    } finally {
      pending = false;
    }
  }

  beforeNavigate((navigation) => {
    // Refresh and external navigation use the browser's native beforeunload dialog.
    if (navigation.willUnload) return;
    const permitted = approved;
    approved = undefined;
    if (permitted && permitted.href === navigation.to?.url.href &&
      (!permitted.traversal || (navigation.type === 'popstate' &&
        navigation.delta === permitted.traversal.delta && navigation.from?.url.href === permitted.traversal.from))) return;
    if (isSessionNavigationDeferred()) return;
    if (
      navigation.to?.url.pathname === navigation.from?.url.pathname &&
      navigation.to?.url.search === navigation.from?.url.search
    )
      return;
    if(navigation.type==='popstate'){
      const recovery=document.querySelector<HTMLDialogElement>('dialog[data-protect-edits]:modal');
      if(recovery){
        navigation.cancel();
        recovery.dispatchEvent(new Event('cancel',{cancelable:true}));
        return;
      }
    }
    if (pending) {
      navigation.cancel();
      return;
    }
    const guard = activeDraftGuard();
    if (guard) {
      if (guard.busy?.()) {
        navigation.cancel();
        toast.error('Aguarde que a operação em curso termine antes de sair.');
        return;
      }
      if (!guard.needsFlush()) return;
      destination = deferDeparture(navigation);
      void protectAndLeave();
      return;
    }
    if (hasUnsavedForms(navigation.to?.url)) {
      destination = deferDeparture(navigation);
      automaticFailure = false;
      open = true;
    }
  });
  async function leave() {
    const target = destination;
    open = false;
    if (!target) return;
    try {
      if (target.traversal) {
        const { from, delta, restored } = target.traversal;
        if (!(await restored) || location.href !== from) return;
        approved = target;
        history.go(delta);
      } else {
        approved = target;
        await goto(target.href);
      }
    } catch {
      approved = undefined;
      activeDraftGuard()?.resume?.();
      toast.error('Não foi possível abrir a página. As alterações continuam neste ecrã.');
    }
  }
  async function discardAndLeave() {
    if (pending || activeDraftGuard()?.busy?.()) return;
    pending = true;
    try {
      await activeDraftGuard()?.discard();
      await leave();
    } catch (error) {
      activeDraftGuard()?.resume?.();
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível descartar o rascunho. Continue a editar ou tente novamente.',
      );
    } finally {
      pending = false;
    }
  }
</script>

<ConfirmDialog
  layout="leave" protectEdits
  bind:open
  title={automaticFailure ? 'Não foi possível guardar o rascunho' : 'Sair desta página?'}
  message={activeDraftGuard()?.discardMessage ??
    (automaticFailure
      ? 'As últimas alterações ainda não estão protegidas. Pode tentar novamente ou continuar a editar.'
      : 'Se sair agora, perde as alterações que ainda não guardou.')}
  confirmLabel="Sair sem guardar"
  cancelLabel={automaticFailure ? 'Continuar a editar' : 'Ficar na página'}
  secondaryLabel={automaticFailure ? 'Tentar novamente' : undefined}
  onsecondary={() => void protectAndLeave()}
  busy={pending}
  tone="danger"
  onconfirm={() => void discardAndLeave()}
  oncancel={() => (destination = undefined)}
/>
