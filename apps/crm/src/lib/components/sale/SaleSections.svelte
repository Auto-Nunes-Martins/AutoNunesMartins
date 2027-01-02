<script lang="ts">
  import {
    Check,
    ChevronRight,
    ListTree,
    ArrowDownToLine,
    ArrowUp,
    CircleAlert,
  } from 'lucide-svelte';
  import { onMount } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';

  type Stop = {
    id: string;
    title: string;
    value: string;
    issue?: boolean;
  };
  let { compact, car, stops }: { compact: boolean; car: string; stops: Stop[] } = $props();

  let dialog: HTMLDialogElement;
  let index: HTMLElement;
  let active = $state('');
  let stopJump = () => {};

  // The document tray changes height as it folds. Follow the actual target
  // for the whole motion, and immediately yield to a wheel, key or touch.
  export function jump(id: string) {
    stopJump();
    if (dialog.open) dialog.close();
    const target = document.getElementById(id);
    const dock = index.closest<HTMLElement>('.sale-documents');
    if (!target || !dock) return;
    target.focus({ preventScroll: true });
    const atTop = id === 'sale-title' || id === 'sale-notes-title';
    const anchor =
      id === 'sale-delivery-title'
        ? target
        : (target.closest('.trade-panel, .terms-panel, .receipts-panel, .sheet-header') ?? target);
    const summary = id === 'sale-summary-title';
    const footer =
      summary && index.closest('form')?.querySelector<HTMLElement>('.sale-summary-actions');
    const navigation = summary && document.querySelector<HTMLElement>('.bottom-nav');
    const offset = () => {
      if (atTop) return -scrollY;
      // The balance readout yields to the summary without changing document height.
      const hidden = summary
        ? (dock.querySelector<HTMLElement>('.pocket-balance')?.offsetHeight ?? 0)
        : 0;
      const delta =
        anchor.getBoundingClientRect().top -
        parseFloat(getComputedStyle(dock).top || '0') -
        dock.getBoundingClientRect().height +
        hidden -
        16;
      if (!footer || !navigation || !navigation.offsetHeight) return delta;
      // Leave both actions together. If the screen is too short, keep reading
      // from the title and let the next swipe or Tab reveal the whole footer.
      const actions = footer.getBoundingClientRect();
      const clipped = actions.bottom - delta - navigation.getBoundingClientRect().top;
      if (clipped <= 0) return delta;
      if (clipped <= 7) return delta + clipped;
      return Math.min(delta, actions.top - innerHeight - 4);
    };
    const reduced = prefersReducedMotion.current;
    const start = performance.now();
    const interrupts = new AbortController();
    const cancel = () => interrupts.abort();
    stopJump = cancel;
    for (const key of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
      window.addEventListener(key, cancel, { passive: true, signal: interrupts.signal });
    let last = 0;
    let frame = 0;
    let expectedTop = window.scrollY;
    const travel = (now: number) => {
      if (interrupts.signal.aborted) return;
      // Native navigation, accessibility tools or another control may move
      // the page without a pointer event. Let the latest navigation win.
      if (Math.abs(window.scrollY - expectedTop) > 2) {
        cancel();
        return;
      }
      const t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / 395));
      const phase = 1 - Math.pow(1 - t, 3);
      const delta = offset();
      if (Number.isFinite(delta))
        window.scrollBy({
          top: delta * (last < 1 ? (phase - last) / (1 - last) : 1),
          behavior: 'instant',
        });
      expectedTop = window.scrollY;
      last = phase;
      if (t < 1 || (now - start < 680 && Math.abs(delta) > 1 && ++frame < (reduced ? 2 : 10)))
        requestAnimationFrame(travel);
      else cancel();
    };
    if (reduced) travel(start);
    else requestAnimationFrame(travel);
  }

  onMount(() => {
    let frame = 0;
    const dock = index.closest<HTMLElement>('.sale-documents');
    function read() {
      frame = 0;
      const limit = Math.max((dock?.getBoundingClientRect().bottom ?? 0) + 38, innerHeight * 0.32);
      active =
        stops
          .filter((s) => {
            const el = document.getElementById(s.id);
            return (
              el &&
              el.getBoundingClientRect().top < limit &&
              (s.id !== 'sale-summary-title' || innerWidth < 1024)
            );
          })
          .at(-1)?.id ??
        stops[0]?.id ??
        '';
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(read);
    }
    const observer = new ResizeObserver(schedule);
    const form = index.closest('form');
    if (form) observer.observe(form);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      stopJump();
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  });
</script>

<nav
  class="sale-index"
  inert={!compact}
  bind:this={index}
  class:docked={compact}
  aria-label="Nesta venda"
