<script lang="ts">
  import { createCollapseAnchor } from '$lib/layout/collapseAnchor';
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import ReceiptBreakdown from './ReceiptBreakdown.svelte';
  import StaffSignature from '$lib/components/common/StaffSignature.svelte';
  import { tick, type Snippet } from 'svelte';
  import { slide, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { Plus, Check, ChevronDown } from 'lucide-svelte';
  import { receiptMethods, receiptPayers, type SaleReceiptEntry } from '@anm/types';
  import type { SaleBalance } from './saleBalance';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import Button from '$lib/components/common/Button.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatEUR, formatDate } from '$lib/utils/format';
  import type { SaleDetailResponse } from '$lib/server/sales';

  let {
    sale,
    balance,
    tradeDetails,
  }: { sale: SaleDetailResponse; balance: SaleBalance; tradeDetails?: Snippet } = $props();
  let showTrade = $state(false);
  let openEntry = $state<string | null>(null);
  const rows = $derived(sale.receipts ?? []);
  let mode = $state<'receipt' | 'finance' | 'void' | null>(null);
  let payer = $state<SaleReceiptEntry['payer']>('CUSTOMER');
  let amount = $state(''),
    finance = $state(''),
    previousFinance = $state(''),
    receiptId = $state('');
  let busy = $state(false),
    message = $state(''),
    problem = $state('');
  let section: HTMLElement;
  let trigger: HTMLElement | null;
  let expanded = $state(false);
  let receiptList = $state<HTMLUListElement>();
  const anchor = createCollapseAnchor();
  const recent = $derived(expanded ? rows : rows.slice(0, 3));
  const cents = $derived(Math.round(Number(amount || 0) * 100));
  const available = $derived(
    Math.min(
      balance.remaining,
      (payer === 'LENDER' ? balance.lenderRemaining : balance.customerRemaining) ??
        balance.remaining,
    ),
  );
  const preview = $derived(mode === 'receipt' && cents > 0 && cents <= available);
  const motion = $derived($reducedMotion ? 0 : 240);
  const eur = (c: number) => formatEUR(c / 100);
  const today = () =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());

  async function edit(event: MouseEvent, next: NonNullable<typeof mode>, id?: string) {
    if (busy) return;
    trigger = event.currentTarget as HTMLButtonElement;
    mode = next;
    problem = message = amount = '';
    payer = balance.customerRemaining === 0 && balance.lenderRemaining ? 'LENDER' : 'CUSTOMER';
    finance = previousFinance = sale.financeExpected ?? '';
    receiptId = id ?? crypto.randomUUID();
    await tick();
    const field = section.querySelector<HTMLElement>('form input:not([type=hidden])');
    focusSaleControl(field, field?.closest('form'));
  }
  async function close() {
    mode = null;
    problem = '';
    await tick();
    if (trigger?.isConnected && !trigger.matches(':disabled')) focusSaleControl(trigger);
    else focusSaleControl(section.querySelector<HTMLElement>('h2'));
  }
  const submit: SubmitFunction = ({ cancel }) => {
    if (busy) {
      cancel();
      return;
    }
    const active = mode;
    busy = true;
    problem = '';
    return async ({ result, update }) => {
      try {
        if (result.type === 'success') {
          await update({ reset: false });
          busy = false;
          await close();
          message =
            active === 'receipt'
              ? 'Recebimento registado.'
              : active === 'void'
                ? 'Registo anulado.'
                : 'Repartição guardada.';
        } else if (result.type === 'redirect') await update();
        else
          problem = String(
            (result.type === 'failure' && (result.data?.accountError || result.data?.error)) ||
              'Não foi possível confirmar o registo. Tente novamente.',
          );
      } finally {
        busy = false;
      }
    };
  };
</script>

