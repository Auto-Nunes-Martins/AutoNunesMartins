<script lang="ts">
  import { ChevronRight } from 'lucide-svelte';
  import CheckboxMark from '$lib/components/common/CheckboxMark.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';

  let { notes, reviewed = $bindable(false) }: { notes: string; reviewed?: boolean } = $props();
  let truncated = $state(false);
  let canConfirm = $state(false);
  let confirmation: HTMLInputElement;
  let reader: HTMLDialogElement;
  let copy: HTMLParagraphElement;

  function watchLength(node: HTMLElement) {
    // Check actual wrapped lines at the current column width, including explicit line breaks.
    const measure = () => {
      truncated = node.scrollHeight > node.clientHeight + 1;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    document.fonts.addEventListener('loadingdone', measure);
    return {
      destroy() {
        observer.disconnect();
        document.fonts.removeEventListener('loadingdone', measure);
      },
    };
  }

  function showNote() {
    // Keep the footer unchanged through the closing transition.
    canConfirm = !reviewed;
    reader.showModal();
    copy.scrollTop = 0;
    copy.focus({ preventScroll: true });
  }

  function confirmReading() {
    reader.close();
    if (!confirmation.checked) confirmation.click();
    confirmation.focus({ preventScroll: true });
  }
</script>

<section
  class="vehicle-review"
  class:reviewed
  data-validation-section="Notas da viatura"
  aria-labelledby="sale-notes-title"
>
  <div class="review-copy">
    <div class="review-heading">
      <h2 id="sale-notes-title" tabindex="-1">Notas da viatura</h2>
      {#if truncated}
        <button type="button" class="read-more" aria-haspopup="dialog" onclick={showNote}>
          Ler tudo<ChevronRight size={14} aria-hidden="true" />
        </button>
      {/if}
    </div>
    <p id="sale-notes-copy" use:watchLength>{notes}</p>
  </div>
  <label title={reviewed ? 'Desmarcar leitura' : undefined}>
    <input
      type="checkbox"
      name="reviewedVehicleNotes"
      data-error-label="Notas da viatura"
      bind:this={confirmation}
      bind:checked={reviewed}
      aria-labelledby="sale-notes-ack"
      aria-describedby={truncated ? undefined : 'sale-notes-copy'}
      value={notes}
      required
    />
    <CheckboxMark />
    <span id="sale-notes-ack">Tomei conhecimento</span>
  </label>
</section>

<dialog
  bind:this={reader}
  class="note-reader crm-dialog-motion"
  aria-labelledby="note-reader-title"
>
  <div class="reader-sheet">
    <h2 id="note-reader-title">Notas da viatura</h2>
    <p bind:this={copy} tabindex="-1">{notes}</p>
    <div class="reader-actions">
      <Button variant="ghost" onclick={() => reader.close()}>Voltar</Button>
      {#if canConfirm}<Button variant="primary" onclick={confirmReading}>Tomei conhecimento</Button
        >{/if}
    </div>
  </div>
  <DialogDismiss ondismiss={() => reader.close()} />
</dialog>

<style>
  .vehicle-review {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 24px;
    padding: 6px clamp(15px, 2vw, 21px);
    border-radius: var(--radius-card);
    background-color: var(--color-bg-1);
  }
  .vehicle-review:not(.reviewed) {
    background-color: color-mix(in srgb, var(--color-warning) 1.5%, var(--color-bg-1));
  }
  .vehicle-review::before {
    content: '';
    position: absolute;
    inset: 14px auto 14px 0;
    width: 2px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color-warning) 72%, var(--color-text-muted));
  }
  .reviewed::before {
    opacity: 0;
  }
  .vehicle-review h2 {
    letter-spacing: -0.015em;
    color: var(--color-text-muted);
    font: 600 14px/1.35 var(--font-sans);
  }
  .vehicle-review:not(.reviewed) h2 {
    color: color-mix(in srgb, var(--color-warning) 40%, var(--color-text));
  }
  .vehicle-review p {
    margin: 0 0 9px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    text-wrap: pretty;
    font: 400 14px/1.55 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 56%, var(--color-text-muted));
  }
  .vehicle-review label {
    position: relative;
    display: grid;
    --check-fill: var(--color-success);
    --check-ink: var(--color-success);
    grid-template-columns: 21px minmax(0, auto);
    grid-template-rows: auto auto;
    align-content: center;
    justify-self: end;
    justify-content: center;
    align-items: center;
    gap: 0 9px;
    min-height: 44px;
    padding-inline: 13px;
    white-space: nowrap;
    border: 1px solid transparent;
    background: color-mix(in srgb, var(--color-warning) 8%, var(--color-bg-1));
    border-radius: 14px;
    cursor: pointer;
    user-select: none;
    font: 645 13px/1.4 var(--font-sans);
    color: var(--color-text);
  }
  .vehicle-review label :global(svg) {
    grid-area: 1 / 1 / 3 / 2;
    width: 21px;
    height: 21px;
  }
  #sale-notes-ack {
    grid-area: 1 / 2;
    line-height: round(nearest, 1.4em, 2px);
  }
  .vehicle-review label:active {
    background: var(--color-interaction-active);
  }
  .reviewed label {
    color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 8%, var(--color-bg-1));
  }
  .vehicle-review input:checked + :global(svg rect) {
    fill: color-mix(in srgb, var(--color-success) 6%, var(--color-bg-1));
  }
  @media (hover: hover) {
    .vehicle-review:not(.reviewed) label:hover {
      border-color: var(--color-border-strong);
      color: var(--color-text);
      background: var(--color-bg-2);
    }
    .reviewed label:hover {
      color: var(--color-text);
    }
  }
  .vehicle-review label:has(input:focus-visible) {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 2px;
  }
  .vehicle-review :global([data-section-error-count]) {
    display: none;
  }
  .vehicle-review label :global(.crm-field-error) {
    grid-area: 2 / 2;
    text-align: left;
    margin: 0;
    white-space: nowrap;
    color: var(--color-danger);
    font: 550 12px/1.4 var(--font-sans);
    line-height: round(nearest, 1.4em, 2px);
    /* An inline error shares the hit area with its caption. Fade without crossing it. */
    animation-name: acknowledge-note;
  }
  @keyframes acknowledge-note {
    from {
      opacity: 0.46;
    }
  }
  .vehicle-review label:has(input:global([aria-invalid='true'])) {
    background: color-mix(in srgb, var(--color-danger) 8%, var(--color-bg-1));
    border-color: var(--color-danger);
    outline-color: var(--color-danger);
  }
  .vehicle-review input {
    grid-area: 1 / 1 / 3 / 2;
    width: 18px;
    height: 18px;
    margin: 0;
    cursor: pointer;
    outline: none;
    scroll-margin-top: var(--crm-sticky-offset, 12px);
  }
  @media (forced-colors: none) {
    .vehicle-review input {
      opacity: 0;
    }
  }
  .review-heading,
  .read-more {
    display: flex;
    align-items: center;
  }
  .review-heading {
    gap: 6px;
    min-height: 34px;
  }
  .read-more {
    gap: 1px;
    white-space: nowrap;
    color: var(--color-text-muted);
    font: 550 12px/1.35 var(--font-sans);
    padding: 6px;
    border-radius: var(--radius-btn);
    cursor: pointer;
  }
  .read-more:hover,
  .read-more:focus-visible {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .vehicle-review p {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
  @container (max-width: 540px) {
    .vehicle-review {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      padding: 6px 14px 14px;
    }
    .review-heading {
      min-height: 44px;
      gap: 4px;
    }
    .read-more {
      padding: 10px 3px;
    }
    .vehicle-review label {
      min-height: 44px;
      margin-top: 12px;
    }
  }
  @container (max-width: 306px) {
    .vehicle-review {
      padding-inline: 8px;
    }
    .vehicle-review h2 {
      font-size: 13px;
    }
    .read-more :global(svg) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-review {
      transition: background-color 240ms ease;
    }
    .vehicle-review::before {
      transition: opacity 240ms ease;
    }
    .vehicle-review h2 {
      transition: color 220ms;
    }
    .vehicle-review label {
      transition:
        color 180ms,
        background-color 240ms,
        border-color 240ms;
    }
    .read-more {
      transition:
        color 140ms,
        background-color 140ms;
    }
  }

  .note-reader {
    width: min(620px, calc(100vw - 24px));
    max-width: none;
    max-height: none;
    margin: auto;
    padding: 0;
    background: var(--color-bg-elevated);
    color: var(--color-text);
    border: 1px solid var(--color-border-strong);
    border-radius: 12px;
    box-shadow: 0 22px 80px #0007;
  }
  .note-reader::backdrop {
    background: #0008;
    backdrop-filter: blur(2px);
  }
  :global(html:has(.note-reader:modal)) {
    overflow: hidden;
  }
  .reader-sheet {
    --inset: clamp(16px, 3vw, 26px);
    display: flex;
    flex-direction: column;
    max-height: min(80dvh, 760px);
  }
  .reader-sheet h2 {
    padding: 18px 56px 16px var(--inset);
    font: 650 21px/1.3 var(--font-display);
    border-bottom: 1px solid var(--color-border);
  }
  .reader-sheet p {
    padding: 20px var(--inset);
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    overflow-y: auto;
    overscroll-behavior: contain;
    font: 400 15px/1.65 var(--font-sans);
    outline-offset: -3px;
  }
  .reader-actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px var(--inset);
    border-top: 1px solid var(--color-border);
  }
  @media (max-width: 767px) {
    .vehicle-review {
      padding: 6px 12px 8px;
    }
    .vehicle-review .review-heading:not(:has(button)) {
      min-height: 30px;
    }
    .vehicle-review .review-copy p {
      font-size: 14px;
      line-height: 1.45;
      margin-block: 0;
    }
    .vehicle-review label {
      min-height: 44px;
      margin-block: 8px 2px;
      justify-self: stretch;
      justify-content: start;
    }
  }
</style>
