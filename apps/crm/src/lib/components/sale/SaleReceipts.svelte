<script lang="ts">
  import { createCollapseAnchor } from '$lib/layout/collapseAnchor';
  import { focusSaleControl, settleSaleEditor } from '$lib/components/sale/focusSaleControl';
  import ReceiptBreakdown from './ReceiptBreakdown.svelte';
  import StaffSignature from '$lib/components/common/StaffSignature.svelte';
  import { crmPath } from '$lib/paths';
  import { invalidateAll } from '$app/navigation';
  import { checkSaleChange } from './checkSaleChange';
  import { confirmsChange, saleState, type SaleChange } from './saleConfirmation';
  import SaleSummaryAmount from './SaleSummaryAmount.svelte';
  import { pendingReceipt } from './pendingReceipt';
  import { tick, onMount, type Snippet } from 'svelte';
  import { slide, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { Check, ChevronDown, CircleAlert } from 'lucide-svelte';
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
    actor,
    balance,
    tradeDetails,
    onpreview,
    documentsHref,
  }: {
    actor: string;
    documentsHref?: string;
    onpreview?: (value: number | null | 'check') => void;
    sale: SaleDetailResponse;
    balance: SaleBalance;
    tradeDetails?: Snippet;
  } = $props();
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

  let checking = $state<SaleChange | null>(null);
  // A record/account switch remounts this editor. Reconcile only the actual
  // operation id returned by the server, never a guess based on a matching sum.
  const register = $derived(pendingReceipt(actor, sale.id));
  let pendingId = $state('');
  let reusable = $state(false);
  let contested = $state(false);
  let conflictNotice = $state(false);
  let persistent = $state(true);
  const paused = $derived(!!pendingId && !reusable && !mode);
  function release(id: string) {
    register.release(id);
    if (pendingId === id) pendingId = '';
    reusable = false;
  }
  onMount(() => {
    const id = register.read();
    if (!id) return;
    const row = rows.find((item) => item.id === id);
    if (row) {
      message = row.voidReason
        ? 'O último recebimento foi anulado. Consulte os movimentos.'
        : 'Confirmação recuperada · ' +
          receiptPayers[row.payer] +
          ' · ' +
          formatEUR(row.amount) +
          ' já registados.';
      release(id);
    } else {
      pendingId = id;
      persistent = register.isPersistent(id);
    }
  });
  const selected = $derived(rows.find((r) => r.id === receiptId));
  const tooMuch = $derived(cents > Math.max(available, 0));
  const tentative = $derived(sale.receiptsReviewed && preview ? balance.remaining - cents : null);
  const financePreview = $derived(
    finance === '' ? null : Math.round(Number(finance) * 100) - balance.lenderPaid,
  );
  const invalidFinance = $derived(
    financePreview != null && (financePreview < 0 || financePreview > balance.remaining),
  );
  const receiptDetail = $derived(
    mode === 'receipt'
      ? payer === 'LENDER'
        ? 'Recebimento da financeira'
        : 'Recebimento do cliente'
      : mode === 'finance'
        ? 'Repartição do pagamento'
        : 'Anular recebimento',
  );
  $effect(() => {
    onpreview?.(checking || paused ? 'check' : tentative);
    return () => onpreview?.(null);
  });
  async function edit(
    event: MouseEvent,
    next: NonNullable<typeof mode>,
    id?: string,
    source?: SaleReceiptEntry['payer'],
  ) {
    if (busy || mode || paused) return;
    trigger = event.currentTarget as HTMLButtonElement;
    mode = next;
    contested = false;
    problem = message = amount = '';
    checking = null;
    payer = source ?? 'CUSTOMER';
    finance = previousFinance = sale.financeExpected ?? '';
    receiptId =
      id ?? (next === 'receipt' && reusable && pendingId ? pendingId : crypto.randomUUID());
    await tick();
    const field = section.querySelector<HTMLElement>(
      '.editor form input:not([type=hidden]),.editor textarea',
    );
    focusSaleControl(field, field?.closest('form'));
  }
  async function close() {
    mode = null;
    problem = '';
    checking = null;
    await tick();
    if (paused) focusSaleControl(section.querySelector<HTMLElement>('.recovery button'));
    else if (trigger?.isConnected && !trigger.matches(':disabled')) focusSaleControl(trigger);
    else focusSaleControl(section.querySelector<HTMLElement>('h2'));
  }
  function feedback() {
    void tick().then(() => {
      const target = section?.querySelector<HTMLElement>(
        '.editor [role=alert], .recovery [role=alert]',
      );
      if (target && !target.closest('[inert],[hidden]'))
        focusSaleControl(target, target.parentElement);
    });
  }
  async function saved(action: SaleChange, recovered = false) {
    if (!section?.isConnected) return;
    const row = action.type === 'receipt' ? rows.find((item) => item.id === action.id) : undefined;
    if (action.type === 'receipt') release(action.id);
    const other =
      row &&
      mode === 'receipt' &&
      (contested || row.payer !== payer || Math.round(Number(row.amount) * 100) !== cents);
    conflictNotice = !!other;
    message =
      action.type === 'receipt' && row
        ? receiptPayers[row.payer] +
          ' · ' +
          formatEUR(row.amount) +
          (other
            ? ' já registados na tentativa anterior. Os novos dados não foram gravados. Reveja os movimentos.'
            : recovered
              ? ' já registados.'
              : ' registados.')
        : action.type === 'void'
          ? 'Registo anulado.'
          : 'Repartição guardada.';
    busy = false;
    await close();
    await tick();
    if (!section?.isConnected || section.closest('[hidden],[inert]')) return;
    focusSaleControl(section.querySelector<HTMLElement>('#recebimentos'));
  }
  function pendingVerification(change: SaleChange) {
    checking = change;
    problem =
      'Ainda não foi possível confirmar a gravação. Verifique o estado antes de fazer outro registo.';
    feedback();
  }
  async function verify(change: SaleChange) {
    const id = sale.id;
    busy = true;
    try {
      const answer = await checkSaleChange(id, change);
      if (!section?.isConnected || sale.id !== id) return;
      if (answer === 'unknown') {
        pendingVerification(change);
        return;
      }
      if (answer === 'different') {
        checking = null;
        if (change.type === 'receipt') {
          reusable = true;
          contested = false;
          if (mode === 'receipt') receiptId = change.id;
          if (!mode) {
            problem = '';
            await tick();
            focusSaleControl(section.querySelector<HTMLElement>('.recovery'));
            return;
          }
        }
        problem =
          change.type === 'receipt'
            ? 'Este recebimento ainda não aparece. Confirme quem pagou e o valor antes de voltar a registar.'
            : 'A alteração ainda não consta da venda. Reveja o registo antes de guardar.';
        feedback();
        return;
      }
      await invalidateAll();
      await tick();
      if (!section?.isConnected || sale.id !== id) return;
      if (confirmsChange(saleState(sale), id, change)) await saved(change, true);
      else if (
        answer === 'voided' &&
        change.type === 'receipt' &&
        rows.some((item) => item.id === change.id && !!item.voidReason)
      ) {
        release(change.id);
        busy = false;
        await close();
        message = 'Este recebimento já foi anulado. Consulte os movimentos.';
      } else pendingVerification(change);
    } catch {
      pendingVerification(change);
    } finally {
      busy = false;
    }
  }
  const submit: SubmitFunction = ({ cancel, formElement }) => {
    if (
      busy ||
      checking ||
      !mode ||
      !formElement.isConnected ||
      formElement.closest('[hidden],[inert]')
    ) {
      cancel();
      return;
    }
    const change: SaleChange =
      mode === 'finance' ? { type: mode, amount: finance } : { type: mode, id: receiptId };
    const saleId = sale.id;
    const retry = change.type === 'receipt' && reusable;
    if (change.type === 'receipt') {
      reusable = false;
      const claim = register.claim(change.id);
      pendingId = claim.id;
      persistent = claim.persistent;
      if (change.id !== claim.id) {
        cancel();
        checking = { type: 'receipt', id: claim.id };
        problem = 'Outro recebimento ficou por confirmar. Verifique a gravação antes de continuar.';
        feedback();
        return;
      }
    }
    busy = true;
    problem = '';
    return async ({ result, update }) => {
      if (!formElement.isConnected || sale.id !== saleId) return;
      try {
        if (result.type === 'success') {
          await update({ reset: false });
          await tick();
          if (!formElement.isConnected || sale.id !== saleId) return;
          if (confirmsChange(saleState(sale), saleId, change)) await saved(change);
          else pendingVerification(change);
        } else if (result.type === 'redirect') await update();
        else if (result.type === 'failure' && result.status < 500) {
          if (change.type === 'receipt') {
            // A retry can meet a delayed earlier write. Read the actual ledger
            // before reusing a contested id or letting the user try a new one.
            if (result.status === 409) {
              contested = true;
              await verify(change);
              if (!reusable || !mode) return;
            } else if (!retry) release(change.id);
            else reusable = true;
          }
          problem = String(
            result.data?.accountError || result.data?.error || 'Reveja os campos antes de guardar.',
          );
          feedback();
        } else await verify(change);
      } catch {
        pendingVerification(change);
      } finally {
        busy = false;
      }
    };
  };
