<script lang="ts">
  import { onMount, tick, untrack, type ComponentProps, type Snippet } from 'svelte';
  import VehicleForm from './VehicleForm.svelte';
  import VehicleCharacteristics from './VehicleCharacteristics.svelte';
  import { automaticDraft, draftFingerprint, draftStorage, registerDraftGuard } from '$lib/forms/automaticDraft';
  import { markFormSaved } from '$lib/forms/formFeedback';
  import { goto } from '$app/navigation';
  import { crmPath } from '$lib/paths';
  import { toast } from 'svelte-sonner';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import { rememberCreatedDraft } from './creationLifecycle';
  import { restoreDraftMileage } from './creationFlow';
  import { revealFeedback } from '$lib/forms/revealFeedback';
  import Button from '$lib/components/common/Button.svelte';

  let { draftOwner, steps, footerNote, submitLabel = "Continuar" }: { submitLabel?: string; draftOwner: string | null; steps?: Snippet; footerNote?: Snippet } = $props();
  const key = untrack(() => `vehicle:${draftOwner}:new`);
  let root: HTMLElement;
  let ready = $state(false);
  let recovered = $state(false);
  let recoveredFingerprint = '';
  let formVersion = $state(0);
  let cancelIntent = $state<'leave' | 'reset'>('leave');
  let resetHasNewEdits = $state(false);
  const recoveryHintId = $props.id();
  let creationRequestKey = $state('');
  let creationAttempted = $state(false);
  let creationConflict = $state(false);
  let submitting = $state(false),
    cancelling = $state(false),
    confirmCancel = $state(false);
  let status = $state('');
  let initial = $state<ComponentProps<typeof VehicleForm>['initial']>({});
  let transmission = $state('');
  let specs = $state({
    version: '',
    powerHp: '',
    engineCc: '',
    doors: '',
    seats: '',
    category: '',
    color: '',
    equipment: '',
  });
  type Values = Record<string, string>;
  let lastCapture: Values | undefined;
  let autosave: ReturnType<typeof automaticDraft<Values>> | undefined;
  let unregister: (() => void) | undefined;
  function form() {
    return root.querySelector<HTMLFormElement>('form')!;
  }
  function capture() {
    if (lastCapture && form().querySelector('fieldset[data-save-lock][disabled]'))
      return lastCapture;
    return (lastCapture = Object.fromEntries(
      [...new FormData(form())].map(([key, value]) => [key, String(value)]),
    ));
  }
  async function changed() {
    await tick();
    autosave?.update();
  }
  async function completed(location?: string) {
    rememberCreatedDraft(draftOwner, location);
    unregister?.();
    try {
      await autosave?.discard();
    } catch {
      /* The server already saved the new vehicle. */
    }
  }
  async function discardLocal() {
    if (submitting) throw Error('Aguarde que a criação em curso termine.');
    try {
      await autosave?.discard();
    } catch (error) {
      autosave?.resume();
      throw error;
    }
    markFormSaved(form());
  }
  async function cancelCreation() {
    if (submitting || cancelling) return;
    cancelling = true;
    try {
      await discardLocal();
      unregister?.();
      confirmCancel = false;
      await goto(crmPath('/viaturas'));
    } catch {
      toast.error(
        'Não foi possível descartar a criação. Os dados continuam neste ecrã; tente novamente.',
      );
    } finally {
      cancelling = false;
    }
  }
  function startAutosave() {
    autosave = automaticDraft({
      capture,
      persist: (value) => draftOwner
        ? draftStorage.write(key, value)
        : Promise.reject(Error('Sessão indisponível.')),
      remove: () => draftStorage.remove(key),
      protected: () => markFormSaved(form(), { preserveErrors: true }),
      state: (value) => {
        status = value === 'saved' ? 'Dados guardados neste dispositivo'
          : value === 'saving' ? 'A guardar neste dispositivo…'
          : 'Não foi possível guardar neste dispositivo';
      },
    });
    markFormSaved(form());
    unregister = registerDraftGuard({
      flush: autosave.flush,
      needsFlush: autosave.needsFlush,
      discard: discardLocal,
      resume: autosave.resume,
      busy: () => submitting || cancelling,
    });
  }
  async function resetRecovered() {
    if (!recovered || submitting || cancelling || creationAttempted || creationConflict) return;
    cancelling = true;
    try {
      // Wait out any pending write before removing this local recovery record.
      await discardLocal();
      unregister?.();
      autosave?.dispose();
      autosave = undefined;
      lastCapture = undefined;
      initial = {};
      transmission = '';
      specs = Object.fromEntries(Object.keys(specs).map((name) => [name, ''])) as typeof specs;
      creationRequestKey = crypto.randomUUID();
      creationAttempted = false;
      creationConflict = false;
      recovered = false;
      recoveredFingerprint = '';
      status = '';
      formVersion++;
      confirmCancel = false;
      cancelling = false;
      await tick();
      startAutosave();
      const firstField = form().querySelector<HTMLInputElement>('input[name="purchasePrice"]');
      if (firstField) await revealFeedback(firstField);
    } catch {
      autosave?.resume();
      toast.error('Não foi possível descartar os dados locais. O preenchimento foi mantido; tente novamente.');
    } finally { cancelling = false; }
  }
  async function requestReset() {
    if (!recovered || submitting || cancelling || creationAttempted || creationConflict) return;
    await tick();
    resetHasNewEdits = draftFingerprint(capture()) !== recoveredFingerprint;
    cancelIntent = 'reset';
    confirmCancel = true;
  }
  onMount(() => {
    let disposed = false;
    void (async () => {
      try {
        if (!draftOwner) throw Error('Sessão indisponível.');
        const saved = await draftStorage.read<Values>(key);
        if (disposed) return;
        if (saved) {
          recovered = true;
          creationRequestKey = saved.creationRequestKey || crypto.randomUUID();
          creationAttempted = saved.creationAttempted === 'true';
          creationConflict = saved.creationConflict === 'true';
          transmission = saved.publicTransmission ?? '';
          specs = Object.fromEntries(
            Object.keys(specs).map((key) => [key, saved[key] ?? '']),
          ) as typeof specs;
          initial = {
            ...saved,
            year: saved.year || null,
            mileage: restoreDraftMileage(saved.mileage),
            fuel: saved.fuel as NonNullable<typeof initial>['fuel'],
            status: saved.status as NonNullable<typeof initial>['status'],
            pendingDocFlags: {
              financing: saved['pendingDocFlags.financing'] === 'true',
              imt: saved['pendingDocFlags.imt'] === 'true',
              registration: saved['pendingDocFlags.registration'] === 'true',
              docs: saved['pendingDocFlags.docs'] === 'true',
            },
          };
          status = 'Dados recuperados neste dispositivo';
        }
      } catch {
        status = 'Não foi possível recuperar os dados neste dispositivo';
      }
      if (disposed) return;
      creationRequestKey ||= crypto.randomUUID();
      ready = true;
      await tick();
      if (disposed) return;
      startAutosave();
      if (recovered) recoveredFingerprint = draftFingerprint(capture());
    })();
    return () => {
      disposed = true;
      unregister?.();
      autosave?.dispose();
    };
  });
