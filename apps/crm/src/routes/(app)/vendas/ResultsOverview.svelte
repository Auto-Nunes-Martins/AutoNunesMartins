<script lang="ts">
  import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-svelte';
  import type { SaleListTotals, SaleListParams } from '$lib/server/sales';
  import { formatEUR } from '$lib/utils/format';
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import Reveal from '../oportunidades/Reveal.svelte';

  type Order = NonNullable<SaleListParams['sortBy']>;
  let {
    totals,
    filters,
    busy,
    onorder,
  }: {
    totals: SaleListTotals;
    filters: SaleListParams;
    busy: boolean;
    onorder: (by: Order, dir: 'asc' | 'desc') => void;
  } = $props();
  const sortBy = $derived(filters.sortBy ?? 'saleDate');
  const ascending = $derived(filters.sortDir === 'asc');
  const options = [
    { id: 'saleDate', label: 'Data da venda' },
    { id: 'salePrice', label: 'Preço de venda' },
    { id: 'realProfit', label: 'Resultado' },
    { id: 'marginPct', label: 'Margem' },
  ] as const;
  const uid = $props.id();
  const pct = new Intl.NumberFormat('pt-PT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
  let expanded = $state(false);
</script>

{#snippet money(value: string)}
  <dd class:large={Math.abs(Number(value)) >= 100000}>
    {#if busy}…{:else}<SaleSummaryAmount value={formatEUR(value)} subtle />{/if}
  </dd>
{/snippet}
<div class="business">
  <div class="summary">
    <dl>
      <div>
        <dt>Vendas</dt>
        {@render money(totals.revenue)}
      </div>
      <div class:loss={Number(totals.profit) < 0}>
        <dt>Resultado</dt>
        {@render money(totals.profit)}
      </div>
      <div class="margin">
        <dt>Margem global</dt>
        <dd>
          {busy ? '…' : Number(totals.revenue) > 0 ? pct.format(totals.avgMarginPct) + ' %' : '—'}
        </dd>
      </div>
    </dl>
    <button
      type="button"
      class="extra"
      aria-label="Detalhe dos totais"
      aria-expanded={expanded}
      aria-controls={uid}
      onclick={() => (expanded = !expanded)}
    >
      <span>Detalhe<span class="wide">&nbsp;dos totais</span></span><ChevronDown
        size={17}
        aria-hidden="true"
      />
    </button>
  </div>
  {#if !busy && totals.taxReview}
    <p class="review">
      IVA por apurar em {totals.taxReview}
      {totals.taxReview === 1 ? 'venda' : 'vendas'} · Resultado e margem provisórios
    </p>
  {/if}
  <Reveal open={expanded} id={uid}>
    <div class="detail">
      <dl>
        <div>
          <dt>Despesas</dt>
          {@render money(totals.expenses)}
        </div>
        <div>
          <dt>IVA</dt>
          {@render money(totals.vat)}
        </div>
        <div>
          <dt>Comissão líquida</dt>
          {@render money(totals.commission)}
        </div>
      </dl>
      <p>
        {#if !busy}Totais {totals.count === 1
            ? 'da venda selecionada'
            : 'das ' + totals.count + ' vendas filtradas'}.{/if}{' '}A margem global é o resultado a
        dividir pelo valor das vendas.
      </p>
    </div>
  </Reveal>
</div>
<div class="order" role="group" aria-label="Ordenar resultados">
  <label
    >{options.find((item) => item.id === sortBy)?.label ?? 'Data da venda'}<ChevronDown
      size={16}
      aria-hidden="true"
    />
    <select
      aria-label="Ordenar vendas por"
      value={sortBy}
      onchange={(event) => onorder(event.currentTarget.value as Order, 'desc')}
    >
      {#each options as option}<option value={option.id}>{option.label}</option>{/each}
    </select>
  </label>
  <button
    type="button"
    title={ascending ? 'Ordem crescente' : 'Ordem decrescente'}
    aria-label={ascending ? 'Ordenar por ordem decrescente' : 'Ordenar por ordem crescente'}
    onclick={() => onorder(sortBy, ascending ? 'desc' : 'asc')}
  >
    {#if ascending}<ArrowUp size={18} aria-hidden="true" />{:else}<ArrowDown
        size={18}
        aria-hidden="true"
      />{/if}
    <span
      >{sortBy === 'saleDate'
        ? ascending
          ? 'Mais antigas'
          : 'Mais recentes'
        : ascending
          ? 'Crescente'
          : 'Decrescente'}</span
    >
  </button>
</div>

<style>
  .business {
    margin: 17px 0 10px;
    padding: 20px 24px;
    border-radius: 22px;
    background: linear-gradient(112deg, var(--night) 23%, var(--night-plate));
    color: var(--night-text);
    font-variant-numeric: tabular-nums;
  }
  .summary,
  dl,
  .order,
  label,
  button {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .summary,
  dl {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  dl {
    flex: 1;
    min-width: 0;
    gap: 12px 30px;
  }
  .review {
    color: var(--night-warning);
    margin-top: 8px;
    font-size: 13px;
    font-weight: 570;
    line-height: 1.35;
  }
  dt {
    color: var(--night-muted);
    font: 575 13px/1.35 var(--font-sans);
  }
  dd {
    font: 600 clamp(21px, 2.4cqi, 32px)/1.2 var(--font-numeric);
    white-space: nowrap;
    margin-top: 3px;
  }
  dd.large {
    font-size: clamp(18px, 2.1cqi, 30px);
  }
  .loss dd {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  button,
  label {
    border-radius: 24px;
    padding: 0 16px;
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
    font: 650 14px/1.3 var(--font-sans);
    cursor: pointer;
    gap: 9px;
  }
  .extra {
    margin-left: 24px;
    color: inherit;
    background: color-mix(in srgb, currentColor 11%, transparent);
  }
  .extra[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .extra:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }
  .detail {
    padding-top: 22px;
  }
  .detail dl {
    justify-content: flex-start;
    gap: 16px 42px;
  }
  .detail dd {
    font-size: 19px;
  }
  p {
    margin-top: 14px;
    font-size: 13px;
    line-height: 1.55;
  }
  .order {
    justify-content: flex-end;
    gap: 6px;
    flex-wrap: wrap;
  }
  .order label,
  .order button {
    background: var(--color-bg-1);
    color: var(--color-text);
    position: relative;
  }
  .order label:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  @container sales (max-width:925px) {
    .business {
      padding: 10px 16px;
    }
    .summary {
      gap: 8px 20px;
    }
    .extra {
      margin-left: 0;
    }
    .extra span {
      font-size: 13px;
    }
    dl {
      gap: 12px 20px;
    }
  }
  @container sales (max-width:760px) {
    .summary dl {
      flex: 1 0 100%;
      gap: 8px 18px;
    }
    .extra {
      padding: 0 10px;
      margin-left: -9px;
      background: transparent;
    }
    .detail {
      padding-block: 3px 9px;
    }
    .detail dl {
      gap: 8px 14px;
    }
    .detail dd {
      font-size: 16px;
    }
    .order {
      justify-content: space-between;
    }
    label,
    .order button {
      font-size: 13px;
      padding: 0 12px;
    }
  }
  @container sales (max-width:500px) {
    .business {
      padding: 15px 14px 5px;
    }
    .summary {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 3px 8px;
    }
    .summary dl {
      display: contents;
    }
    .summary dl > div:nth-child(2) {
      text-align: right;
    }
    .margin {
      display: flex;
      align-items: baseline;
      gap: 5px;
      grid-column: 1;
    }
    .wide {
      display: none;
    }
    .summary {
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.82fr);
    }
    .summary dl > div:nth-child(2) {
      justify-self: end;
    }
    .review {
      margin-top: 0;
      font-size: 12px;
      padding-bottom: 7px;
    }
    .margin dt {
      font-size: 12px;
    }
    .margin dd {
      font-size: 16px;
    }
    .extra {
      justify-self: end;
      grid-column: 2;
      margin: 0;
      padding: 0 2px 0 6px;
      gap: 4px;
      justify-content: flex-end;
    }
    dd {
      font-size: clamp(17px, 5.2cqi, 21px);
    }
    dd.large {
      font-size: clamp(15px, 4.7cqi, 19px);
    }
    .summary:has(dd.large) {
      gap: 4px;
    }
  }
  @container sales (max-width:340px) {
    .business {
      padding-inline: 10px;
    }
    label,
    .order button {
      font-size: 12px;
      padding: 0 7px;
      gap: 5px;
    }
    .margin dt {
      font-size: 11.5px;
    }
    .margin dd {
      font-size: 14px;
    }
    .extra span {
      font-size: 12px;
    }
    .review {
      font-size: 11.5px;
    }
    .summary {
      grid-template-columns: minmax(0, 1fr) auto;
    }
  }
  @media (max-height: 740px) and (max-width: 740px) {
    .business {
      margin: 8px 0 5px;
      padding-block: 10px 4px;
    }
    .business .summary {
      row-gap: 0;
    }
    .business .margin {
      flex-wrap: wrap;
    }
    .order label,
    .order button {
      background: transparent;
    }
    .order button {
      padding-right: 0;
    }
    .order label {
      padding-left: 0;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .order label:hover,
    .order button:hover {
      background: var(--color-bg-3);
    }
    .extra:hover {
      background: color-mix(in srgb, currentColor 19%, transparent);
    }
  }
  button:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    label,
    button :global(svg) {
      transition:
        background 0.19s,
        color 0.19s,
        rotate 0.24s var(--ease-brand),
        scale 0.19s;
    }
    button:global([data-crm-press]) :global(svg) {
      scale: 0.86;
      transition-duration: 0.065s;
    }
  }
</style>
