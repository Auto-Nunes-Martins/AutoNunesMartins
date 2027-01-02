<script lang="ts">
  import { onMount } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { ChevronUp } from 'lucide-svelte';
  import type { SaleDetailResponse } from '$lib/server/sales';
  import { formatEUR } from '$lib/utils/format';
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import type { SaleBalance } from '$lib/components/sale/saleBalance';

  let {
    sale,
    balance,
    projection,
  }: { sale: SaleDetailResponse; balance: SaleBalance; projection: number | null | 'check' } =
    $props();
  const car = $derived(sale.vehicle);
  let ribbon: HTMLElement;
  let visible = $state(false);
  let keyboard = $state(false);
  let visualTop = $state(0);
  const amount = $derived(
    typeof projection === 'number' ? projection : Math.abs(balance.remaining),
  );
  const showAmount = $derived(
    projection !== 'check' &&
      sale.receiptsReviewed &&
      !sale.cancelledAt &&
      (balance.remaining !== 0 || projection != null),
  );

  function back() {
    const heading = document.getElementById('sale-car');
    heading?.querySelector('a')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
  }
  onMount(() => {
    const root = ribbon.closest<HTMLElement>('.sale-record')!;
    const hero = root.querySelector<HTMLElement>('.hero')!;
    const viewport = window.visualViewport;
    let frame = 0;
    function update() {
      const phone = innerWidth < 768;
      const focused = document.activeElement;
      keyboard =
        !!viewport &&
        phone &&
        viewport.scale === 1 &&
        innerHeight - viewport.height > 125 &&
        viewport.height > 140 &&
        !!focused?.matches('input,textarea,[contenteditable=true]') &&
        root.contains(focused) &&
        !focused.closest('dialog');
      visualTop = keyboard ? Math.max(0, viewport?.offsetTop ?? 0) : 0;
      const bar = phone ? 0 : ribbon.getBoundingClientRect().top;
      const heading = hero.querySelector<HTMLElement>('h1')!.getBoundingClientRect();
      const person = hero.querySelector<HTMLElement>('.buyer-link b')?.getBoundingClientRect();
      visible =
        keyboard ||
        (phone
          ? hero.getBoundingClientRect().bottom <= 68 || heading.bottom <= 32
          : Math.min(heading.top, person?.top ?? Infinity) < bar + 1);
    }
    function reveal() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        update();
        const el = document.activeElement;
        if (
          !visible ||
          !(el instanceof HTMLElement) ||
          !root.contains(el) ||
          el.closest('dialog') ||
          ribbon.contains(el)
        )
          return;
        const box = el.getBoundingClientRect();
        if (!box.height) return;
        const top =
          (keyboard ? visualTop : innerWidth < 768 ? 64 : ribbon.getBoundingClientRect().top) +
          ribbon.offsetHeight +
          12;
        const bottom =
          (viewport?.offsetTop ?? 0) +
          (viewport?.height ?? innerHeight) -
          (keyboard ? 16 : innerWidth < 768 ? 92 : 16);
        if (box.height > bottom - top) return;
        if (keyboard && (box.top < top || box.bottom > bottom))
          window.scrollBy({ top: (box.top + box.bottom - top - bottom) / 2, behavior: 'instant' });
        else if (el.matches(':focus-visible') && box.top >= 0 && box.top < top)
          window.scrollBy({ top: box.top - top, behavior: 'instant' });
      });
    }
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--sale-ribbon', ribbon.offsetHeight + 'px');
      update();
    });
    observer.observe(ribbon);
    observer.observe(hero);
    update();
    window.addEventListener('scroll', update, { passive: true });
    viewport?.addEventListener('resize', reveal);
    viewport?.addEventListener('scroll', update);
    document.addEventListener('focusin', reveal);
    document.addEventListener('focusout', reveal);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      viewport?.removeEventListener('resize', reveal);
      viewport?.removeEventListener('scroll', update);
      document.removeEventListener('focusin', reveal);
      document.removeEventListener('focusout', reveal);
    };
  });
