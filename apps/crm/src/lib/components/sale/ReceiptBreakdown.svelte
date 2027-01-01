<script lang="ts">
  import { ChevronDown } from 'lucide-svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { SaleBalance } from './saleBalance';
  import type { SaleDetailResponse } from '$lib/server/sales';

  let {
    sale,
    balance,
    projection,
    canShowTrade,
    showTrade = $bindable(false),
  }: {
    sale: SaleDetailResponse;
    balance: SaleBalance;
    projection: number;
    canShowTrade: boolean;
    showTrade?: boolean;
  } = $props();

  const euros = (cents: number) => formatEUR(cents / 100);
  const dueLabel = (cents: number) =>
    !sale.receiptsReviewed
      ? 'por confirmar'
      : cents < 0
        ? 'crédito a rever'
        : cents === 0
          ? ''
          : 'por receber';
  const total = $derived(Math.round(Number(sale.salePrice) * 100));
  const amount = $derived(euros(Math.abs(balance.remaining)));
  // A retoma é uma parcela do preço, separada do dinheiro já recebido.
  const chart = $derived(
    sale.receiptsReviewed && !sale.cancelledAt && total > 0 && balance.remaining >= 0,
  );
  const part = (cents: number) => (total ? Math.min(100, Math.max(0, (cents / total) * 100)) : 0);
  const paid = $derived(part(balance.paid));
  const trade = $derived(part(total - balance.net));
  const preview = $derived(part(projection));
</script>

