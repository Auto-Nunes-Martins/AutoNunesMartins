<script lang="ts">
  import { onMount } from 'svelte';
  import SaleSummaryAmount from './SaleSummaryAmount.svelte';

  let {
    label,
    amount,
    resultLabel,
    result,
  }: { label: string; amount: string; resultLabel: string; result: string } = $props();
  let anchor: HTMLElement;
  let field = $state<HTMLInputElement | null>(null);
  let visualTop = $state(0);
  const commission = $derived(field?.name === 'commissionGross');

  onMount(() => {
    const viewport = window.visualViewport;
    const form = anchor.closest('form');
    if (!viewport || !form) return;
    const phone = matchMedia('(max-width:767px)');
    let frame = 0;
    function inspect() {
      if (!viewport || !form) return;
      const active = document.activeElement;
      const showing =
        phone.matches &&
        viewport.scale === 1 &&
        innerHeight - viewport.height > 125 &&
        viewport.height > 148;
      field =
        showing &&
        active instanceof HTMLInputElement &&
        form.contains(active) &&
        active.inputMode === 'decimal' &&
        !active.closest('dialog')
          ? active
          : null;
      visualTop = Math.max(0, viewport.offsetTop);
      cancelAnimationFrame(frame);
      if (!field) return;
      // Only realign on focus or when the keyboard changes size. A later
      // manual scroll is always the user's choice.
      frame = requestAnimationFrame(() => {
        if (!field || !viewport || document.activeElement !== field) return;
        const bounds = field.getBoundingClientRect();
        const top = viewport.offsetTop + (viewport.height >= 210 ? 84 : 56);
        const bottom = viewport.offsetTop + viewport.height - 16;
        if (bounds.top < top || bounds.bottom > bottom) {
          window.scrollBy({
            top: (bounds.top + bounds.bottom - top - bottom) / 2,
            behavior: 'instant',
          });
        }
      });
    }
    // Removing a focused picker row during a render fires focusout inline.
    // Wait for the new active element before changing reactive keyboard state.
    let queued = false;
    let disposed = false;
    function inspectFocus() {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (!disposed) inspect();
      });
    }
    const follow = () => (visualTop = Math.max(0, viewport.offsetTop));
    viewport.addEventListener('resize', inspect);
    viewport.addEventListener('scroll', follow);
    document.addEventListener('focusin', inspectFocus);
    document.addEventListener('focusout', inspectFocus);
    inspect();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', inspect);
      viewport.removeEventListener('scroll', follow);
      document.removeEventListener('focusin', inspectFocus);
      document.removeEventListener('focusout', inspectFocus);
    };
  });
</script>

<span bind:this={anchor} hidden></span>
{#if field}
  <div class="keyboard-ledger" style:top={visualTop + 'px'}>
    <span>{commission ? resultLabel : label}</span>
    <strong><SaleSummaryAmount value={commission ? result : amount} /></strong>
    <button
      type="button"
      aria-label="Fechar teclado"
      onpointerdown={(event) => event.preventDefault()}
      onclick={() => field?.blur()}>OK</button
    >
  </div>
{/if}

<style>
  .keyboard-ledger {
    z-index: 45;
    display: flex;
    align-items: center;
    gap: 10px;
    position: fixed;
    inset-inline: 0;
    min-height: 46px;
    padding-inline: clamp(12px, 4vw, 20px) 7px;
    color: var(--night-text);
    background: var(--night);
    font: 570 13px/1.26 var(--font-sans);
  }
  .keyboard-ledger strong {
    margin-left: auto;
    white-space: nowrap;
    letter-spacing: -0.01em;
    font: 550 clamp(16px, 4.7vw, 21px)/1.15 var(--font-numeric);
    font-variant-numeric: tabular-nums;
  }
  .keyboard-ledger button {
    flex: none;
    min-height: 44px;
    min-width: 48px;
    color: var(--night-text);
    font-weight: 725;
    border-radius: 20px;
  }
  .keyboard-ledger button:is(:hover, :focus-visible),
  .keyboard-ledger button:global([data-crm-press]) {
    background: var(--night-plate);
    outline-offset: -3px;
  }
</style>