</script>

<div
  class="ribbon"
  data-sale-ribbon
  class:visible
  class:keyboard
  inert={!visible}
  aria-hidden={!visible}
  bind:this={ribbon}
  style:--keyboard={visualTop + 'px'}
>
  <div class="line">
    <button
      type="button"
      class="identify"
      onclick={back}
      title="Voltar ao início da ficha"
      aria-label={'Voltar à venda de ' + car.brand + ' ' + car.model + ' a ' + sale.customer.name}
    >
      <ChevronUp size={18} aria-hidden="true" />
      <span>
        <b>{sale.customer.name}</b>
        <span class="vehicle"
          ><span>{car.brand} {car.model}</span>{#if car.licensePlate}<bdi>{car.licensePlate}</bdi
            >{/if}</span
        >
      </span>
    </button>
    <div class="amount" class:projected={projection != null}>
      <small
        >{sale.cancelledAt
          ? 'Venda anulada'
          : projection === 'check'
            ? 'A confirmar'
            : projection != null
              ? 'Após registo'
              : balance.title}</small
      >
      {#if showAmount}<strong><SaleSummaryAmount value={formatEUR(amount / 100)} /></strong>{/if}
    </div>
  </div>
</div>

<style>
  .ribbon {
    position: fixed;
    inset: var(--crm-sticky-offset, 0px) 0 auto;
    z-index: 18;
    padding-inline: var(--crm-page-gutter);
    background: var(--color-bg-0);
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .ribbon.visible {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .ribbon::after {
    content: '';
    position: absolute;
    inset: 100% 0 auto;
    height: 13px;
    pointer-events: none;
    background: linear-gradient(to bottom, var(--color-bg-0) 7px, transparent);
  }
  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    max-width: 1260px;
    margin: auto;
    padding-block: 6px;
    border-bottom: 1px solid var(--color-border);
  }
  .identify {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 44px;
    text-align: left;
    cursor: pointer;
  }
  .identify > span {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
  }
  b,
  .vehicle > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .identify :global(svg) {
    flex: none;
    color: var(--color-text-muted);
  }
  .vehicle {
    display: flex;
    min-width: 0;
    gap: 9px;
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
  }
  .vehicle bdi {
    flex: none;
    color: var(--color-text);
    white-space: nowrap;
    font-weight: 650;
  }
  .amount {
    text-align: right;
    flex-shrink: 0;
    display: grid;
    gap: 2px;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 620;
  }
  small {
    font-size: inherit;
  }
  strong {
    font: 600 19px/1.15 var(--font-numeric);
    color: var(--color-text);
    white-space: nowrap;
  }
  .projected,
  .projected strong {
    color: var(--brand-text);
  }
  @media (hover: hover) and (pointer: fine) {
    .identify:hover b {
      color: var(--brand-text);
    }
  }
  @media (max-width: 767px) {
    .ribbon {
      top: var(--crm-sticky-offset, 64px);
    }
    .ribbon.keyboard {
      top: var(--keyboard);
      z-index: 26;
      transition: none;
    }
    .line {
      gap: 7px;
    }
    .identify {
      gap: 2px;
    }
    .identify :global(svg) {
      display: none;
    }
    .vehicle,
    .amount {
      font-size: 12px;
      gap: 5px;
    }
    strong {
      font-size: 16px;
    }
    .ribbon.keyboard .line {
      padding-block: 3px;
    }
  }
  @media (max-width: 359px) {
    .line {
      margin-inline: -6px;
    }
    .amount strong {
      font-size: 15px;
    }
    .vehicle {
      font-size: 11.5px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .ribbon {
      transition:
        top 0.2s ease,
        opacity 0.14s ease,
        visibility 0.14s ease;
    }
  }
</style>