<div class="breakdown" class:cancelled={!!sale.cancelledAt} class:chart>
  {#if !sale.cancelledAt}
    <div
      class="balance"
      class:large={amount.length > 12}
      class:long={amount.length > 15}
      class:attention={!sale.receiptsReviewed || balance.remaining < 0}
      class:paid={sale.receiptsReviewed && balance.remaining === 0}
    >
      {#if chart}
        <svg class="payment-arcs" viewBox="0 0 120 120" aria-hidden="true">
          <g transform="rotate(-90 60 60)" fill="none" stroke-width="6">
            <circle cx="60" cy="60" r="56" stroke="var(--track)" />
            <circle
              cx="60"
              cy="60"
              r="56"
              stroke="var(--color-info)"
              pathLength="100"
              stroke-dasharray={trade + ' 100'}
            />
            <circle
              cx="60"
              cy="60"
              r="56"
              stroke="var(--color-success)"
              pathLength="100"
              stroke-dasharray={paid + ' 100'}
              stroke-dashoffset={-trade}
            />
            <circle
              cx="60"
              cy="60"
              r="56"
              stroke="var(--color-success)"
              stroke-opacity=".38"
              pathLength="100"
              stroke-dasharray={preview + ' 100'}
              stroke-dashoffset={-(trade + paid)}
            />
          </g>
        </svg>
      {/if}
      <span>{sale.receiptsReviewed && balance.remaining === 0 ? 'Saldo' : balance.title}</span>
      {#if sale.receiptsReviewed}<strong>{balance.remaining === 0 ? 'Liquidado' : amount}</strong
        >{/if}
    </div>
  {/if}

  <div class="numbers">
    <div class="key">
      {#if !sale.receiptsReviewed && !sale.receipts?.length}
        <span>Sem recebimentos registados</span>
      {:else}
        <span class="money">{sale.receiptsReviewed ? 'Recebido' : 'Registado'}</span>
        <b>{euros(balance.paid)}</b>
      {/if}
    </div>
    {#if sale.tradeIn}
      {#if canShowTrade}
        <button
          type="button"
          class="key trade"
          aria-expanded={showTrade}
          onclick={() => (showTrade = !showTrade)}
        >
          <span class="allowance">Retoma <ChevronDown size={15} aria-hidden="true" /></span>
          <b>{formatEUR(sale.tradeIn.allowanceValue)}</b>
        </button>
      {:else}
        <div class="key">
          <span class="allowance">Retoma</span><b>{formatEUR(sale.tradeIn.allowanceValue)}</b>
        </div>
      {/if}
    {/if}
    {#if sale.receiptsReviewed && !sale.cancelledAt && balance.lenderRemaining !== null && balance.customerRemaining !== null}
      <dl class="payer-balances" aria-label="Saldo por pagador">
        <div>
          <dt>Cliente <span>{dueLabel(balance.customerRemaining)}</span></dt>
          <dd>
            {balance.customerRemaining === 0
              ? 'Nada por receber'
              : euros(Math.abs(balance.customerRemaining))}
          </dd>
        </div>
        <div>
          <dt>Financeira <span>{dueLabel(balance.lenderRemaining)}</span></dt>
          <dd>
            {balance.lenderRemaining === 0
              ? 'Nada por receber'
              : euros(Math.abs(balance.lenderRemaining))}
          </dd>
        </div>
      </dl>
    {/if}
  </div>
</div>

<style>
  .breakdown {
    --track: color-mix(in srgb, var(--color-text-muted) 20%, var(--color-bg-1));
    color: var(--color-text);
    display: grid;
    grid-template-columns: minmax(178px, 33%) minmax(0, 1fr);
    gap: clamp(24px, 6cqi, 60px);
    align-items: center;
  }
  .breakdown.cancelled {
    display: block;
  }
  .balance {
    position: relative;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 3px;
    container-type: inline-size;
  }
  .chart .balance {
    aspect-ratio: 1;
    width: 100%;
    max-width: 220px;
    justify-self: center;
  }
  .payment-arcs {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .balance span {
    font: 550 14px/1.3 var(--font-sans);
    color: var(--color-text-muted);
    text-align: center;
  }
  strong {
    font: 735 clamp(20px, 12.7cqi, 29px)/1.28 var(--font-display);
    letter-spacing: -0.02em;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .large strong {
    font-size: 10.1cqi;
  }
  .long strong {
    font-size: 8.6cqi;
  }
  .attention span {
    color: var(--color-warning);
  }
  .paid :is(strong, span) {
    color: var(--color-success);
  }
  .numbers {
    min-width: 0;
  }
  .key,
  .payer-balances div {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    text-align: left;
    gap: 0 12px;
    min-height: 39px;
  }
  .key span,
  dt {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--color-text-muted);
    font: 500 15px/1.4 var(--font-sans);
  }
  .chart .key span::before {
    content: '';
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--color-info);
  }
  .chart .key span.money::before {
    background: var(--color-success);
  }
  .trade {
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .trade[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .trade[aria-expanded='true'] span {
    color: var(--color-text);
  }
  b,
  dd {
    margin: 0 0 0 auto;
    white-space: nowrap;
    font: 620 17px/1.44 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  dl {
    margin: 10px 0 0;
    padding-top: 10px;
    border-top: 1px solid var(--color-border);
  }
  dt {
    color: var(--color-text);
  }
  .payer-balances dt span {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  @media (hover: hover) and (pointer: fine) {
    .trade:hover span {
      color: var(--color-text);
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .trade span {
      transition: color 0.14s ease;
    }
    .trade :global(svg) {
      transition: transform 175ms var(--ease-brand);
    }
    .payment-arcs circle {
      transition:
        stroke-dasharray 0.22s var(--ease-brand),
        stroke-dashoffset 0.22s var(--ease-brand);
    }
  }
  @media (pointer: coarse) {
    .trade {
      min-height: 44px;
    }
  }
  @container ledger (max-width:540px) {
    .breakdown {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .chart .balance {
      width: 186px;
    }
    .key,
    .payer-balances div {
      min-height: 36px;
    }
    .trade.key {
      min-height: 44px;
    }
    b,
    dd {
      font-size: 16px;
    }
    .payer-balances dt span {
      font-size: 12px;
    }
    .balance:not(:has(svg)) strong {
      font-size: clamp(20px, 7cqi, 29px);
    }
  }
</style>