</script>

<div bind:this={root} aria-busy={!ready} oninput={changed} onchange={changed}>
  {#if recovered || steps}<div class="creation-introduction">
      {#if recovered}<aside class="recovered-draft status-surface" data-tone="warning" aria-label="Dados locais recuperados"
          aria-describedby={creationAttempted || creationConflict ? recoveryHintId : undefined}>
          <div>
            <p><strong>Recuperámos o seu preenchimento</strong></p>
            <p>Estes dados estavam guardados neste dispositivo.</p>
            {#if creationAttempted || creationConflict}<p id={recoveryHintId}>Verifique o pedido de criação abaixo antes de descartar estes dados.</p>{/if}
          </div>
          <Button variant="outline" disabled={!ready || submitting || cancelling || creationAttempted || creationConflict}
            onclick={() => void requestReset()}>Descartar</Button>
        </aside>{/if}
      {@render steps?.()}
    </div>{/if}
  {#key `${ready}:${formVersion}`}
    <VehicleForm
      singlePanel
      bind:creationRequestKey
      bind:creationAttempted
      bind:creationConflict
      oncreationattempt={async () => { await tick(); await autosave?.flush(); }}
      {initial}
      bind:submitting
      disabled={!ready || cancelling}
      {submitLabel}
      onsaved={completed}
      cancelLabel="Cancelar criação"
      oncancel={() => { cancelIntent = 'leave'; confirmCancel = true; }}
    >
      {#snippet characteristics()}
        <VehicleCharacteristics bind:transmission bind:specs />
      {/snippet}
    </VehicleForm>
  {/key}
  {#if footerNote}<div class="creation-footer-note">{@render footerNote()}</div>{/if}
  <p class="draft-status" role="status">{ready ? status : 'A recuperar rascunho…'}</p>
</div>
<ConfirmDialog
  bind:open={confirmCancel}
  title={cancelIntent === 'reset' ? 'Descartar os dados recuperados?' : 'Cancelar criação?'}
  message={cancelIntent === 'reset'
    ? resetHasNewEdits
      ? 'Os dados recuperados e as novas alterações serão removidos deste dispositivo. Continuará aqui numa nova criação.'
      : 'Os dados recuperados serão removidos deste dispositivo. Continuará aqui numa nova criação, com os campos limpos.'
    : 'Os dados desta criação serão descartados. Pode continuar a editar para os manter.'}
  confirmLabel={cancelIntent === 'reset' ? 'Descartar' : 'Descartar criação'}
  cancelLabel="Continuar a editar"
  tone="danger"
  busy={cancelling}
  onconfirm={() => void (cancelIntent === 'reset' ? resetRecovered() : cancelCreation())}
/>

<style>
  .creation-introduction { display: grid; gap: 24px; margin-bottom: 24px; }
  .creation-footer-note { margin-top: 12px; }
  .recovered-draft { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; padding: 16px; }
  .recovered-draft > div { flex: 1 1 250px; }
  .recovered-draft p { font-size: 13px; line-height: 1.5; }
  .recovered-draft p + p { margin-top: 3px; color: var(--color-text-muted); }
  .draft-status {
    margin-top: 16px;
    min-height: 1.5em;
    color: var(--color-text-muted);
    font-size: 12px;
  }
</style>