>
  <button
    type="button"
    class="index-trigger"
    onclick={() => dialog.showModal()}
    title="Ir para uma secção da venda"
    aria-label="Secções da venda"
    aria-haspopup="dialog"
  >
    <ListTree size={19} aria-hidden="true" /><span>Secções</span>
  </button>
  <div class="jumps">
    {#each stops.filter((s) => !['sale-summary-title', 'sale-notes-title'].includes(s.id)) as step, i (step.id)}
      <button
        type="button"
        style:--arrival={0.16 + i * 0.166}
        class:issue={step.issue}
        aria-current={active === step.id ? 'location' : undefined}
        onclick={() => jump(step.id)}
      >
        {step.title}
      </button>
    {/each}
  </div>
  <button
    class="car-top"
    type="button"
    aria-label={'Voltar ao início · ' + car}
    title={car}
    onclick={() => jump('sale-title')}><ArrowUp size={17} /></button
  >
</nav>
<dialog
  class="sale-index-dialog crm-dialog-motion"
  aria-labelledby="sale-index-heading"
  bind:this={dialog}
>
  <header>
    <div>
      <h2 id="sale-index-heading">Nesta venda</h2>
      <p>{car}</p>
    </div>
    <DialogDismiss ondismiss={() => dialog.close()} />
  </header>
  <div class="index-items">
    {#each stops as step (step.id)}
      <button
        type="button"
        onclick={() => jump(step.id)}
        aria-current={active === step.id ? 'location' : undefined}
      >
        <span class="stop" class:issue={step.issue}>
          {#if step.issue}<CircleAlert
              size={18}
            />{:else if step.id === 'sale-summary-title'}<ArrowDownToLine
              size={18}
            />{:else if step.id === 'sale-notes-title'}<Check size={18} />{:else}<span class="dot"
            ></span>{/if}
        </span>
        <span class="step"><strong>{step.title}</strong><span>{step.value}</span></span>
        <ChevronRight size={17} />
      </button>
    {/each}
  </div>
</dialog>

<style>
  .sale-index {
    position: absolute;
    inset: 0 auto auto 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    width: calc(100% - var(--column-width, 100%) - var(--sale-gap, 24px));
    height: var(--surface-height, 64px);
    padding-inline: 7px;
    pointer-events: none;
    opacity: clamp(0, (var(--fold) - 0.88) * 9, 1);
    visibility: hidden;
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
  }
  .sale-index.docked {
    pointer-events: auto;
    visibility: visible;
  }
  .sale-index:not(.docked) {
    pointer-events: none;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    border-radius: 26px;
    gap: 6px;
    cursor: pointer;
    font: 630 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .jumps {
    display: flex;
    align-items: center;
    gap: 2px;
    justify-content: space-evenly;
    flex: 1;
  }
  .jumps button {
    position: relative;
    padding-inline: clamp(6px, 0.8vw, 15px);
  }
  .jumps button.issue::after {
    position: absolute;
    content: '';
    bottom: 4px;
    left: calc(50% - 2.5px);
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--color-warning);
  }
  button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  button:is(:hover, :focus-visible) {
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  :is(.index-trigger, .car-top) {
    min-width: 44px;
    color: var(--color-text);
  }
  .index-trigger {
    background: var(--color-bg-2);
  }
  .index-trigger span {
    display: none;
  }
  .index-trigger:is(:hover, :focus-visible) {
    background: var(--color-bg-3);
  }
  .jumps button[aria-current] {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .sale-index-dialog {
    width: min(440px, 100%);
    max-width: 100%;
    margin: auto;
    pointer-events: auto;
    padding: 0;
    border: 0;
    border-radius: 24px;
    color: var(--color-text);
    background: var(--color-bg-1);
    max-height: min(90dvh, 780px);
    overscroll-behavior: contain;
  }
  .sale-index-dialog::backdrop {
    background: rgb(8 10 14/0.45);
  }
  :global(html:has(.sale-index-dialog:modal)) {
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 20px 14px 15px 20px;
  }
  h2 {
    font: 740 21px/1.25 var(--font-display);
  }
  p,
  .step span {
    font: 530 14px/1.42 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }
  p {
    margin-block-start: 5px;
  }
  .index-items {
    padding: 0 10px max(16px, env(safe-area-inset-bottom));
  }
  .index-items button {
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr) 21px;
    text-align: left;
    width: 100%;
    min-height: 62px;
    padding: 9px;
    gap: 9px;
    border-radius: 16px;
  }
  .index-items button[aria-current] {
    background: var(--brand-faint);
  }
  .step {
    display: grid;
    gap: 1px;
  }
  .step strong {
    color: var(--color-text);
    font: 665 15px/1.36 var(--font-sans);
  }
  .stop {
    display: grid;
    place-items: center;
    position: relative;
    color: var(--color-success);
  }
  .dot {
    border-radius: 50%;
    width: 7px;
    height: 7px;
    background: var(--color-border-strong);
  }
  [aria-current] .dot {
    background: var(--brand-text);
  }
  .stop.issue {
    color: var(--color-warning);
  }
  button:global([data-crm-press]) {
    background: var(--color-bg-3);
  }
  button:global([data-crm-press]) :global(svg) {
    scale: 0.86;
  }
  @media (min-width: 1024px) {
    .sale-index {
      opacity: 1;
      visibility: visible;
      clip-path: inset(0 calc((1 - var(--fold)) * 100%) 0 0 round 18px);
    }
    .jumps button {
      opacity: clamp(0, (var(--fold) - var(--arrival)) * 14, 1);
    }
    .car-top {
      opacity: clamp(0, (var(--fold) - 0.93) * 16, 1);
    }
    .index-trigger {
      opacity: clamp(0, var(--fold) * 10, 1);
    }
  }
  @media (max-width: 1023px) {
    .sale-index {
      width: var(--index-size);
      height: 56px;
      inset: auto auto 0 0;
      justify-content: center;
      padding: 0;
      pointer-events: auto;
      visibility: visible;
      opacity: 1;
      border-radius: var(--radius-card) 0 0 var(--radius-card);
    }
    .jumps,
    .car-top {
      display: none;
    }
    .index-trigger {
      background: none;
      height: 100%;
      width: 100%;
      border-radius: inherit;
    }
  }
  @media (max-width: 1023px) {
    .index-trigger span {
      display: inline;
    }
    .index-trigger {
      gap: 5px;
      font-weight: 625;
    }
  }
  @media (max-width: 374px) {
    .index-trigger :global(svg) {
      display: none;
    }
  }
  @media (max-width: 580px) {
    .sale-index-dialog {
      margin: auto 0 0;
      border-radius: 24px 24px 0 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition:
        background 0.16s,
        color 0.16s;
    }
    button :global(svg) {
      transition: scale 0.18s var(--ease-brand);
    }
  }
</style>
