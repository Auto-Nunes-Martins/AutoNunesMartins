<script lang="ts">
  import { tick } from 'svelte';
  import { slide, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { Wallet, Plus, Check, ChevronDown } from 'lucide-svelte';
  import { receiptBalance, receiptMethods, receiptPayers, type SaleReceiptEntry } from '@anm/types';
  import { enhance } from '$lib/auth/enhance';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatEUR, formatDate } from '$lib/utils/format';
  import type { SaleDetailResponse } from '$lib/server/sales';

  let { sale }: { sale: SaleDetailResponse } = $props();
  const rows = $derived(sale.receipts ?? []);
  const allowance = $derived(sale.tradeIn?.allowanceValue ?? '0');
  const balance = $derived(
    receiptBalance(sale.salePrice, allowance, sale.financeExpected ?? null, rows),
  );
  let mode = $state<'receipt' | 'finance' | 'void' | null>(null);
  let payer = $state<SaleReceiptEntry['payer']>('CUSTOMER');
  let amount = $state(''),
    finance = $state(''),
    previousFinance = $state(''),
    receiptId = $state('');
  let busy = $state(false),
    message = $state(''),
    problem = $state('');
  let section: HTMLDivElement, trigger: HTMLElement;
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

  async function edit(next: NonNullable<typeof mode>, id?: string) {
    if (busy) return;
    trigger = document.activeElement as HTMLElement;
    mode = next;
    problem = message = amount = '';
    payer = balance.customerRemaining === 0 && balance.lenderRemaining ? 'LENDER' : 'CUSTOMER';
    finance = previousFinance = sale.financeExpected ?? '';
    receiptId = id ?? crypto.randomUUID();
    await tick();
    const field = section.querySelector<HTMLElement>('form input:not([type=hidden])');
    field?.focus({ preventScroll: true });
    if (field && next === 'void' && (field.getBoundingClientRect().top < 0 || field.getBoundingClientRect().bottom > innerHeight))
      field.scrollIntoView({ block: 'center', behavior: $reducedMotion ? 'instant' : 'smooth' });
  }
  async function close() {
    mode = null;
    problem = '';
    await tick();
    if (trigger?.isConnected && !trigger.matches(':disabled'))
      trigger.focus({ preventScroll: true });
    else section.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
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

<div bind:this={section}>
  <Panel>
    <PanelHeader icon={Wallet} title="Recebimentos da venda" focusTarget="recebimentos" wrapTitle>
      {#snippet actions()}
        {#if !sale.cancelledAt && balance.remaining > 0}
          <Button size="sm" disabled={busy || !!mode} onclick={() => edit('receipt')}
            ><Plus size={14} /> Registar recebimento</Button
          >
        {/if}
      {/snippet}
    </PanelHeader>
    <div class="ledger">
      <div class="summary">
        <div><small>{sale.receiptsReviewed ? 'Já recebido' : 'Recebimentos registados'}</small><strong>{!sale.receiptsReviewed && !rows.length ? 'Sem registos' : eur(balance.paid)}</strong></div>
        {#if Number(allowance) > 0}<div>
            <small>Retoma</small><strong>{formatEUR(allowance)}</strong>
          </div>{/if}
        {#if !sale.cancelledAt}
          <div class="balance">
            <small>{!sale.receiptsReviewed ? 'Saldo por confirmar' : balance.remaining < 0 ? 'Crédito a rever' : balance.remaining === 0 ? 'Liquidado' : 'Por receber'}</small>
            <strong>{eur(Math.abs(balance.remaining))}</strong>
          </div>
        {/if}
      </div>
      {#if !sale.cancelledAt}
        <div class="meter" aria-hidden="true">
          <i
            class="forecast"
            style:width={Math.min(
              100,
              ((balance.paid + (preview ? cents : 0)) / (balance.net || 1)) * 100,
            ) + '%'}
          ></i>
          <i style:width={Math.min(100, (balance.paid / (balance.net || 1)) * 100) + '%'}></i>
        </div>
        <div class="split">
          {#if balance.lenderRemaining !== null && balance.lenderRemaining > 0}
            <span
              >Cliente <b>{eur(balance.customerRemaining ?? 0)}</b> · Financeira
              <b>{eur(balance.lenderRemaining)}</b></span
            >
          {/if}
          {#if !mode}<button type="button" class="quiet" onclick={() => edit('finance')}>
              {sale.financeExpected == null ? 'Indicar financiamento' : 'Editar financiamento'}
              <ChevronDown size={13} />
            </button>{/if}
        </div>
      {/if}

      {#if mode}
        <div transition:slide={{ duration: motion, easing: cubicOut }} class="editor">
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
        <ul aria-label="Histórico de recebimentos">
          {#each rows as row (row.id)}
            <li class:voided={!!row.voidReason} in:slide={{ duration: motion }}>
              <div>
                <b>{row.kind === 'DEPOSIT' ? 'Sinal' : 'Pagamento'} · {receiptPayers[row.payer]}</b>
                <small
                  >{formatDate(row.receivedOn)} · {receiptMethods[row.method]} · {row.recordedByName}</small
                >
                {#if row.reference}<small>{row.reference}</small>{/if}
                {#if row.voidReason}<small>Anulado · {row.voidReason}</small>{/if}
              </div>
              <div class="entry-total">
                <b>{formatEUR(row.amount)}</b>
                {#if !sale.cancelledAt && !row.voidReason && !mode}<button
                    type="button"
                    class="quiet"
                    onclick={() => edit('void', row.id)}>Anular registo</button
                  >{/if}
              </div>
            </li>
          {/each}
        </ul>
      {:else}<small class="empty">Sem recebimentos registados nesta ficha.</small>{/if}
    </div>
  </Panel>
</div>

<style>
  .ledger {
    padding: clamp(14px, 2vw, 22px);
  }
  .summary,
  .split,
  .actions,
  .saved,
  li,
  .quiet {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .summary {
    gap: clamp(12px, 4vw, 48px);
    align-items: baseline;
    flex-wrap: wrap;
  }
  .balance,
  .entry-total {
    margin-left: auto;
    text-align: right;
  }
  strong,
  b {
    font-variant-numeric: tabular-nums;
  }
  strong {
    display: block;
    font-size: clamp(17px, 2vw, 23px);
    font-weight: 600;
  }
  .balance strong {
    font-size: clamp(21px, 2.4vw, 30px);
  }
  small,
  .quiet,
  .projection {
    font-size: 13px;
    color: var(--color-text-muted);
  }
  small {
    display: block;
  }
  .meter {
    position: relative;
    height: 4px;
    background: var(--color-border);
    border-radius: 4px;
    overflow: hidden;
    margin: 14px 0 10px;
  }
  .meter i {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--color-text);
    transition: width 240ms ease-out;
  }
  .meter i.forecast {
    opacity: 0.4;
  }
  .split {
    justify-content: space-between;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .quiet {
    padding: 4px 0;
    cursor: pointer;
  }
  .quiet:hover,
  .quiet:focus-visible {
    color: var(--color-text);
  }
  .editor,
  ul {
    border-top: 1px solid var(--color-border);
    margin-top: 12px;
  }
  form {
    padding-top: 16px;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 185px), 1fr));
    gap: 12px;
  }
  label {
    display: grid;
    align-content: start;
    gap: 5px;
    font-size: 14px;
    font-weight: 500;
  }
  .editor :global(input:not([type='hidden'])),
  select {
    width: 100%;
    min-width: 0;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-bg-1);
    padding: 8px 10px;
    color: var(--color-text);
  }
  .projection {
    min-height: 1.4em;
    margin-top: 10px;
  }
  .actions,
  .saved,
  .empty {
    margin-top: 12px;
  }
  p[role='alert'] {
    color: var(--color-danger);
    margin-top: 8px;
  }
  ul {
    padding: 0;
    list-style: none;
  }
  li {
    justify-content: space-between;
    align-items: flex-start;
    padding: 12px 0;
    font-size: 14px;
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  li:last-child {
    padding-bottom: 0;
  }
  li small {
    overflow-wrap: anywhere;
  }
  .entry-total {
    flex-shrink: 0;
  }
  .entry-total .quiet {
    margin-left: auto;
    font-size: 12px;
  }
  .voided .entry-total b {
    text-decoration: line-through;
    color: var(--color-text-muted);
  }
  @media (prefers-reduced-motion: reduce) {
    .meter i {
      transition: none;
    }
  }
</style>
