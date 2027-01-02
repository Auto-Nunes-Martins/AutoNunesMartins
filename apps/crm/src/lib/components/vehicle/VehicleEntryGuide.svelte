<script lang="ts">
  import { vehicleCreateSchema } from '@anm/types';
  import { Check, CornerRightDown } from 'lucide-svelte';
  import type { Snippet } from 'svelte';

  type Fields = {
    brand: string;
    model: string;
    licensePlate: string;
    year: number | string | undefined;
    fuel: string;
    purchasePrice: string;
    acquisitionDate: string | null;
  };
  let {
    formId,
    fields,
    disabled,
    children,
  }: {
    formId: string;
    fields: Fields;
    disabled: boolean;
    children: Snippet;
  } = $props();

  // Use the form's actual validators. An empty date is never an acquisition.
  const essential = [
    ['brand', 'Marca'],
    ['model', 'Modelo'],
    ['licensePlate', 'Matrícula'],
    ['year', 'Ano'],
    ['fuel', 'Combustível'],
    ['purchasePrice', 'Compra'],
    ['acquisitionDate', 'Aquisição'],
  ] as const;
  const missing = $derived(
    essential.filter(([field]) => {
      const value = fields[field];
      if (value == null || !String(value).trim()) return true;
      if (field === 'purchasePrice' && Number(value) < 0) return true;
      return !vehicleCreateSchema.shape[field].safeParse(value).success;
    }),
  );
  const progress = $derived(essential.length - missing.length);
  const next = $derived(missing[0]);

  function visit() {
    if (!next) return;
    const form = document.getElementById(formId);
    const input = form?.querySelector<HTMLElement>(
      next[0] === 'brand' ? '.field-brand [role="combobox"]' : '[name="' + next[0] + '"]',
    );
    if (!input) return;
    input.focus({ preventScroll: true });
    const label = input.closest('label') ?? input;
    label.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
</script>

<div class="requirement-bar" class:complete={!next}>
  <button
    type="button"
    class="progression"
    onclick={visit}
    disabled={disabled || !next}
    title={next ? 'Ir para ' + next[1] : 'Dados essenciais preenchidos'}
    aria-label={progress +
      ' de ' +
      essential.length +
      ' dados essenciais. ' +
      (next ? 'Ir para ' + next[1] : 'Preenchidos')}
  >
    <span class="meter" aria-hidden="true">
      <svg viewBox="0 0 42 42">
        <circle class="track" cx="21" cy="21" r="18" />
        <circle
          class="progress"
          cx="21"
          cy="21"
          r="18"
          pathLength={essential.length}
          stroke-dasharray={essential.length}
          stroke-dashoffset={essential.length - progress}
        />
      </svg>
      <span
        >{#if next}{progress}/{essential.length}{:else}<Check size={19} />{/if}</span
      >
    </span>
    <span class="next" aria-hidden="true">
      <small>{next ? 'Preenchidos' : 'Essenciais'}</small>
      <strong
        >{#if next}<CornerRightDown size={14} />{next[1]}{:else}Preenchidos{/if}</strong
      >
    </span>
  </button>
  {@render children()}
</div>

<style>
  .requirement-bar {
    position: sticky;
    background: var(--night);
    color: var(--night-text);
    border-radius: 32px;
    min-height: 58px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 7px;
    gap: 6px;
    top: var(--crm-sticky-offset, 10px);
    z-index: 12;
    margin: 0;
  }

  .progression {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: 10px;
    min-height: 46px;
    padding-inline: 2px;
    border-radius: 24px;
    text-align: left;
    color: inherit;
  }
  .progression:disabled {
    opacity: 1;
    cursor: default;
  }
  .meter {
    flex: 0 0 42px;
    height: 42px;
    display: grid;
    place-items: center;
    font: 530 14px/1 var(--font-numeric);
    font-variant-numeric: tabular-nums;
  }
  .meter > * {
    grid-area: 1/1;
  }
  .meter span {
    position: relative;
    display: grid;
    place-items: center;
  }
  @media (max-width: 767px) and (prefers-reduced-motion: no-preference) {
    .requirement-bar {
      transition: top 0.2s ease;
    }
  }
  .meter > svg {
    width: 100%;
    height: 100%;
    rotate: -90deg;
    fill: none;
    stroke-width: 3;
  }
  .track {
    stroke: var(--night-plate);
  }
  .progress {
    stroke: var(--brand-bright);
    stroke-linecap: round;
  }
  .complete .meter {
    color: var(--brand-bright);
  }
  .next {
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .next small {
    font: 500 12px/1.26 var(--font-sans);
    color: var(--night-muted);
  }
  .next strong {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 685 15px/1.25 var(--font-sans);
    overflow-wrap: anywhere;
  }
  .progression:focus-visible {
    outline: 2px solid white;
    outline-offset: 1px;
  }
  .progression:global([data-crm-press]) .meter {
    scale: 0.86;
  }
  .progression:global([data-crm-press]) .next {
    color: var(--brand-bright);
  }
  .requirement-bar :global(.crm-action) {
    min-height: 44px;
    height: auto;
    padding-block: 9px;
    font-weight: 650;
    flex: 0 1 auto;
  }
  .requirement-bar :global(.crm-action:focus-visible) {
    outline: 2px solid white;
    outline-offset: 1px;
  }
  @media (hover: hover) and (pointer: fine) {
    .progression:enabled:hover .next {
      color: var(--brand-bright);
    }
    .progression:enabled:hover .next :global(svg) {
      translate: 0 3px;
    }
  }
  @media (max-width: 500px) {
    .requirement-bar :global(.crm-action) {
      max-width: 49%;
      padding-inline: 13px;
      font-size: 13px;
      white-space: normal;
      line-height: 1.25;
    }
    .next strong {
      font-size: 14px;
    }
  }
  @media (max-width: 358px) {
    .requirement-bar {
      gap: 3px;
    }
    .progression {
      gap: 7px;
    }
    .meter {
      flex-basis: 38px;
      height: 38px;
      font-size: 13px;
    }
    .next :global(svg) {
      width: 11px;
    }
    .next strong {
      gap: 4px;
    }
    .next strong {
      font-size: 12.5px;
    }
    .requirement-bar :global(.crm-action) {
      padding-inline: 9px;
      font-size: 12.5px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .meter,
    .next,
    .next :global(svg) {
      transition:
        scale 0.18s var(--ease-brand),
        translate 0.2s var(--ease-brand),
        color 0.18s;
    }
    .progress {
      transition: stroke-dashoffset 0.36s var(--ease-brand);
    }
  }
</style>
