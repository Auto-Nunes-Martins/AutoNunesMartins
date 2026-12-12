<script module lang="ts">
  import type { SaleReceiptInput } from '@anm/types';
  export type DraftPayment = Pick<
    SaleReceiptInput,
    'id' | 'amount' | 'payer' | 'kind' | 'reference'
  > & {
    receivedOn: string | null;
    method: SaleReceiptInput['method'] | '';
  };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import { Plus, X, Check, Landmark, Trash2, Pencil, CircleCheck } from 'lucide-svelte';
  import { receiptMethods, receiptPayers, type receiptBalance } from '@anm/types';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { formatEUR, formatDate } from '$lib/utils/format';

  let {
    payments = $bindable(),
    finance = $bindable(),
    saleDate,
    deposit,
    editing = $bindable(),
    balance,
    balanceKnown,
    balanceLabel,
    balanceText,
    hasTradeIn,
    canAddReceipt,
    balanceError,
  }: {
    payments: DraftPayment[];
    finance: string;
    saleDate: string | null;
    deposit: string;
    editing: string | null;
    balance: ReturnType<typeof receiptBalance>;
    balanceKnown: boolean;
    balanceLabel: string;
    balanceText: string;
    hasTradeIn: boolean;
    canAddReceipt: boolean;
    balanceError: string | null;
  } = $props();
  let financing = $state(false);
  let original = $state<DraftPayment | null>(null);
  let section: HTMLElement;
  let editor = $state<HTMLFieldSetElement>(null!);
  let add = $state<HTMLButtonElement>(null!);
  let financeButton = $state<HTMLButtonElement>();
  const settled = $derived(balanceKnown && !balanceError && balance.remaining === 0);
  const progress = $derived(!balanceKnown ? 0 : balance.net > 0
    ? Math.min(100, 100 * balance.paid / balance.net) : settled ? 100 : 0);
  const eur = (cents: number) => formatEUR(cents / 100);
  // The live balance already includes the draft. Restore just its amount for the shortcut.
  function available(row: DraftPayment) {
    if (!balanceKnown) return 0;
    const share = row.payer === 'LENDER' ? balance.lenderRemaining : balance.customerRemaining;
    return Math.min(share ?? balance.remaining, balance.remaining) + Math.round(Number(row.amount) * 100);
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  const latest = $derived(saleDate && saleDate < today ? saleDate : today);
  const transition = $derived({
    duration: prefersReducedMotion.current ? 0 : 240,
    easing: cubicOut,
  });

  function reveal(target: HTMLElement) {
    target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
  }
  export async function openPayment(existing?: DraftPayment) {
    if (!existing && !editing && !canAddReceipt) {
      section.focus({preventScroll: true});
      reveal(section);
      return;
    }
    if (existing) {
      original = { ...existing };
      editing = existing.id;
    } else if (!editing) {
      editing = crypto.randomUUID();
      payments = [...payments, {
        id: editing,
        amount: '',
        receivedOn: latest,
        payer: balance.customerRemaining === 0 && (balance.lenderRemaining ?? 0) > 0 ? 'LENDER' : 'CUSTOMER',
        kind: 'PAYMENT',
        method: '',
        reference: '',
      }];
    }
    await tick();
    editor.querySelector<HTMLInputElement>('[name$=".amount"]')?.focus({ preventScroll: true });
    reveal(editor);
  }
  async function finish(row: DraftPayment, cancel = false) {
    const wasEditing = Boolean(original);
    if (cancel) {
      const saved = original;
      payments = saved ? payments.map(item => item.id === row.id ? saved : item)
        : payments.filter(item => item.id !== row.id);
    }
    original = null;
    editing = null;
    await tick();
    const edit = section.querySelector<HTMLButtonElement>(`[data-edit="${row.id}"]`);
    const target = wasEditing && edit ? edit : add ?? edit ?? section;
    target.focus({ preventScroll: true });
    if (target.getBoundingClientRect().top < 0 || target.getBoundingClientRect().bottom > innerHeight)
      target.scrollIntoView({block:'center', behavior: prefersReducedMotion.current ? 'instant' : 'smooth'});
  }
  function accept(row: DraftPayment) {
    const invalid = editor.querySelector<HTMLInputElement>('input:invalid, select:invalid');
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    if (!balanceError) void finish(row);
  }
  async function toggleFinance() {
    financing = !financing;
    if (!financing) finance = '';
    await tick();
    if (financing) {
      const input = section.querySelector<HTMLInputElement>('[name="financeExpected"]');
      input?.focus({ preventScroll: true });
      financeButton?.scrollIntoView({block: 'center', behavior: prefersReducedMotion.current ? 'instant' : 'smooth'});
    } else (financeButton ?? section).focus({ preventScroll: true });
  }
  function escape(event: KeyboardEvent) {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      !editing ||
      !editor?.contains(document.activeElement)
    )
      return;
    const row = payments.find((row) => row.id === editing);
    if (row) {
      event.preventDefault();
      void finish(row, true);
    }
  }