</script>

<section class="ledger" bind:this={section} aria-labelledby="recebimentos">
  <header>
    <h2 id="recebimentos" tabindex="-1">Recebimentos<span class="sr-only"> da venda</span></h2>
  </header>
  {#if message}<p
      class="saved"
      class:conflict={conflictNotice}
      role="status"
      in:fade={{ duration: motion }}
    >
      {#if conflictNotice}<CircleAlert size={18} aria-hidden="true" />{:else}<Check
          size={16}
          aria-hidden="true"
        />{/if}{message}
    </p>{/if}
  {#if !mode && pendingId}
    <div class="recovery" tabindex="-1">
      {#if paused}
        <strong>Recebimento por confirmar</strong>
        <p role="alert" tabindex="-1">
          {problem || 'Verifique se o movimento ficou registado antes de receber de novo.'}
        </p>
        <Button loading={busy} onclick={() => verify({ type: 'receipt', id: pendingId })}
          >Verificar gravação</Button
        >
      {:else}
        <p role="status">
          Este recebimento ainda não aparece. Confirme quem pagou e o valor antes de voltar a
          registar.
        </p>
      {/if}
      {#if !persistent}<small
          >Armazenamento indisponível. Se recarregar ou sair, consulte os movimentos antes de
          repetir.</small
        >{/if}
    </div>
  {/if}
  <div class="summary">
    <ReceiptBreakdown
      {sale}
      {balance}
      {documentsHref}
      projection={tentative != null ? cents : 0}
      disabled={busy || !!mode || paused}
      onadd={(e, source) => edit(e, 'receipt', undefined, source)}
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
          disabled={busy || paused || (mode !== null && mode !== 'finance')}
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
    <div
      transition:slide={{ duration: motion, easing: cubicOut }}
      onintroend={(event) => settleSaleEditor(event.currentTarget)}
      class="editor"
      inert={!mode}
    >
      <form
        class="crm-composed"
        method="POST"
        action={crmPath('/vendas/' + encodeURIComponent(sale.id)) +
          '?/' +
          (mode === 'receipt' ? 'receipt' : mode === 'finance' ? 'finance' : 'voidReceipt')}
        aria-busy={busy}
        use:enhance={submit}
      >
        <h3>{receiptDetail}</h3>
        <fieldset disabled={busy || !!checking}>
          {#if mode === 'receipt'}
            <input type="hidden" name="id" value={receiptId} />
            <div class="key-fields">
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
                >Quem pagou<select name="payer" bind:value={payer}>
                  {#each Object.entries(receiptPayers) as [key, title]}<option value={key}
                      >{title}</option
                    >{/each}
                </select></label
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
            <div class="projection" class:issue={tooMuch} aria-live="polite">
              {#if checking}A confirmar o recebimento…{:else if tooMuch}O montante excede o saldo
                disponível para este pagador.
              {:else if !sale.receiptsReviewed}A gravação acrescenta um movimento. O saldo continua
                por confirmar.
              {:else}
                <span>{tentative != null ? 'Após este registo' : 'Saldo atual'}</span>
                <strong><SaleSummaryAmount value={eur(tentative ?? balance.remaining)} /></strong>
              {/if}
            </div>
            <div class="fields">
              <label
                >Recebido em<DateInput
                  name="receivedOn"
                  required
                  value={today()}
                  max={today()}
                /></label
              >
              <label
                >Meio de pagamento<select name="method">
                  {#each Object.entries(receiptMethods) as [key, title]}<option value={key}
                      >{title}</option
                    >{/each}
                </select></label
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
                  placeholder="N.º da operação"
                /></label
              >
            </div>
          {:else if mode === 'finance'}
            <input type="hidden" name="previous" value={previousFinance} />
            <label
              >Total a cargo da financeira<NumericInput
                name="amount"
                unit="€"
                min={0}
                bind:value={finance}
              /></label
            >
            <small>Este valor é uma previsão. Deixe em branco para retirar a repartição.</small>
            {#if financePreview != null}
              <div class="projection" class:issue={invalidFinance} aria-live="polite">
                {#if invalidFinance}A repartição tem de respeitar o preço, a retoma e os pagamentos
                  já recebidos.
                {:else if !sale.receiptsReviewed}O saldo continua por confirmar.
                {:else}
                  <span>Ficaria por receber do cliente</span><strong
                    >{eur(balance.remaining - financePreview)}</strong
                  >
                  <span>Da financeira</span><strong>{eur(financePreview)}</strong>
                {/if}
              </div>
            {/if}
          {:else}
            <input type="hidden" name="id" value={receiptId} />
            {#if selected}
              <div class="projection">
                <span>{receiptPayers[selected.payer]} · {formatDate(selected.receivedOn)}</span
                ><strong>{formatEUR(selected.amount)}</strong>
              </div>
            {/if}
            <label
              >Motivo da anulação<textarea rows="2" name="reason" required maxlength="200"
              ></textarea></label
            >
            <small>O movimento fica no histórico e deixa de contar como dinheiro recebido.</small>
          {/if}
        </fieldset>
        <div class="response">
          {#if problem}<p role="alert" tabindex="-1">
              {problem}{#if checking?.type === 'receipt' && !persistent}
                Se recarregar ou sair, consulte os movimentos antes de repetir.{/if}
            </p>{/if}
          <div class="actions">
            {#if checking}
              <Button loading={busy} onclick={() => checking && verify(checking)}
                >Verificar gravação</Button
              >
            {:else}
              <Button
                type="submit"
                loading={busy}
                disabled={mode === 'receipt' ? tooMuch : mode === 'finance' && invalidFinance}
              >
                {mode === 'receipt'
                  ? 'Guardar recebimento'
                  : mode === 'finance'
                    ? 'Guardar repartição'
                    : 'Confirmar anulação'}
              </Button>
            {/if}
            <Button variant="ghost" disabled={busy} onclick={close}
              >{checking ? 'Fechar' : 'Cancelar'}</Button
            >
          </div>
        </div>
      </form>
    </div>
  {/if}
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
                  disabled={busy || !!mode || paused}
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
  .recovery {
    display: grid;
    justify-items: start;
    gap: 8px;
    font-size: 14px;
    line-height: 1.45;
    margin: 0 0 14px;
    padding: 12px 14px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--color-text) 7%, transparent);
  }
  .recovery p {
    margin: 0;
    color: var(--color-text);
  }
  .ledger {
    min-width: 0;
    container: ledger / inline-size;
    font-variant-numeric: tabular-nums;
    --quiet: var(--color-text-muted);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  h2 {
    font: 700 20px/1.2 var(--font-display);
  }
  h2:focus:not(:focus-visible),
  h2:target {
    outline: none;
  }
  .entry-title,
  .recorded,
  .quiet,
  .actions,
  .saved,
  .allocation {
    display: flex;
    align-items: center;
    gap: 7px 12px;
    min-width: 0;
    flex-wrap: wrap;
  }
  .allocation {
    justify-content: flex-end;
    margin-top: 3px;
  }
  .financing {
    font-weight: 620;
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
    font: 670 18px/1.3 var(--font-display);
    margin-top: 13px;
  }
  h3 span {
    color: var(--quiet);
    font: 500 14px/1.4 var(--font-sans);
  }
  .quiet {
    gap: 5px;
    line-height: 1.35;
    min-height: 44px;
    font-weight: 600;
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
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .quiet.more {
    margin: 10px auto 0;
  }
  .quiet.fill {
    color: var(--brand-text);
    text-align: left;
  }
  .actions,
  .saved {
    margin-top: 12px;
    gap: 6px 12px;
  }
  .saved {
    margin: 0 0 12px;
    line-height: 1.45;
    flex-wrap: nowrap;
    color: var(--color-success);
    font-size: 14px;
    font-weight: 600;
  }
  .saved.conflict {
    color: var(--color-text);
    background: color-mix(in srgb, var(--color-warning) 12%, transparent);
    padding: 11px 12px;
    border-radius: 14px;
    align-items: flex-start;
  }
  .saved.conflict :global(svg) {
    color: var(--color-warning);
    margin-top: 2px;
  }
  .saved :global(svg) {
    flex: none;
  }
  .editor,
  ul,
  .empty {
    margin-top: 10px;
  }
  .empty,
  ul {
    border-top: 1px solid var(--color-border);
  }
  form {
    padding: 18px clamp(13px, 3.8cqi, 22px);
    background: var(--color-bg-1);
    border-radius: 20px;
    --crm-field-radius: 12px;
  }
  form h3 {
    margin: 0 0 16px;
  }
  .fields,
  .key-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 13px;
  }
  .key-fields {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }
  label {
    display: grid;
    align-content: start;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    min-width: 0;
    font: 600 14px/1.4 var(--font-sans);
  }
  fieldset {
    margin: 0;
    padding: 0;
    min-width: 0;
  }
  .editor :global(input:not([type='hidden'])),
  select,
  textarea {
    width: 100%;
    min-width: 0;
    min-height: 46px;
    color: var(--color-text);
    background: var(--color-bg-0);
    border: 1px solid transparent;
    border-radius: 12px;
    padding: 8px 11px;
    font: 540 16px/1.2 var(--font-sans);
  }
  .editor select {
    padding-right: 30px;
  }
  .editor textarea {
    field-sizing: content;
    min-height: 74px;
    max-height: 180px;
    resize: vertical;
    line-height: 1.55;
  }
  .editor :global(.crm-number-control input) {
    font: 580 17px/1.2 var(--font-numeric);
    padding-right: 30px;
  }
  .editor :global(input:focus-visible),
  .editor select:focus-visible,
  .editor textarea:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .projection {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 6px;
    font-weight: 580;
    margin: 6px 0 16px;
    padding: 11px 12px;
    background: var(--color-bg-0);
    border-radius: 12px;
  }
  .projection.issue,
  .editor p[role='alert'] {
    color: var(--color-danger);
    font-size: 14px;
  }
  .projection strong {
    font: 610 17px/1.25 var(--font-numeric);
    white-space: nowrap;
    color: var(--color-text);
  }
  .editor p[role='alert'] {
    margin-top: 12px;
    border-radius: 10px;
    padding: 12px;
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 8%, transparent);
  }
  p[role='alert']:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }
  .response {
    padding-bottom: 2px;
  }
  small {
    display: block;
    overflow-wrap: anywhere;
  }
  form small {
    margin-block: 10px;
  }
  .empty {
    padding-top: 14px;
  }
  .actions {
    gap: 6px;
  }
  .actions :global(.crm-action) {
    min-height: 44px;
    height: auto;
    padding: 10px 14px;
    font-size: 14px;
  }
  .actions :global(.crm-action:first-child) {
    flex: 1;
  }
  .actions :global(.crm-action:last-child) {
    padding-inline: 10px;
  }
  .recorded {
    justify-content: space-between;
  }
  .quiet.void-control {
    color: var(--color-danger);
  }
  .entry {
    cursor: pointer;
  }
  .entry:global([data-crm-press]) .entry-title b,
  .quiet:global([data-crm-press]) {
    color: var(--brand-text);
  }
  @container ledger (max-width:418px) {
    .fields {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container ledger (max-width:342px) {
    header {
      margin-bottom: 8px;
    }
    header h2 {
      font-size: 17px;
    }
    form h3 {
      font-size: 17px;
    }
    .key-fields {
      grid-template-columns: minmax(0, 1fr);
    }
    .actions :global(.crm-action) {
      font-size: 13px;
      padding: 10px 8px;
    }
    .projection {
      padding: 10px;
    }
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
  @container ledger (max-width:520px) {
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
