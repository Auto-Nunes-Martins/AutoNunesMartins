<script lang="ts">
  import DialogDismiss from './DialogDismiss.svelte';
  import Button from './Button.svelte';
  import { AlertTriangle } from 'lucide-svelte';

  interface Props {
    /** When true the dialog is shown. Two-way bound by the caller. */
    open: boolean;
    title?: string;
    /** Body text. Use the message snippet for richer content. */
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    /** "danger" gives the confirm button a red treatment; default is neutral. */
    tone?: 'danger' | 'default';
    /** Disable the confirm button while an async action runs. */
    busy?: boolean;
    onconfirm: () => void;
    oncancel?: () => void;
    secondaryLabel?: string;
    onsecondary?: () => void;
  }

  let {
    open = $bindable(),
    title = 'Confirmar',
    message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    tone = 'default',
    busy = false,
    onconfirm,
    oncancel,
    secondaryLabel,
    onsecondary,
  }: Props = $props();

  let dialogEl: HTMLDialogElement | undefined = $state();
  const uid = $props.id();

  // Sync the native <dialog>'s open state with the bound prop. showModal()
  // gives us the backdrop + focus trap; close() returns control to the page.
  $effect(() => {
    if (!dialogEl) return;
    if (open && !dialogEl.open) dialogEl.showModal();
    else if (!open && dialogEl.open) dialogEl.close();
  });

  function handleCancel() {
    if (busy || !open) return;
    open = false;
    oncancel?.();
  }

  function handleConfirm() {
    if (busy) return;
    onconfirm();
  }
</script>

<dialog
  bind:this={dialogEl}
  aria-labelledby={uid + '-title'}
  aria-describedby={message ? uid + '-message' : undefined}
  oncancel={(event) => {
    event.preventDefault();
    handleCancel();
  }}
  class="confirm-dialog crm-dialog-motion"
  data-tone={tone}
>
  <div class="dialog-content">
    <div class="dialog-heading">
      {#if tone === 'danger'}
        <div class="dialog-icon" aria-hidden="true">
          <AlertTriangle size={18} />
        </div>
      {/if}
      <div class="min-w-0">
        <h2 id={uid + '-title'} class="dialog-title">
          {title}
        </h2>
        {#if message}
          <p
            id={uid + '-message'}
            class="dialog-message"
          >
            {message}
          </p>
        {/if}
      </div>
    </div>

    <div class="dialog-actions">
      {#if secondaryLabel}<Button class="dialog-secondary" variant="outline" neutralFeedback={false} onclick={onsecondary} disabled={busy}
          >{secondaryLabel}</Button
        >{/if}
      <Button class="dialog-secondary" variant="ghost" onclick={handleCancel} disabled={busy}>
        {cancelLabel}
      </Button>
      <Button
        class="dialog-confirm"
        variant={tone === 'danger' ? 'danger' : 'primary'}
        onclick={handleConfirm}
        loading={busy}
        disabled={busy}
      >
        {confirmLabel}
      </Button>
    </div>
    <DialogDismiss ondismiss={handleCancel} disabled={busy} />
  </div>
</dialog>

<style>
  .confirm-dialog {
    margin: auto;
    width: min(424px, calc(100vw - 32px));
    max-width: calc(100vw - 32px);
    max-height: calc(100dvh - 32px);
    overflow: auto;
    padding: 0;
    border: 1px solid var(--color-border-strong);
    background: var(--color-bg-elevated);
    color: var(--color-text);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-floating, 0 22px 65px #0006);
  }
  .dialog-content {
    padding: 28px clamp(18px, 5vw, 26px) 24px;
  }
  .dialog-heading {
    display: grid;
    justify-items: center;
    gap: 11px;
    text-align: center;
  }
  .dialog-icon {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 1px solid color-mix(in oklab, var(--color-red) 24%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in oklab, var(--color-red) 8%, transparent);
    color: var(--color-red-soft);
  }
  .dialog-title {
    font: 650 19px/1.35 var(--font-sans);
    letter-spacing: -.02em;
    text-wrap: balance;
  }
  .dialog-message {
    max-width: 38ch;
    margin: 6px auto 0;
    color: var(--color-text-muted);
    font: 400 13px/1.6 var(--font-sans);
    text-wrap: pretty;
  }
  .dialog-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    max-width: 344px;
    margin: 22px auto 0;
  }
  .dialog-actions :global(button) {
    flex: 1 1 136px;
    min-width: 0;
    max-width: 100%;
    white-space: normal;
    height: auto;
    min-height: 44px;
    padding: 9px 10px;
    font: 600 13px/1.4 var(--font-sans);
    letter-spacing: normal;
    text-transform: none;
  }
  .dialog-actions :global(.dialog-secondary) {
    color: var(--color-text);
    border: 1px solid var(--color-border);
    background: var(--color-bg-2);
  }
  .dialog-actions :global(.dialog-secondary:enabled:hover) {
    background: var(--color-interaction-hover);
  }
  .confirm-dialog[data-tone='danger'] :global(.dialog-confirm) {
    color: var(--color-red-soft);
    background: color-mix(in oklab, var(--color-red) 11%, transparent);
    border-color: color-mix(in oklab, var(--color-red) 34%, var(--color-border));
  }
  .confirm-dialog[data-tone='danger'] :global(.dialog-confirm:enabled:hover) {
    background: color-mix(in oklab, var(--color-red) 18%, transparent);
  }
  .confirm-dialog::backdrop {
    background: rgba(0, 0, 0, 0.44);
    backdrop-filter: blur(1px);
  }
</style>
