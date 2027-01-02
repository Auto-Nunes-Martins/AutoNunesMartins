<script lang="ts">
  import { Check, ChevronDown, Plus } from 'lucide-svelte';
  import { receiptPayers, type SaleReceiptEntry } from '@anm/types';
  import { formatEUR } from '$lib/utils/format';
  import SaleSummaryAmount from './SaleSummaryAmount.svelte';
  import type { SaleBalance } from './saleBalance';
  import type { SaleDetailResponse } from '$lib/server/sales';

  type Payer = SaleReceiptEntry['payer'];
  let {
    sale,
    balance,
    documentsHref,
    projection = 0,
    canShowTrade,
    showTrade = $bindable(false),
    onadd,
    disabled = false,
  }: {
    sale: SaleDetailResponse;
    documentsHref?: string;
    balance: SaleBalance;
    projection?: number;
    canShowTrade: boolean;
    showTrade?: boolean;
    onadd: (event: MouseEvent, payer: Payer) => void;
    disabled?: boolean;
  } = $props();

  const euros = (cents: number) => formatEUR(cents / 100);
  const total = $derived(Math.round(Number(sale.salePrice) * 100));
  const split = $derived(sale.financeExpected != null && !!sale.receiptsReviewed);
  const settled = $derived(sale.receiptsReviewed && balance.remaining === 0);
  const deposits = $derived(
    (sale.receipts ?? []).reduce(
      (sum, r) =>
        r.voidReason || r.kind !== 'DEPOSIT' ? sum : sum + Math.round(Number(r.amount) * 100),
      0,
    ),
  );
  const paidLabel = $derived(
    !sale.receiptsReviewed
      ? 'Registado'
      : balance.paid > 0 && deposits === balance.paid
        ? 'Sinal recebido'
        : 'Recebido',
  );
  const remainingLabel = $derived(
    balance.remaining < 0 ? 'Crédito a rever' : settled ? 'Saldo' : 'Por receber',
  );
  const canAdd = $derived(!sale.cancelledAt && balance.remaining > 0);
  const chart = $derived(
    sale.receiptsReviewed && !sale.cancelledAt && total > 0 && balance.remaining >= 0,
  );
  const part = (cents: number) =>
    (total ? Math.min(100, Math.max(0, (cents / total) * 100)) : 0) + '%';
  const payers = $derived([
    { key: 'CUSTOMER', due: balance.customerRemaining, received: balance.customerPaid },
    { key: 'LENDER', due: balance.lenderRemaining, received: balance.lenderPaid },
  ] as const);
  const preferred = $derived(
    balance.customerRemaining === 0 && balance.lenderRemaining ? 'LENDER' : 'CUSTOMER',
  );
</script>