</script>

<svelte:window onkeydown={escape} />
<section class="opening" aria-label="Recebimentos" tabindex="-1" bind:this={section}>
  <input type="hidden" name="reviewReceipts" value="true" />
  {#each payments as row (row.id)}<input type="hidden" name="paymentId" value={row.id} />{/each}
  <div class="totals" class:settled>
    <div><small>{hasTradeIn ? 'Após retoma' : 'Total da venda'}</small>
      <strong>{balanceKnown ? eur(balance.net) : 'Por apurar'}</strong></div>
    <div><small>{editing ? 'Com este registo' : 'Já recebido'}</small>
      <strong>{eur(balance.paid)}</strong></div>
    <div class="due" aria-live="polite" aria-atomic="true">
      <small>{#if settled}<CircleCheck size={15}/>{/if}{balanceLabel}</small>
      <strong>{balanceText}</strong>
    </div>
  </div>
  <div class="meter" aria-hidden="true"><div style:width={progress + '%'}></div></div>
  {#if balanceError}
    <p role="alert">{balanceError}</p>
  {:else if !balanceKnown}
    <p>Indique o preço de venda{hasTradeIn ? ' e o valor da retoma' : ''} para calcular o saldo.</p>
  {:else if balance.customerRemaining !== null && balance.lenderRemaining !== null && balance.remaining > 0}
    <div class="split">
      <span>Cliente <b>{eur(balance.customerRemaining)}</b></span>
      <span>Financeira <b>{eur(balance.lenderRemaining)}</b></span>
    </div>
  {/if}
  {#if Number(deposit) > 0}
    <div class="deposit"><span><Check size={15}/>Sinal da reserva já incluído</span><strong>{formatEUR(deposit)}</strong></div>
  {/if}
  {#each payments as row (row.id)}
    {@const prefix = 'payments.' + row.id + '.'}
    {#if editing === row.id}
      <fieldset
        class="receipt-editor"
        bind:this={editor}
        transition:slide={transition}
        onintrostart={(event) => {
          event.currentTarget.disabled = false;
        }}
        onoutrostart={(event) => {
          event.currentTarget.disabled = true;
        }}
      >
        <legend class="sr-only">{original ? 'Editar recebimento' : 'Novo recebimento'}</legend>
        <div class="editor-head">
          <strong>{original ? 'Editar recebimento' : 'Novo recebimento'}</strong>
          {#if available(row) > 0}
            <button type="button" class="fill-balance" onclick={() => {
              row.amount = (available(row) / 100).toFixed(2);
              editor.querySelector<HTMLInputElement>('[name$=".amount"]')?.focus({preventScroll:true});
            }}>Usar saldo{finance ? row.payer === 'LENDER' ? ' da financeira' : ' do cliente' : ''} · {eur(available(row))}</button>
          {/if}
        </div>
        <div class="fields">
          <label
            ><span>Montante</span><NumericInput
              name={prefix + 'amount'}
              unit="€"
              placeholder="0,00"
              required
              min={0.01}
              max={9999999999.99}
              bind:value={row.amount}
            /></label
          >
          <label
            ><span>Data do recebimento</span><DateInput
              name={prefix + 'receivedOn'}
              required
              bind:value={row.receivedOn}
              max={latest}
            /></label
          >
          <label
            ><span>Quem pagou</span><select name={prefix + 'payer'} bind:value={row.payer}
              >{#each Object.entries(receiptPayers) as [key, title]}<option value={key}
                  >{title}</option
                >{/each}</select
            ></label
          >
          <label
            ><span>Meio de pagamento</span><select
              name={prefix + 'method'}
              required
              bind:value={row.method}
              ><option value="">Selecionar</option
              >{#each Object.entries(receiptMethods) as [key, title]}<option value={key}
                  >{title}</option
                >{/each}</select
            ></label
          >
          <label
            ><span>Tipo</span><select name={prefix + 'kind'} bind:value={row.kind}
              ><option value="PAYMENT">Pagamento</option><option value="DEPOSIT">Sinal</option
              ></select
            ></label
          >
          <label
            ><span>Referência (opcional)</span><input
              name={prefix + 'reference'}
              maxlength="120"
              bind:value={row.reference}
            /></label
          >
        </div>
        {#if balanceError}<p class="warning">{balanceError}</p>
        {:else if balanceKnown && row.amount}<p class="preview">{balanceLabel} após este registo <b>{balanceText}</b></p>{/if}
        <div class="editor-actions">
          <button type="button" class="control accept" onclick={() => accept(row)}
            ><Check size={16} />{original ? 'Guardar alterações' : 'Adicionar à venda'}</button
          >
          <button type="button" class="control cancel" onclick={() => finish(row, true)}
            ><X size={15} />Cancelar</button
          >
        </div>
      </fieldset>
    {:else}
      <div class="posted" in:slide={transition}>
        <div>
          <strong>{row.kind === 'DEPOSIT' ? 'Sinal' : 'Pagamento'} · {receiptPayers[row.payer]}</strong>
          <small>{row.method && receiptMethods[row.method]} · {formatDate(row.receivedOn)}{row.reference ? ' · ' + row.reference : ''}</small>
          {#if row.receivedOn && row.receivedOn > latest}<small class="warning">Reveja a data do recebimento.</small>{/if}
        </div>
        <strong>{formatEUR(row.amount)}</strong>
        <div class="row-actions">
          <button type="button" class="control" data-edit={row.id} disabled={!!editing}
            aria-label={'Editar recebimento de ' + formatEUR(row.amount)}
            onclick={() => openPayment(row)}><Pencil size={15}/>Editar</button>
          <button type="button" class="control" disabled={!!editing}
            aria-label={'Remover recebimento de ' + formatEUR(row.amount)}
            onclick={() => finish(row,true)}><Trash2 size={15} /></button>
        </div>
      </div>
      {#each ['amount', 'receivedOn', 'method', 'payer', 'kind', 'reference'] as key}
        <input type="hidden" name={prefix + key} value={row[key as keyof DraftPayment] ?? ''} />
      {/each}
    {/if}
  {/each}
  {#if !editing && canAddReceipt && payments.length < 1 && !Number(deposit)}
    <p class="hint">Adicione um sinal ou pagamento já recebido. Pode registar o restante depois da venda.</p>
  {/if}
  <div class="actions">
    {#if !editing && canAddReceipt}<button
        class="control accept"
        bind:this={add}
        type="button"
        onclick={() => openPayment()}><Plus size={16} />Adicionar recebimento</button
      >{/if}
    {#if financing || canAddReceipt || editing}
      <button class="control" bind:this={financeButton} type="button" aria-expanded={financing} onclick={toggleFinance}>
        {#if financing}<X size={15} />Retirar financiamento{:else}<Landmark size={16} />Adicionar financiamento{/if}
      </button>
    {/if}
  </div>
  {#if financing}
    <fieldset
      class="financing"
      transition:slide={transition}
      onoutrostart={(event) => {
        event.currentTarget.disabled = true;
      }}
      onintrostart={(event) => {
        event.currentTarget.disabled = false;
      }}
    >
      <label class="finance"
        ><span>Total a cargo da financeira</span><NumericInput
          name="financeExpected"
          unit="€"
          min={0.01}
          max={9999999999.99}
          required
          bind:value={finance}
        /></label
      >
      <p>Indique a parte da venda que a financeira assume. Quando o dinheiro entrar, adicione o recebimento em nome da financeira.</p>
    </fieldset>
  {/if}
</section>

<style>
  .opening {
    padding: clamp(14px, 2vw, 20px);
    font-variant-numeric: tabular-nums;
    scroll-margin-top: calc(var(--documents-inset, 88px) + 60px);
  }
  .totals, .split, .editor-head, .row-actions, .deposit span, .due small {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .totals, .split, .editor-head {
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px;
  }
  .totals {
    align-items: baseline;
    column-gap: 20px;
  }
  .totals strong {
    display: block;
    color: var(--color-text);
    font: 600 clamp(19px, 3.6cqi, 25px)/1.25 var(--font-display);
    white-space: nowrap;
    margin-top: 3px;
  }
  .due { margin-left: auto; text-align: right; }
  .due small { justify-content: flex-end; }
  .due strong { font-size: clamp(25px, 4.5cqi, 32px); }
  .settled .due :is(strong,small), .deposit :global(svg) { color: var(--color-success); }
  .meter {
    margin-block: 14px;
    height: 5px;
    background: var(--color-border);
    border-radius: 6px;
    overflow: hidden;
  }
  .meter div { height: 100%; background: var(--color-success); border-radius: inherit; }
  .split { font-size: 13px; color: var(--color-text-muted); margin-bottom: 12px; }
  b { font-weight: 600; color: var(--color-text); margin-left: 4px; }
  .warning, p[role="alert"] { color: var(--color-red-soft); }
  .warning, .preview { margin-top: 12px; }
  .hint { margin-block: 12px 16px; }
  .deposit { padding-block: 5px; }
  .posted > div:first-child {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .posted > strong { white-space: nowrap; }
  .row-actions .control { padding-inline: 10px; }
  .control:disabled { opacity: .5; cursor: default; }
  .fill-balance {
    font-size: 13px;
    font-weight: 550;
    color: var(--color-success);
    cursor: pointer;
    min-height: 36px;
    text-decoration: underline;
    text-underline-offset: 4px;
    text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
  }
  .fill-balance:hover { text-decoration-color: currentColor; }
  .opening label {
    display: grid;
    min-width: 0;
    gap: 6px;
    align-content: start;
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text);
  }
  .opening :global(input:not([type='hidden'])), select {
    min-width: 0;
    width: 100%;
    height: 44px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background-color: var(--color-bg-1);
    padding-inline-start: 12px;
    font: 400 var(--crm-field-text-size)/1.4 var(--font-sans);
  }
  .opening :global(input:not([type='hidden']):focus), select:focus {
    outline: none;
    border-color: var(--color-red);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-red) 12%, transparent);
  }
  .deposit,
  .posted,
  .actions,
  .control,
  .editor-actions {
    display: flex;
    align-items: center;
  }
  .deposit,
  .posted {
    justify-content: space-between;
    gap: 12px;
  }
  .deposit,
  p,
  small {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .deposit strong,
  .posted strong {
    color: var(--color-text);
    font-weight: 550;
    font-variant-numeric: tabular-nums;
  }
  .posted {
    font-size: 14px;
    padding: 12px 0;
    border-bottom: 1px solid var(--color-border);
  }
  .posted small {
    display: block;
  }
  fieldset {
    border: 0;
    min-width: 0;
    margin: 0;
    padding: 0;
  }
  .receipt-editor {
    scroll-margin-block-start: calc(var(--documents-inset, 88px) + 16px);
    margin-block: 14px;
    border-block: 1px solid var(--color-border);
    padding-block: 12px;
  }
  .editor-head {
    margin-bottom: 10px;
    font-size: 15px;
    row-gap: 0;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px 12px;
  }
  .actions {
    gap: 10px;
    flex-wrap: wrap;
  }
  .actions:not(:empty) {
    margin-top: 16px;
  }
  .control {
    min-height: 42px;
    justify-content: center;
    gap: 7px;
    padding: 7px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text);
    font: 500 13px/1.4 var(--font-sans);
    cursor: pointer;
  }
  .control :global(svg) {
    flex: none;
    pointer-events: none;
    color: inherit;
  }
  .control:hover {
    background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg-2));
    border-color: var(--color-text-faint);
  }
  .control:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: 3px;
  }
  .editor-actions {
    gap: 8px;
    margin-top: 14px;
    justify-content: flex-end;
  }
  .editor-actions .control {
    padding-inline: clamp(9px, 2vw, 15px);
    white-space: nowrap;
  }
  .cancel {
    background: transparent;
    color: var(--color-text-muted);
  }
  .cancel:hover,
  .cancel:focus-visible {
    color: var(--color-text);
  }
  .accept {
    font-weight: 600;
    color: var(--color-bg-1);
    background: var(--color-text);
    border-color: transparent;
  }
  .accept:hover {
    background: color-mix(in srgb, var(--color-text) 88%, var(--color-bg-1));
    border-color: transparent;
  }
  .finance {
    max-width: 280px;
  }
  .financing {
    padding-top: 16px;
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 1.5fr;
    align-items: center;
    gap: 12px;
  }
  @container (max-width: 640px) {
    .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .financing { grid-template-columns: 1fr; }
    .posted { flex-wrap: wrap; }
    .row-actions { width: 100%; justify-content: flex-end; }
  }
  @container (max-width: 490px) {
    .fields { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .actions .control { width: 100%; }
    .totals { gap: 10px 12px; }
    .due { width: 100%; text-align: left; }
    .due small { justify-content: flex-start; }
    .editor-actions .control { padding-inline: 8px; gap: 4px; }
    .posted > div:first-child { flex-basis: 135px; }
  }
  @container (max-width: 330px) {
    .editor-actions .control :global(svg) { display: none; }
  }
  @media (pointer: coarse) {
    .control {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .meter div { transition: width 240ms ease-out; }
    .control {
      transition:
        background-color 140ms,
        border-color 140ms,
        color 140ms;
    }
  }
</style>
