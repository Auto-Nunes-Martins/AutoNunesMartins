<script lang="ts">
  import { X, ChevronRight } from 'lucide-svelte';
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { BalanceFilter, SaleListResponse } from '$lib/server/sales';
  let {
    figures,
    chosen,
    switchTo,
    busy,
  }: {
    figures: NonNullable<SaleListResponse['collections']>;
    chosen?: BalanceFilter;
    switchTo: (key: BalanceFilter | undefined) => void;
    busy: boolean;
  } = $props();
  const types = [
    {
      key: 'UNVERIFIED',
      label: 'Por confirmar',
      help: 'O histórico de recebimentos ainda não permite calcular o saldo.',
    },
    { key: 'CREDIT', label: 'Crédito a rever', help: 'Contrapartidas acima do preço de venda.' },
    { key: 'SETTLED', label: 'Liquidadas', help: 'Vendas com saldo confirmado de zero.' },
  ] as const;
  const showAmount = $derived(!chosen || chosen === 'DUE');
  const total = $derived(Object.values(figures.count).reduce((a, b) => a + b, 0));
  function pick(id: BalanceFilter) {
    switchTo(chosen === id ? undefined : id);
  }
</script>

{#if total || chosen || busy}
  <div
    class="scope"
    role="group"
    aria-label="Saldos de todas as vendas da pesquisa"
    class:updating={busy}
  >
    <button
      type="button"
      class="due"
      class:alternative={!showAmount}
      aria-pressed={chosen === 'DUE'}
      onclick={() => pick('DUE')}
      title="Montante em falta nas vendas com saldo conhecido. Abrir ou retirar o filtro."
    >
      <span
        >Por receber{#if showAmount && !busy && figures.count.DUE > 0}<span class="dot">·</span
          >{figures.count.DUE}
          {figures.count.DUE === 1 ? 'venda' : 'vendas'}{/if}</span
      >
      <strong class:long={showAmount && Number(figures.amountDue) >= 1000000}>
        {#if busy}…{:else if !showAmount}{figures.count.DUE}
          {figures.count.DUE === 1 ? 'venda' : 'vendas'}{:else if figures.amountDue == null}Por
          apurar{:else}<SaleSummaryAmount value={formatEUR(figures.amountDue)} subtle />{/if}
      </strong>
      <i aria-hidden="true"
        >{#if chosen === 'DUE'}<X size={15} />{:else}<ChevronRight size={17} />{/if}</i
      >
      {#if chosen === 'DUE'}<span class="sr-only">Retirar filtro</span>{/if}
    </button>
    <div class="groups">
      {#each types as type (type.key)}
        {#if type.key !== 'CREDIT' || figures.count.CREDIT || chosen === 'CREDIT'}
          <button
            type="button"
            class="group"
            aria-pressed={chosen === type.key}
            title={type.help}
            onclick={() => pick(type.key)}
          >
            <span>{type.label}</span>
            <b>{busy ? '…' : figures.count[type.key]}</b>
            {#if chosen === type.key}<span class="sr-only">Retirar filtro</span><i
                aria-hidden="true"><X size={14} /></i
              >{/if}
          </button>
        {/if}
      {/each}
    </div>
  </div>
{/if}

<style>
  .scope {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 2px 6px;
    margin: 17px 0 12px;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  button {
    cursor: pointer;
    min-height: 44px;
    text-align: left;
    border-radius: 20px;
    position: relative;
  }
  .due {
    background: var(--night-plate);
    color: var(--night-text);
    padding: 13px 44px 13px 20px;
    display: grid;
    align-content: center;
    flex: 0 1 36%;
    min-width: max-content;
    gap: 2px;
  }
  .due.alternative {
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  .due.alternative strong {
    font-size: clamp(17px, 2.1cqi, 23px);
  }
  .due .dot {
    margin-inline: 4px;
  }
  .due span {
    font: 600 13px/1.3 var(--font-sans);
  }
  .due strong {
    font: 600 clamp(21px, 2.4cqi, 31px)/1.16 var(--font-numeric);
    white-space: nowrap;
    letter-spacing: 0;
  }
  .due strong.long {
    font-size: clamp(17px, 2.2cqi, 26px);
  }
  .due i {
    position: absolute;
    right: 13px;
    top: 50%;
    margin-top: -13px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: color-mix(in srgb, currentColor 16%, transparent);
  }
  .due[aria-pressed='true'] {
    background: var(--action);
    color: var(--action-ink);
  }
  .groups {
    flex: 1;
    display: flex;
    gap: 6px;
    min-width: 0;
  }
  .group {
    background: var(--color-bg-1);
    flex: 1;
    padding: 12px 19px;
    font: 580 14px/1.35 var(--font-sans);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
    flex-wrap: wrap;
  }
  .group span {
    margin-right: auto;
  }
  .group [aria-hidden='true'] {
    flex-shrink: 0;
  }
  .group i {
    display: grid;
    place-items: center;
    min-height: 18px;
    border-radius: 20px;
    aspect-ratio: 1;
    background: color-mix(in srgb, currentColor 16%, transparent);
  }
  .group b {
    font: 600 26px/1.16 var(--font-numeric);
  }
  .group[aria-pressed='true'] {
    color: var(--action-ink);
    background: var(--action);
  }
  .updating button {
    cursor: progress;
  }
  @container sales (max-width:780px) {
    .scope {
      margin-block: 12px 9px;
    }
    .due {
      flex: 1.38;
      padding: 10px 24px 10px 15px;
    }
    .due span {
      font-size: 12px;
    }
    .due i {
      background: none;
      right: 4px;
    }
    .due strong {
      font-size: clamp(20px, 5.9cqi, 27px);
    }
    .due strong.long {
      font-size: clamp(17px, 5.2cqi, 23px);
    }
    .groups {
      flex: 1;
      flex-direction: column;
      gap: 2px;
      min-width: 44%;
    }
    .group,
    .group[aria-pressed='true'] {
      flex-wrap: nowrap;
    }
    .group span:not(.sr-only) {
      min-width: 0;
      line-height: 1.15;
      text-wrap: pretty;
    }
    .group i {
      flex: none;
    }
    .due {
      min-width: 0;
    }
    .group b {
      flex: none;
    }
    .group {
      flex: 1;
      padding: 6px 12px;
      gap: 3px 6px;
      font-size: 13px;
      border-radius: 11px;
    }
    .group:first-child {
      border-top-left-radius: 17px;
      border-top-right-radius: 17px;
    }
    .group:last-child {
      border-bottom-left-radius: 17px;
      border-bottom-right-radius: 17px;
    }
    .group b {
      font-size: 18px;
    }
    .group[aria-pressed='true'] {
      padding-inline: 10px 6px;
      gap: 4px;
    }
    .group[aria-pressed='true'] b {
      font-size: 17px;
    }
    .group i {
      min-height: 16px;
    }
  }
  @container sales (max-width:340px) {
    .scope {
      gap: 4px;
      margin-top: 8px;
    }
    .groups {
      min-width: 45%;
    }
    .groups .group[aria-pressed='true'] {
      gap: 3px;
      padding-inline: 8px 6px;
    }
    .group {
      font-size: 12px;
      padding: 4px 8px;
      gap: 2px;
    }
    .due {
      padding-inline: 11px 16px;
    }
    .due i {
      right: 3px;
      width: 17px;
    }
    .due:not([aria-pressed='true']) i {
      display: none;
    }
    .group[aria-pressed='true'] {
      padding-inline: 8px 4px;
      gap: 2px;
    }
    .group[aria-pressed='true'] b {
      font-size: 15px;
    }
    .due span {
      font-size: 11.5px;
    }
    .group b {
      font-size: 16px;
    }
    .due strong {
      font-size: clamp(17px, 6.1cqi, 19px);
    }
    .due strong.long {
      font-size: clamp(14px, 5.25cqi, 17px);
    }
    .due .dot {
      margin-inline: 2px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .due:not([aria-pressed='true']):hover {
      background: var(--action-hover);
      color: var(--action-ink);
    }
    .group:not([aria-pressed='true']):hover {
      background: var(--color-bg-3);
    }
  }
  button:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    .due i,
    .group b {
      transition:
        background 0.19s,
        color 0.19s,
        scale 0.19s var(--ease-brand);
    }
    button:global([data-crm-press]) :is(i, b) {
      scale: 0.87;
      transition-duration: 0.065s;
    }
  }
</style>
