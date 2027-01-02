<script lang="ts">
  import DialogDismiss from './DialogDismiss.svelte';
  import { protectDismissal } from '$lib/interactions/protectDismissal';
  import Button from './Button.svelte';
  import { AlertTriangle } from 'lucide-svelte';

  interface Props {
    /** When true the dialog is shown. Two-way bound by the caller. */
    open: boolean;
    layout?: 'default' | 'leave';
    protectEdits?: boolean;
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
    layout = 'default',
    protectEdits = false,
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
    if (open && !dialogEl.open) {
      dialogEl.showModal();
      if (protectEdits)
        dialogEl.querySelector<HTMLButtonElement>('.keep-editing')?.focus({ preventScroll: true });
    } else if (!open && dialogEl.open) dialogEl.close();
  });

  function protect(dialog: HTMLDialogElement) {
    const controller = new AbortController();
    dialog.addEventListener(
      'click',
      (event) => {
        if (protectEdits) protectDismissal(event);
      },
      { capture: true, signal: controller.signal },
    );
    return { destroy: () => controller.abort() };
  }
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
  use:protect
  data-protect-edits={protectEdits ? '' : undefined}
  class:leave={layout === 'leave' || protectEdits}
  data-tone={tone}
>
  <div class="dialog-content">
    <div class="dialog-heading">
      {#if tone === 'danger' && layout !== 'leave' && !protectEdits}
        <div class="dialog-icon" aria-hidden="true">
          <AlertTriangle size={18} />
        </div>
      {/if}
      <div class="min-w-0">
        <h2 id={uid + '-title'} class="dialog-title">
          {title}
        </h2>
        {#if message}
          <p id={uid + '-message'} class="dialog-message">
            {message}
          </p>
        {/if}
      </div>
    </div>

    <div class="dialog-actions">
      {#if protectEdits}
        <Button class="keep-editing" variant="ghost" onclick={handleCancel} disabled={busy}
          >{cancelLabel}</Button
        >
      {/if}
      {#if secondaryLabel}<Button
          class="dialog-secondary"
          variant="outline"
          neutralFeedback={false}
          onclick={onsecondary}
          disabled={busy}>{secondaryLabel}</Button
        >{/if}
      {#if !protectEdits}
        <Button class="dialog-secondary" variant="ghost" onclick={handleCancel} disabled={busy}>
          {cancelLabel}
        </Button>
      {/if}
      <Button
        class="dialog-confirm"
        variant={tone === 'danger' || protectEdits ? 'danger' : 'primary'}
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
    border: 1px solid color-mix(in oklab, var(--color-danger) 24%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in oklab, var(--color-danger) 8%, transparent);
    color: var(--color-danger);
  }
  .dialog-title {
    font: 650 19px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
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
    color: var(--color-danger);
    background: color-mix(in oklab, var(--color-danger) 11%, transparent);
    border-color: color-mix(in oklab, var(--color-danger) 34%, var(--color-border));
  }
  .confirm-dialog[data-tone='danger'] :global(.dialog-confirm:enabled:hover) {
    background: color-mix(in oklab, var(--color-danger) 13%, transparent);
  }
  .confirm-dialog::backdrop {
    background: rgba(0, 0, 0, 0.44);
    backdrop-filter: blur(1px);
  }
  .confirm-dialog.leave {
    width: min(444px, calc(100vw - 32px));
    background: var(--color-bg-1);
    border-color: var(--color-border-strong);
    box-shadow: 0 18px 64px #0008;
  }
  .leave::backdrop {
    background: rgb(0 0 0 / 56%);
    backdrop-filter: blur(3px);
  }
  .leave .dialog-content {
    padding: 0;
  }
  .leave .dialog-heading {
    display: block;
    text-align: left;
    padding: 25px 24px 23px;
  }
  .leave .dialog-title {
    padding-right: 32px;
    font-size: 21px;
    letter-spacing: -0.025em;
  }
  .leave .dialog-message {
    margin: 9px 0 0;
    max-width: 42ch;
    font-size: 14px;
    line-height: 1.55;
  }
  .leave .dialog-actions {
    max-width: none;
    margin: 0;
    padding: 15px 20px;
    border-top: 1px solid var(--color-border);
    background: color-mix(in srgb, var(--color-bg-2) 45%, transparent);
    gap: 10px;
  }
  .leave .dialog-actions :global(button) {
    flex-basis: 145px;
  }
  .leave .dialog-actions :global(.dialog-secondary) {
    background: var(--color-bg-elevated);
    border-color: var(--color-border-strong);
  }
  .confirm-dialog.leave[data-tone='danger'] :global(.dialog-confirm) {
    background: transparent;
    border-color: transparent;
    color: var(--color-danger);
  }
  .confirm-dialog.leave[data-tone='danger'] :global(.dialog-confirm:enabled:hover) {
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }

  .confirm-dialog[data-protect-edits] .dialog-actions :global(.keep-editing) {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .confirm-dialog[data-protect-edits] .dialog-actions :global(.keep-editing:enabled:hover),
  .confirm-dialog[data-protect-edits]
    .dialog-actions
    :global(.keep-editing:enabled[data-crm-press]) {
    background: var(--action);
    color: var(--action-ink);
  }
  .confirm-dialog[data-protect-edits] .dialog-actions :global(.dialog-confirm) {
    background: transparent;
    border-color: transparent;
    color: var(--color-danger);
  }
  .confirm-dialog[data-protect-edits] .dialog-actions :global(.dialog-confirm:enabled:hover),
  .confirm-dialog[data-protect-edits]
    .dialog-actions
    :global(.dialog-confirm:enabled[data-crm-press]) {
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
  }
  .confirm-dialog[data-protect-edits] .dialog-actions :global(button:focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  @media (max-width: 391px) {
    .confirm-dialog[data-protect-edits] .dialog-actions {
      gap: 5px;
      padding: 13px 15px;
    }
    .confirm-dialog[data-protect-edits] .dialog-actions :global(button) {
      flex-basis: 100%;
    }
    .confirm-dialog[data-protect-edits] .dialog-heading {
      padding: 21px 19px 18px;
    }
    .confirm-dialog[data-protect-edits] .dialog-title {
      font-size: 19px;
    }
  }
</style>