<section class="ledger" bind:this={section} aria-labelledby="recebimentos">
  <header>
    <h2 id="recebimentos" tabindex="-1">Recebimentos<span class="sr-only"> da venda</span></h2>
    {#if !sale.cancelledAt && balance.remaining > 0}
      <Button
        class="add-receipt"
        size="sm"
        disabled={busy || !!mode}
        onclick={(event) => edit(event, 'receipt')}
        ><Plus size={14} aria-hidden="true" />
        <span>Registar<span class="receipt-label">{' '}recebimento</span></span></Button
      >
    {/if}
  </header>
  <div class="summary">
    <ReceiptBreakdown
      {sale}
      {balance}
      projection={preview ? cents : 0}
      canShowTrade={!!tradeDetails}
      bind:showTrade
    />
    {#if sale.tradeIn && tradeDetails && showTrade}
      <div transition:slide={{ duration: motion, easing: cubicOut }} inert={!showTrade}>
        {@render tradeDetails()}
      </div>
    {/if}
    {#if !sale.cancelledAt}
      <div class="allocation">
        <button
          type="button"
          class="quiet financing"
          disabled={busy || (mode !== null && mode !== 'finance')}
          aria-expanded={mode === 'finance'}
          onclick={(event) => (mode === 'finance' ? close() : edit(event, 'finance'))}
        >
          {sale.financeExpected == null ? 'Indicar financiamento' : 'Editar financiamento'}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
    {/if}
  </div>

  {#if mode}
    <div transition:slide={{ duration: motion, easing: cubicOut }} class="editor" inert={!mode}>
      <form
        method="POST"
        action={mode === 'receipt'
          ? '?/receipt'
          : mode === 'finance'
            ? '?/finance'
            : '?/voidReceipt'}
        use:enhance={submit}
      >
        {#if mode === 'receipt'}
          <input type="hidden" name="id" value={receiptId} />
          <div class="fields">
            <label
              >Montante<NumericInput
                name="amount"
                unit="€"
                required
                min={0.01}
                max={Math.max(0, available) / 100}
                bind:value={amount}
              /></label
            >
            <label
              >Data do recebimento<DateInput
                name="receivedOn"
                required
                value={today()}
                max={today()}
              /></label
            >
            <label
              >Quem pagou<select name="payer" bind:value={payer}
                >{#each Object.entries(receiptPayers) as [key, title]}<option value={key}
                    >{title}</option
                  >{/each}</select
              ></label
            >
            <label
              >Meio de pagamento<select name="method"
                >{#each Object.entries(receiptMethods) as [key, title]}<option value={key}
                    >{title}</option
                  >{/each}</select
              ></label
            >
            <label
              >Tipo<select name="kind"
                ><option value="PAYMENT">Pagamento</option><option value="DEPOSIT">Sinal</option
                ></select
              ></label
            >
            <label
              >Referência (opcional)<input
                name="reference"
                maxlength="120"
                placeholder="Referência da operação"
              /></label
            >
          </div>
          {#if available > 0 && sale.receiptsReviewed}
            <button
              type="button"
              class="quiet fill"
              disabled={busy}
              onclick={() => (amount = (available / 100).toFixed(2))}
            >
              Usar saldo {balance.lenderRemaining == null
                ? 'total'
                : payer === 'LENDER'
                  ? 'da financeira'
                  : 'do cliente'} · {eur(available)}
            </button>
          {/if}
          <p class="projection" aria-live="polite">
            {#if preview}Depois deste registo ficam por receber <b
                >{eur(balance.remaining - cents)}</b
              >.{:else if cents > available}O montante excede o saldo deste pagador.{/if}
          </p>
        {:else if mode === 'finance'}
          <input type="hidden" name="previous" value={previousFinance} />
          <label
            >Montante total a cargo da financeira<NumericInput
              name="amount"
              unit="€"
              min={0}
              bind:value={finance}
            /></label
          >
          <small
            >O restante fica a cargo do cliente. Deixe em branco para retirar a repartição.</small
          >
        {:else}
          <input type="hidden" name="id" value={receiptId} />
          <label>Motivo da anulação<input name="reason" required maxlength="200" /></label>
          <small>O registo fica no histórico e o montante volta ao saldo.</small>
        {/if}
        {#if problem}<p role="alert">{problem}</p>{/if}
        <div class="actions">
          <Button size="sm" type="submit" loading={busy}
            >{mode === 'receipt'
              ? 'Guardar recebimento'
              : mode === 'finance'
                ? 'Guardar repartição'
                : 'Confirmar anulação'}</Button
          >
          <Button size="sm" variant="ghost" disabled={busy} onclick={close}>Cancelar</Button>
        </div>
      </form>
    </div>
  {/if}
  {#if message}<p class="saved" role="status" in:fade={{ duration: motion }}>
      <Check size={14} />
      {message}
    </p>{/if}
  {#if rows.length}
    <h3>Movimentos <span>{rows.length}</span></h3>
    <ul bind:this={receiptList} aria-label="Histórico de recebimentos">
      {#each recent as row (row.id)}
        {@const active = openEntry === row.id}
        <li
          class:voided={!!row.voidReason}
          transition:slide={{ duration: motion, easing: cubicOut }}
        >
          <button
            type="button"
            class="entry"
            disabled={mode === 'void'}
            aria-expanded={active}
            onclick={() => (openEntry = active ? null : row.id)}
          >
            <span class="entry-title">
              <b>{row.kind === 'DEPOSIT' ? 'Sinal' : 'Pagamento'} · {receiptPayers[row.payer]}</b>
              <span class:void={!!row.voidReason}
                >{row.voidReason ? 'Anulado' : receiptMethods[row.method]}</span
              >
            </span>
            <time datetime={row.receivedOn}>{formatDate(row.receivedOn)}</time>
            <b class="entry-total">{formatEUR(row.amount)}</b>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {#if active}
            <div
              class="recorded"
              transition:slide={{ duration: motion, easing: cubicOut }}
              inert={!active}
            >
              <div>
                <StaffSignature
                  person={{ name: row.recordedByName, imageUrl: row.recordedByImageUrl }}
                  size={22}
                />
                {#if !row.voidReason}<small class="method">{receiptMethods[row.method]}</small>{/if}
                {#if row.reference}<small>{row.reference}</small>{/if}
                {#if row.voidReason}<small
                    >{receiptMethods[row.method]} · Motivo da anulação · {row.voidReason}</small
                  >{/if}
              </div>
              {#if !sale.cancelledAt && !row.voidReason}
                <button
                  disabled={busy || !!mode}
                  type="button"
                  class="quiet void-control"
                  onclick={(event) => edit(event, 'void', row.id)}>Anular registo</button
                >
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if rows.length > 3}
      <button
        type="button"
        class="quiet more"
        disabled={busy || !!mode}
        aria-expanded={expanded}
        onclick={(event) => {
          if (receiptList) anchor(event.currentTarget, receiptList, expanded);
          expanded = !expanded;
        }}
      >
        {expanded ? 'Mostrar menos' : 'Ver os ' + rows.length + ' recebimentos'}
        <ChevronDown size={15} aria-hidden="true" />
      </button>
    {/if}
  {:else if sale.receiptsReviewed}<small class="empty">Ainda não foram registados pagamentos.</small
    >{/if}
</section>

<style>
  .ledger {
    min-width: 0;
    container: ledger / inline-size;
    font-variant-numeric: tabular-nums;
    --quiet: var(--color-text-muted);
  }
  header,
  .allocation,
  .quiet,
  .entry-title,
  .recorded,
  .actions,
  .saved {
    display: flex;
    align-items: center;
    gap: 8px 14px;
    min-width: 0;
    flex-wrap: wrap;
  }
  header,
  .allocation,
  .recorded {
    justify-content: space-between;
  }
  h2 {
    font: 700 22px/1.2 var(--font-display);
  }
  header {
    margin-bottom: 20px;
  }
  header :global(.add-receipt) {
    min-height: 38px;
    gap: 5px;
    font-size: 13px;
    padding-inline: 12px;
  }
  .allocation {
    gap: 10px 20px;
    margin-top: 3px;
  }
  .quiet,
  small,
  .projection,
  .entry-title span,
  .recorded {
    color: var(--quiet);
    font: 500 13px/1.48 var(--font-sans);
  }
  .entry-total {
    white-space: nowrap;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 650 18px/1.3 var(--font-display);
    margin-top: 16px;
  }
  h3 span {
    color: var(--quiet);
    font: 500 14px/1.4 var(--font-sans);
  }
  .quiet.fill {
    margin-top: 10px;
    color: var(--color-text);
  }
  .quiet {
    gap: 5px;
    line-height: 1.35;
    min-height: 36px;
    font-weight: 550;
    box-shadow: none;
    background: none;
    cursor: pointer;
    padding: 0;
  }
  .quiet[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .quiet:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .quiet:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .quiet.financing {
    margin-left: auto;
  }

  .quiet.more {
    margin: 10px auto 0;
  }
  @media (hover: hover) and (pointer: fine) {
    button.quiet:enabled:hover {
      color: var(--color-text);
      background: transparent;
      box-shadow: none;
    }
    button.void-control:enabled:hover {
      color: var(--color-danger);
    }
  }
  .actions,
  .saved {
    margin-top: 12px;
    gap: 6px 12px;
  }
  .saved {
    color: var(--color-success);
    font-size: 13px;
  }
  .editor,
  ul,
  .empty {
    border-top: 1px solid var(--color-border);
    margin-top: 10px;
  }
  form {
    padding: 16px 0 4px;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
    gap: 12px;
  }
  label {
    display: grid;
    align-content: start;
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
    min-width: 0;
    font: 525 14px/1.4 var(--font-sans);
  }
  .editor :global(input:not([type='hidden'])),
  select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-0);
    padding: 8px 10px;
    color: var(--color-text);
  }
  .projection {
    min-height: 1.45em;
    margin-top: 10px;
  }
  .projection b {
    white-space: nowrap;
  }
  p[role='alert'] {
    color: var(--color-danger);
    margin-top: 8px;
  }
  small {
    display: block;
    overflow-wrap: anywhere;
  }
  .empty {
    padding-top: 14px;
  }
  ul {
    padding: 0;
    list-style: none;
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  .entry {
    display: grid;
    align-items: center;
    width: 100%;
    min-height: 62px;
    padding-block: 12px;
    grid-template-columns: minmax(0, 1fr) max-content minmax(22%, max-content) 16px;
    gap: 6px 12px;
    text-align: left;
  }

  .entry-title {
    gap: 2px;
    flex-direction: column;
    align-items: start;
  }
  .entry-title b {
    font-size: 15px;
    font-weight: 625;
  }
  .entry time,
  .entry :global(svg) {
    color: var(--quiet);
    font-size: 13px;
  }
  .entry-total {
    font: 625 16px/1.42 var(--font-sans);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .entry[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
    color: var(--color-text);
  }
  .voided .entry-total {
    text-decoration: line-through;
    color: var(--quiet);
  }
  .recorded {
    gap: 5px 12px;
    margin: 0 0 10px;
    padding: 14px 16px;
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
  }
  .recorded > div {
    min-width: 0;
  }
  .recorded small {
    margin-top: 5px;
  }
  .method {
    display: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .entry:hover :global(svg),
    .entry:hover time,
    .entry:hover .entry-title span {
      color: var(--color-text);
    }
    .entry:hover .entry-title b {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .quiet.financing:enabled:hover,
    .void-control:enabled:hover,
    .fill:enabled:hover,
    .more:enabled:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @media (pointer: coarse) {
    .editor :global(input:not([type='hidden'])),
    select {
      font-size: 16px;
    }
    .ledger .quiet,
    header :global(.add-receipt),
    .actions :global(.crm-action) {
      min-height: 44px;
    }
  }
  @container ledger (max-width:520px) {
    header {
      gap: 6px;
      margin-bottom: 12px;
    }
    header :global(.add-receipt) {
      padding-inline: 9px;
    }

    .fields {
      grid-template-columns: minmax(0, 1fr);
    }
    .entry-title b,
    .entry-total {
      font-size: 14px;
    }
    .entry {
      grid-template-columns: minmax(0, 1fr) auto 16px;
      gap: 3px 8px;
    }
    .entry time {
      grid-row: 2;
      grid-column: 1;
    }
    .entry-total {
      grid-area: 1/2/3/3;
    }
    .entry :global(svg) {
      grid-area: 1/3/3/4;
    }
    .entry-title span:not(.void) {
      display: none;
    }
    .recorded .method {
      display: block;
    }
    .recorded {
      gap: 4px 8px;
    }

    .allocation {
      gap: 2px;
    }
  }
  @container ledger (max-width:340px) {
    header .receipt-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .editor .actions :global(.crm-action) {
      padding: 8px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .quiet,
    .entry-title span,
    .entry time {
      transition: color 135ms ease;
    }
    .quiet :global(svg),
    .entry :global(svg) {
      transition:
        transform 175ms var(--ease-brand),
        color 140ms;
    }
  }
</style>