<div class="account" class:cancelled={!!sale.cancelledAt} class:unverified={!sale.receiptsReviewed}>
  <div class="price">
    <span>{sale.cancelledAt ? 'Venda original' : 'Total da venda'}</span>
    <strong>{formatEUR(sale.salePrice)}</strong>
  </div>
  <div class="totals">
    <div class="money">
      {#if sale.receiptsReviewed || sale.receipts?.some((r) => !r.voidReason)}<span
          >{paidLabel}</span
        >{:else}<span>Movimentos</span>{/if}
      {#if !sale.receiptsReviewed && !sale.receipts?.some((r) => !r.voidReason)}
        <strong class="unknown">Nenhum</strong>
      {:else}
        <strong><SaleSummaryAmount value={euros(balance.paid)} /></strong>
      {/if}
    </div>
    {#if !sale.cancelledAt}
      <div class="balance-link" class:warn={balance.remaining < 0 || !sale.receiptsReviewed}>
        {#if sale.receiptsReviewed}
          <span>{remainingLabel}</span>
          {#if settled}
            <strong><Check size={18} strokeWidth={2.6} aria-hidden="true" /> Liquidado</strong>
          {:else}
            <strong><SaleSummaryAmount value={euros(Math.abs(balance.remaining))} /></strong>
          {/if}
        {:else}
          <span>Saldo</span>
          <strong class="unknown">Por confirmar</strong>
        {/if}
      </div>
    {/if}
  </div>
  {#if chart}
    <div class="rail" aria-hidden="true">
      <div class="trade-portion" style:width={part(total - balance.net)}></div>
      <div class="paid-portion" style:width={part(balance.paid)}></div>
      <div class="proposed-portion" style:width={part(projection)}></div>
    </div>
  {/if}
  {#if deposits && deposits !== balance.paid}
    <small>Inclui {euros(deposits)} de sinal.</small>
  {/if}
  {#if sale.tradeIn}
    {#if canShowTrade}
      <button
        type="button"
        class="trade"
        aria-expanded={showTrade}
        onclick={() => (showTrade = !showTrade)}
      >
        <span>Retoma <ChevronDown size={16} aria-hidden="true" /></span>
        <b>{formatEUR(sale.tradeIn.allowanceValue)}</b>
      </button>
    {:else}
      <div class="trade"><span>Retoma</span><b>{formatEUR(sale.tradeIn.allowanceValue)}</b></div>
    {/if}
  {/if}
</div>

{#if !sale.cancelledAt}
  {#if !sale.receiptsReviewed}
    <p class="unconfirmed">
      Confirme os pagamentos nos documentos da venda. Registe apenas os movimentos em falta.
    </p>
    {#if documentsHref}<a href={documentsHref} class="source">Consultar documentos</a>{/if}
  {/if}
  <div class="payer-balances">
    {#if split}
      {#each payers as row (row.key)}
        {@const due = row.due ?? 0}
        {@const canPay = canAdd && due > 0}
        <div class="payer" class:done={due === 0} class:over={due < 0}>
          <div class="who">
            <b>{receiptPayers[row.key]}</b>
            <small
              >{row.received
                ? euros(row.received) + ' recebidos'
                : due > 0
                  ? 'Sem entradas'
                  : 'Sem movimentos'}</small
            >
          </div>
          <div class="due">
            {#if due === 0}
              <span class="complete"
                ><Check size={15} strokeWidth={2.4} aria-hidden="true" />Nada por receber</span
              >
            {:else}
              {#if due < 0}<small>Crédito a rever</small>{:else}<small>Por receber</small>{/if}
              <strong><SaleSummaryAmount value={euros(Math.abs(due))} /></strong>
            {/if}
          </div>
          {#if canPay}
            <button
              type="button"
              class="add"
              class:add-receipt={preferred === row.key}
              aria-label={'Registar recebimento ' +
                (row.key === 'CUSTOMER' ? 'do cliente' : 'da financeira')}
              title={'Registar recebimento ' +
                (row.key === 'CUSTOMER' ? 'do cliente' : 'da financeira')}
              {disabled}
              onclick={(e) => onadd(e, row.key)}
            >
              <span
                ><Plus size={17} strokeWidth={2.4} aria-hidden="true" /><span class="action-text"
                  >Registar</span
                ></span
              >
            </button>
          {/if}
        </div>
      {/each}
    {:else}
      {#if balance.lenderPaid > 0}
        <p>
          Registado · Financeira {euros(balance.lenderPaid)}{#if balance.customerPaid}, cliente {euros(
              balance.customerPaid,
            )}{/if}.
        </p>
      {/if}
      {#if canAdd}
        <div class="no-split">
          {#if sale.receiptsReviewed}<span>Sem repartição definida</span>{/if}
          <button
            type="button"
            class="add add-receipt"
            {disabled}
            onclick={(e) => onadd(e, preferred)}
          >
            <span><Plus size={17} strokeWidth={2.4} aria-hidden="true" />Registar recebimento</span>
          </button>
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .account {
    --edge: clamp(15px, 4.35cqi, 23px);
    border-radius: 21px;
    padding: 14px var(--edge) 18px;
    background: linear-gradient(112deg, var(--night) 23%, var(--night-plate));
    color: var(--night-text);
    font: 520 14px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .price,
  .totals,
  .trade,
  .no-split {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  .price {
    padding-bottom: 10px;
    border-bottom: 1px solid #ffffff25;
  }
  .price span,
  .totals > div > span,
  small {
    color: var(--night-muted);
    font: 520 clamp(12px, 3.8cqi, 14px)/1.4 var(--font-sans);
  }
  .price strong,
  .trade b {
    font: 550 clamp(15px, 4.8cqi, 19px)/1.3 var(--font-numeric);
  }
  .totals {
    padding-top: 10px;
    align-items: flex-end;
  }
  .totals > div {
    display: grid;
    gap: 3px;
    flex: 0 0 auto;
  }
  .totals strong {
    white-space: nowrap;
    display: block;
    font: 600 clamp(17px, 5.6cqi, 30px)/1.15 var(--font-numeric);
    letter-spacing: -0.006em;
  }
  .balance-link {
    text-align: right;
    margin-left: auto;
  }
  .balance-link strong :global(svg) {
    display: inline-block;
    vertical-align: -2px;
  }
  .totals .unknown {
    font: 680 clamp(14px, 4.25cqi, 22px)/1.35 var(--font-display);
  }
  .totals .warn strong {
    color: var(--night-warning);
  }
  .rail {
    width: 100%;
    margin-top: 15px;
    height: 7px;
    display: flex;
    overflow: hidden;
    border-radius: 8px;
    background: #ffffff30;
  }
  .rail > div {
    flex: 0 1 auto;
  }
  .trade-portion {
    background: var(--night-muted);
  }
  .paid-portion {
    background: var(--brand-bright);
  }
  .money > span::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 4px;
    background: var(--brand-bright);
    margin-right: 6px;
  }
  .unverified .money > span::before,
  .cancelled .money > span::before {
    display: none;
  }
  .proposed-portion {
    background: repeating-linear-gradient(130deg, var(--night-text) 0 2px, transparent 2px 4px);
  }
  .account > small {
    display: block;
    margin-top: 8px;
  }
  .account:has(.trade) {
    padding-bottom: 6px;
  }
  .trade {
    margin-top: 4px;
    width: 100%;
    min-height: 44px;
    font-weight: 600;
    cursor: pointer;
  }
  .trade > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .trade > span::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--night-muted);
  }
  .trade[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .trade:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
    border-radius: 10px;
  }
  .payer,
  .no-split {
    min-height: 69px;
    border-bottom: 1px solid var(--color-border);
  }
  .no-split {
    color: var(--color-text-muted);
    font-size: 13px;
    padding-block: 6px;
  }
  .no-split .add {
    margin-left: auto;
  }
  .payer {
    display: grid;
    grid-template-columns: 1fr auto auto;
    gap: 4px 10px;
    align-items: center;
    padding-block: 9px;
  }
  .payer .due {
    margin-left: auto;
    text-align: right;
  }
  .payer .due:last-child {
    grid-column: 2/-1;
  }
  .who b {
    display: block;
    font-weight: 670;
    font-size: 15px;
  }
  .payer small {
    display: block;
    color: var(--color-text-muted);
    font-size: 13px;
    overflow-wrap: normal;
  }
  .due strong {
    font: 600 clamp(16px, 5.2cqi, 21px)/1.15 var(--font-numeric);
    white-space: nowrap;
  }
  .payer.over .due {
    color: var(--color-warning);
  }
  .complete {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 620;
    font-size: 13px;
    color: var(--color-success);
  }
  .add {
    min-width: 44px;
    min-height: 45px;
    display: grid;
    place-items: center;
    cursor: pointer;
    border-radius: 26px;
  }
  .add > span {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    background: var(--action);
    color: var(--action-ink);
    font: 680 13px/1.3 var(--font-sans);
    min-height: 40px;
    padding-inline: 14px;
    border-radius: 28px;
  }
  .add:disabled {
    opacity: 0.52;
    cursor: default;
  }
  .add:focus-visible {
    outline-offset: 2px;
  }
  .add:global([data-crm-press]) > span {
    background: var(--action-pressed);
    scale: 0.94;
  }
  p {
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.55;
    margin-top: 12px;
  }
  .source {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    font-size: 14px;
    font-weight: 650;
    color: var(--brand-text);
  }
  .source:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .unconfirmed {
    color: var(--color-warning);
  }
  @container ledger (max-width:510px) {
    .payer .add > span {
      padding-inline: 10px;
      font-size: 12px;
    }
    .payer .add :global(svg) {
      display: none;
    }
    .payer {
      gap: 4px 7px;
    }
  }
  @container ledger (max-width:329px) {
    .payer .add :global(svg) {
      display: block;
    }
    .payer .add {
      height: 46px;
    }
    .payer .add > span {
      width: 38px;
      height: 38px;
      min-height: 0;
      padding: 0;
    }
    .action-text {
      display: none;
    }
  }
  @container ledger (max-width:342px) {
    .account {
      padding-block: 11px 13px;
    }
    .price {
      padding-bottom: 7px;
    }
    .totals {
      padding-top: 7px;
    }
    .rail {
      margin-top: 10px;
      height: 6px;
    }
    .payer {
      column-gap: 9px;
      min-height: 56px;
      padding-block: 5px;
    }
    .payer small {
      font-size: 12px;
    }
    .who small {
      max-width: 122px;
    }
    .who b {
      font-size: 14px;
    }
    .payer .complete {
      font-size: 12px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .add:enabled:hover > span {
      background: var(--action-hover);
    }
    .trade:hover {
      color: var(--brand-bright);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .rail > div {
      transition: width 290ms var(--ease-brand);
    }
    .trade :global(svg) {
      transition: transform 190ms var(--ease-brand);
    }
    .add > span {
      transition:
        scale 0.16s var(--ease-brand),
        background 0.18s ease;
    }
  }
</style>
