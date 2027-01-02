<script module lang="ts">
  import { saleToolbarBottom } from '$lib/forms/saleToolbar';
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
  import { sineInOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import {
    Plus,
    X,
    Check,
    Landmark,
    Trash2,
    Pencil,
    CircleCheck,
    ArrowDownLeft,
    Banknote,
    CreditCard,
    ReceiptText,
  } from 'lucide-svelte';
  import { receiptMethods, receiptPayers, type receiptBalance } from '@anm/types';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { formatEUR, formatDate } from '$lib/utils/format';
  import { showInvalidFormFields } from '$lib/forms/formFeedback';

  const methodIcons = { TRANSFER: Landmark, CASH: Banknote, CARD: CreditCard, OTHER: ReceiptText };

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
  const progress = $derived(
    !balanceKnown
      ? 0
      : balance.net > 0
        ? Math.min(100, (100 * balance.paid) / balance.net)
        : settled
          ? 100
          : 0,
  );
  const eur = (cents: number) => formatEUR(cents / 100);
  // The live balance already includes the draft. Restore just its amount for the shortcut.
  function available(row: DraftPayment) {
    if (!balanceKnown) return 0;
    const share = row.payer === 'LENDER' ? balance.lenderRemaining : balance.customerRemaining;
    return (
      Math.min(share ?? balance.remaining, balance.remaining) + Math.round(Number(row.amount) * 100)
    );
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  const latest = $derived(saleDate && saleDate < today ? saleDate : today);
  const editorMotion = $derived({
    duration: prefersReducedMotion.current ? 0 : 240,
    easing: sineInOut,
  });

  function useBalance(row: DraftPayment) {
    row.amount = (available(row) / 100).toFixed(2);
    const input = editor.querySelector<HTMLInputElement>('[name$=".amount"]');
    input?.focus({ preventScroll: true });
    if (!prefersReducedMotion.current) {
      input?.animate(
        [
          {
            borderColor: 'var(--color-success)',
            boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-success) 22%, transparent)',
          },
          {},
        ],
        { duration: 480, easing: 'ease-out' },
      );
    }
  }

  let revealPlan:
    | {
        node: HTMLFieldSetElement;
        from: number;
        last: number;
        distance: number;
        sectionTop: number;
      }
    | undefined;

  function expandEditor(node: HTMLFieldSetElement) {
    return {
      ...slide(node, editorMotion),
      tick(progress: number) {
        const plan = revealPlan;
        if (!plan || node !== plan.node || node.disabled) return;
        // Scroll as the page gains height. Yield immediately if the user takes over.
        if (Math.abs(scrollY - plan.last) > 2) {
          revealPlan = undefined;
          return;
        }
        // The document toolbar may still be folding above us. Follow the
        // section's actual position so both animations don't scroll it twice.
        const shift = section.getBoundingClientRect().top + scrollY - plan.sectionTop;
        window.scrollTo({
          top: plan.from + (plan.distance + shift) * progress,
          behavior: 'instant',
        });
        plan.last = scrollY;
        if (progress === 1) revealPlan = undefined;
      },
    };
  }

  function revealEditor(node: HTMLFieldSetElement, opening: boolean) {
    revealPlan = undefined;
    const isPayment = node === editor;
    const mobile = innerWidth < 768;
    const viewport = window.visualViewport;
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight);
    const inset = saleToolbarBottom(node) + 14;

    // The fieldset is still collapsed. Its inner content already has its full
    // height, so the scroll can follow the same progress as the opening slide.
    const content = node.querySelector<HTMLElement>('.editor-content, .finance-content')!;
    const endOfSection = !isPayment || !original;
    let end = node.getBoundingClientRect().top + content.offsetHeight;
    if (endOfSection) end += parseFloat(getComputedStyle(section).paddingBottom);
    if (isPayment && !original) {
      const actions = section.querySelector<HTMLElement>('.actions')!;
      const financePanel = section.querySelector<HTMLElement>('.financing');
      end +=
        parseFloat(getComputedStyle(actions).marginTop) +
        (financeButton?.offsetHeight ?? 0) +
        (financePanel?.offsetHeight ?? 0);
    }

    // Keep the focused amount in view on short phones and the financing
    // toggle within reach when opening the last section.
    const anchor = !isPayment
      ? (financeButton ?? node)
      : (viewport?.height ?? innerHeight) < 400
        ? content.querySelector<HTMLElement>('.amount')!
        : content.querySelector<HTMLElement>('.editor-head')!;
    const top = anchor.getBoundingClientRect().top;
    if (top >= inset && end <= bottom - (mobile ? 84 : 30)) return;
    const lower = end + (mobile || endOfSection ? 84 : 30) - bottom;
    const edge = Math.min(top - inset, lower) > 20 ? saleToolbarBottom(node, true) + 14 : inset;
    const distance = Math.min(top - edge, lower);
    if (opening && !prefersReducedMotion.current) {
      revealPlan = {
        node,
        from: scrollY,
        last: scrollY,
        distance,
        sectionTop: section.getBoundingClientRect().top + scrollY,
      };
    } else {
      window.scrollBy({
        top: distance,
        behavior: prefersReducedMotion.current ? 'instant' : 'smooth',
      });
    }
  }

  function reveal(target: HTMLElement) {
    target.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion.current ? 'instant' : 'smooth',
    });
  }
  export async function openPayment(existing?: DraftPayment) {
    if (!existing && !editing && !canAddReceipt) {
      section.focus({ preventScroll: true });
      reveal(section);
      return;
    }
    const opening = !editing;
    if (existing) {
      original = { ...existing };
      editing = existing.id;
    } else if (!editing) {
      editing = crypto.randomUUID();
      payments = [
        ...payments,
        {
          id: editing,
          amount: '',
          receivedOn: latest,
          payer:
            balance.customerRemaining === 0 && (balance.lenderRemaining ?? 0) > 0
              ? 'LENDER'
              : 'CUSTOMER',
          kind: 'PAYMENT',
          method: '',
          reference: '',
        },
      ];
    }
    await tick();
    editor.querySelector<HTMLInputElement>('[name$=".amount"]')?.focus({ preventScroll: true });
    revealEditor(editor, opening);
  }
  async function finish(row: DraftPayment, cancel = false) {
    revealPlan = undefined;
    const wasEditing = Boolean(original);
    if (cancel) {
      const saved = original;
      payments = saved
        ? payments.map((item) => (item.id === row.id ? saved : item))
        : payments.filter((item) => item.id !== row.id);
    }
    original = null;
    editing = null;
    await tick();
    const edit = section.querySelector<HTMLButtonElement>(`[data-edit="${row.id}"]`);
    const target = wasEditing && edit ? edit : (add ?? edit ?? section);
    target.focus({ preventScroll: true });
    // Keep focus on the restored control while the rest of the form settles.
    const closing = section.querySelector('.receipt-editor:disabled');
    if (closing) await Promise.allSettled(closing.getAnimations().map((motion) => motion.finished));
    if (document.activeElement !== target) return;
    const rect = target.getBoundingClientRect();
    const inset = saleToolbarBottom(target) + 12;
    if (rect.top < inset || rect.bottom > innerHeight - (innerWidth < 768 ? 72 : 12))
      target.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion.current ? 'instant' : 'smooth',
      });
  }
  function accept(row: DraftPayment) {
    // Adding a draft payment isn't a submission of the entire sale.
    if (!editor.form || showInvalidFormFields(editor.form, editor)) return;
    if (!balanceError) void finish(row);
  }
  async function toggleFinance() {
    revealPlan = undefined;
    financing = !financing;
    if (!financing) finance = '';
    await tick();
    if (financing) {
      const panel = section.querySelector<HTMLFieldSetElement>('.financing')!;
      panel
        .querySelector<HTMLInputElement>('[name="financeExpected"]')
        ?.focus({ preventScroll: true });
      revealEditor(panel, true);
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
    <div>
      <small>{hasTradeIn ? 'Após retoma' : 'Total da venda'}</small>
      <strong>{balanceKnown ? eur(balance.net) : 'Por apurar'}</strong>
    </div>
    <div>
      <small>{editing ? 'Com este registo' : 'Já recebido'}</small>
      <strong>{eur(balance.paid)}</strong>
    </div>
    <div class="due" aria-live="polite" aria-atomic="true">
      <small
        >{#if settled}<CircleCheck size={15} />{/if}{balanceLabel}</small
      >
      <strong>{balanceText}</strong>
    </div>
  </div>
  <div class="meter" class:invalid={!!balanceError} aria-hidden="true">
    <div style:width={progress + '%'}></div>
  </div>
  {#if balanceError}
    <p role="alert">{balanceError}</p>
  {:else if !balanceKnown}
    <p>Indica o preço de venda{hasTradeIn ? ' e o valor da retoma' : ''} para calcular o saldo.</p>
  {:else if balance.customerRemaining !== null && balance.lenderRemaining !== null && balance.remaining > 0}
    <div class="split">
      <span>Cliente <b>{eur(balance.customerRemaining)}</b></span>
      <span>Financeira <b>{eur(balance.lenderRemaining)}</b></span>
    </div>
  {/if}
  {#if Number(deposit) > 0}
    <div class="deposit">
      <span><Check size={15} />Sinal da reserva já incluído</span><strong
        >{formatEUR(deposit)}</strong
      >
    </div>
  {/if}
  {#each payments as row (row.id)}
    {@const prefix = 'payments.' + row.id + '.'}
    {#if editing === row.id}
      <fieldset
        class="receipt-editor"
        bind:this={editor}
        transition:expandEditor|global
        onintrostart={(event) => {
          event.currentTarget.disabled = false;
        }}
        onoutrostart={(event) => {
          event.currentTarget.disabled = true;
        }}
      >
        <legend class="sr-only">{original ? 'Editar recebimento' : 'Novo recebimento'}</legend>
        <div class="editor-content">
          <div class="editor-head">
            <strong>{original ? 'Editar recebimento' : 'Novo recebimento'}</strong>
            {#if available(row) > 0}
              {@const applied =
                Number(row.amount) > 0 && Math.round(Number(row.amount) * 100) === available(row)}
              <button
                type="button"
                class="fill-balance"
                class:applied
                onclick={() => useBalance(row)}
              >
                {#if applied}<Check size={16} aria-hidden="true" />{:else}<ArrowDownLeft
                    size={16}
                    aria-hidden="true"
                  />{/if}
                <span
                  >{applied ? 'Saldo aplicado' : 'Aplicar saldo'}{#if finance}<span class="sr-only"
                      >{row.payer === 'LENDER' ? ' da financeira' : ' do cliente'}</span
                    >{/if}</span
                >
                <strong>{eur(available(row))}</strong>
              </button>
            {/if}
          </div>
          <div class="fields">
            <label class="amount"
              ><span>Montante</span><NumericInput
                name={prefix + 'amount'}
                unit="€"
                placeholder="Indicar valor"
                required
                min={0.01}
                max={9999999999.99}
                bind:value={row.amount}
              /></label
            >
            <label class="payer"
              ><span>Quem pagou</span><select name={prefix + 'payer'} bind:value={row.payer}
                >{#each Object.entries(receiptPayers) as [key, title]}<option value={key}
                    >{title}</option
                  >{/each}</select
              ></label
            >
            <label class="kind"
              ><span>Tipo</span><select name={prefix + 'kind'} bind:value={row.kind}
                ><option value="PAYMENT">Pagamento</option><option value="DEPOSIT">Sinal</option
                ></select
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
              ><span>Data do recebimento</span><DateInput
                name={prefix + 'receivedOn'}
                required
                bind:value={row.receivedOn}
                max={latest}
              /></label
            >
            <label
              ><span>Referência (opcional)</span><input
                name={prefix + 'reference'}
                maxlength="120"
                bind:value={row.reference}
              /></label
            >
          </div>
          <div class="editor-footer">
            {#if balanceError}<p class="warning">{balanceError}</p>
            {:else if balanceKnown}<p class="preview" class:settled>
                {balanceLabel}<b>{balanceText}</b>
              </p>{/if}
            <div class="editor-actions">
              <button type="button" class="control accept" onclick={() => accept(row)}
                ><Check size={16} />{original ? 'Guardar alterações' : 'Adicionar à venda'}</button
              >
              <button type="button" class="control cancel" onclick={() => finish(row, true)}
                ><X size={15} />Cancelar</button
              >
            </div>
          </div>
        </div>
      </fieldset>
    {:else}
      {@const MethodIcon = methodIcons[row.method || 'OTHER']}
      <div class="posted" transition:slide={editorMotion}>
        <span class="method-icon" aria-hidden="true"
          ><MethodIcon size={17} strokeWidth={1.7} /></span
        >
        <strong class="posted-title"
          >{row.kind === 'DEPOSIT' ? 'Sinal' : 'Pagamento'}
          {row.payer === 'LENDER' ? 'da financeira' : 'do cliente'}</strong
        >
        <strong class="posted-value">{formatEUR(row.amount)}</strong>
        <div class="posted-meta">
          <span>{row.method && receiptMethods[row.method]}</span>
          <time datetime={row.receivedOn ?? undefined}>{formatDate(row.receivedOn)}</time>
          {#if row.reference}<small>Ref. {row.reference}</small>{/if}
          {#if row.receivedOn && row.receivedOn > latest}<small class="warning"
              >Reveja a data do recebimento.</small
            >{/if}
        </div>
        <div class="row-actions">
          <button
            type="button"
            class="control"
            data-edit={row.id}
            disabled={!!editing}
            title="Editar recebimento"
            aria-label={'Editar recebimento de ' + formatEUR(row.amount)}
            onclick={() => openPayment(row)}><Pencil size={16} /></button
          >
          <button
            type="button"
            class="control remove"
            disabled={!!editing}
            title="Remover recebimento"
            aria-label={'Remover recebimento de ' + formatEUR(row.amount)}
            onclick={() => finish(row, true)}><Trash2 size={15} /></button
          >
        </div>
      </div>
      {#each ['amount', 'receivedOn', 'method', 'payer', 'kind', 'reference'] as key}
        <input type="hidden" name={prefix + key} value={row[key as keyof DraftPayment] ?? ''} />
      {/each}
    {/if}
  {/each}
  <div class="actions">
    {#if !editing && canAddReceipt}
      <div class="add-action" transition:slide={editorMotion}>
        <button class="control accept" bind:this={add} type="button" onclick={() => openPayment()}>
          <Plus size={16} />Adicionar recebimento
        </button>
      </div>
    {/if}
    {#if financing || canAddReceipt || editing}
      <button
        class="control finance-action"
        bind:this={financeButton}
        type="button"
        aria-expanded={financing}
        onclick={toggleFinance}
      >
        {#if financing}<X size={15} />Retirar financiamento{:else}<Landmark size={16} />Adicionar
          financiamento{/if}
      </button>
    {/if}
  </div>
  {#if financing}
    <fieldset
      class="financing"
      transition:expandEditor
      onoutrostart={(event) => {
        event.currentTarget.disabled = true;
      }}
      onintrostart={(event) => {
        event.currentTarget.disabled = false;
      }}
    >
      <div class="finance-content">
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
        <p>
          Indica quanto fica a cargo da financeira. Quando o dinheiro entrar, regista o recebimento
          em nome dela.
        </p>
      </div>
    </fieldset>
  {/if}
</section>

<style>
  .opening {
    padding: clamp(14px, 2vw, 20px);
    font-variant-numeric: tabular-nums;
    scroll-margin-top: calc(var(--crm-sticky-offset, 12px) + 60px);
  }
  .totals,
  .split,
  .editor-head,
  .row-actions,
  .deposit span,
  .due small {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .totals,
  .split,
  .editor-head {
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
  .due {
    margin-left: auto;
    text-align: right;
  }
  .due small {
    justify-content: flex-end;
  }
  .due strong {
    font-size: clamp(25px, 4.5cqi, 32px);
  }
  .settled .due :is(strong, small),
  .deposit :global(svg) {
    color: var(--color-success);
  }
  .meter {
    margin-block: 14px;
    height: 5px;
    background: var(--color-border);
    border-radius: 6px;
    overflow: hidden;
  }
  .meter div {
    height: 100%;
    background: var(--color-success);
    border-radius: inherit;
  }
  .meter.invalid div {
    background: var(--color-danger);
  }
  .split {
    font-size: 13px;
    color: var(--color-text-muted);
    margin-bottom: 12px;
  }
  b {
    font-weight: 600;
    color: var(--color-text);
    margin-left: 4px;
  }
  .warning,
  p[role='alert'] {
    color: var(--color-red-soft);
  }
  .deposit {
    padding-block: 5px;
  }
  .control:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .fill-balance {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 38px;
    max-width: 100%;
    padding: 6px 12px;
    font: 550 13px/1.35 var(--font-sans);
    text-align: left;
    text-decoration: none;
    cursor: pointer;
    border-radius: var(--radius-btn);
    border: 1px solid var(--color-border);
    color: var(--color-text);
    background-color: var(--color-bg-2);
  }
  .fill-balance strong {
    border-left: 1px solid var(--color-border);
    padding-left: 11px;
    margin-left: 4px;
    white-space: nowrap;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
  }
  .fill-balance :global(svg) {
    flex-shrink: 0;
  }
  .fill-balance.applied,
  .fill-balance.applied strong {
    color: var(--color-success);
  }
  .fill-balance.applied {
    border-color: color-mix(in srgb, var(--color-success) 35%, transparent);
    background-color: color-mix(in srgb, var(--color-success) 8%, transparent);
  }
  .fill-balance:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: 2px;
  }
  @media (hover: hover) {
    .fill-balance:not(.applied):hover {
      background-color: color-mix(in srgb, var(--color-text) 8%, var(--color-bg-2));
      border-color: var(--color-text-muted);
    }
  }
  .fill-balance:active {
    background-color: color-mix(in srgb, var(--color-text) 10%, var(--color-bg-1));
  }
  .opening label {
    display: grid;
    min-width: 0;
    gap: 6px;
    align-content: start;
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text);
  }
  .opening :global(input:not([type='hidden'])),
  select {
    min-width: 0;
    width: 100%;
    height: 44px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background-color: var(--color-bg-1);
    padding-inline-start: 12px;
    font: 400 var(--crm-field-text-size)/1.4 var(--font-sans);
  }
  .opening :global(input:not([type='hidden']):focus),
  select:focus {
    outline: none;
    border-color: var(--color-red);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-red) 12%, transparent);
  }
  .deposit,
  .actions,
  .control,
  .editor-actions {
    display: flex;
    align-items: center;
  }
  .deposit {
    justify-content: space-between;
    gap: 12px;
  }
  .deposit,
  p,
  small {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .deposit strong {
    color: var(--color-text);
    font-weight: 550;
    font-variant-numeric: tabular-nums;
  }
  .posted {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) auto auto;
    grid-template-areas: 'icon title value actions' 'icon meta value actions';
    gap: 4px 12px;
    align-items: center;
    padding-block: 14px;
    border-bottom: 1px solid var(--color-border);
  }
  .method-icon {
    grid-area: icon;
    display: grid;
    place-items: center;
    height: 36px;
    border-radius: var(--crm-field-radius);
    color: var(--color-text-muted);
    background: var(--color-bg-2);
  }
  .posted-title {
    grid-area: title;
    font: 550 14px/1.35 var(--font-sans);
  }
  .posted-value {
    grid-area: value;
    text-align: end;
    font: 650 18px/1.2 var(--font-display);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .posted-meta {
    grid-area: meta;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 3px 10px;
    color: var(--color-text-muted);
    font: 400 12px/1.45 var(--font-sans);
  }
  .posted-meta time {
    white-space: nowrap;
  }
  .posted-meta time::before {
    content: '·';
    margin-right: 10px;
  }
  .posted-meta small {
    flex-basis: 100%;
    font-size: inherit;
    overflow-wrap: anywhere;
  }
  .posted .row-actions {
    grid-area: actions;
    justify-self: end;
    gap: 2px;
    margin-inline-end: -6px;
  }
  .row-actions .control {
    width: 36px;
    min-height: 36px;
    padding: 0;
    border: 0;
    color: var(--color-text-muted);
    background: transparent;
  }
  .row-actions .control:enabled:is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
    color: var(--color-text);
  }
  .row-actions .remove:enabled:is(:hover, :focus-visible) {
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
    color: var(--color-danger);
  }
  fieldset {
    border: 0;
    min-width: 0;
    margin: 0;
    padding: 0;
  }
  .receipt-editor,
  .financing {
    scroll-margin-block-start: calc(var(--crm-sticky-offset, 12px) + 16px);
    min-height: 0;
    overflow-anchor: none;
  }
  .receipt-editor:disabled {
    pointer-events: none;
  }
  .editor-content {
    padding-block: 4px 16px;
    border-bottom: 1px solid var(--color-border);
  }
  .deposit + .receipt-editor .editor-content {
    padding-top: 16px;
  }
  .editor-head {
    margin-bottom: 14px;
    font: 600 15px/1.4 var(--font-sans);
  }
  .editor-head > strong {
    font-weight: inherit;
  }
  .amount {
    --crm-field-text-size: 18px;
  }
  .editor-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 20px;
  }
  .editor-footer .preview {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 9px;
    align-items: baseline;
  }
  .preview b {
    margin: 0;
    white-space: nowrap;
    font: 600 18px/1.25 var(--font-display);
  }
  .preview.settled b {
    color: var(--color-success);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px 12px;
  }
  .actions {
    column-gap: 10px;
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .finance-action {
    margin-inline-start: auto;
  }
  .actions:not(:empty) {
    margin-top: 16px;
  }
  .control {
    min-height: 44px;
    justify-content: center;
    gap: 7px;
    padding: 7px 12px;
    border: 1px solid transparent;
    border-radius: 22px;
    background: var(--color-control);
    color: var(--color-text);
    font: 625 13px/1.4 var(--font-sans);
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
    max-width: 100%;
    flex-wrap: wrap;
    gap: 8px;
    margin-left: auto;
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
  .finance-content {
    padding-top: 16px;
    display: grid;
    grid-template-columns: minmax(190px, 1fr) 1.5fr;
    align-items: center;
    gap: 12px;
  }
  @container (max-width: 640px) {
    .fields {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .finance-content {
      grid-template-columns: 1fr;
    }
    .posted {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'title value' 'meta actions';
      gap: 4px 8px;
      padding-block: 12px 8px;
    }
    .method-icon {
      display: none;
    }
  }
  @container (max-width: 490px) {
    .editor-content {
      --crm-field-height: 46px;
      container-type: inline-size;
    }
    .fields {
      gap: 7px 8px;
    }
    .opening label {
      gap: 4px;
    }
    .editor-head {
      margin-bottom: 8px;
    }
    .editor-footer {
      gap: 6px;
      margin-top: 9px;
    }
    .editor-content {
      padding-bottom: 8px;
    }
    .actions:not(:empty) {
      margin-top: 9px;
    }
    /* Fit both choices only when the longest option and the arrow both fit. */
    .editor-content .fields {
      display: flex;
      flex-wrap: wrap;
    }
    .fields > label {
      flex: 1 1 100%;
    }
    .fields > :is(.kind, .payer) {
      flex: 1 0 auto;
      min-width: max-content;
    }
    .fields > :is(.kind, .payer) select {
      min-width: max-content;
    }
    .add-action {
      width: 100%;
      padding-bottom: 10px;
    }
    .editor-head {
      gap: 10px;
    }
    .fill-balance {
      justify-content: flex-start;
      width: 100%;
      min-height: 44px;
    }
    .editor-footer .preview {
      justify-content: space-between;
      flex-basis: 100%;
    }
    .fill-balance strong {
      margin-left: auto;
    }
    .actions .control {
      width: 100%;
    }
    .totals {
      gap: 10px 12px;
    }
    .due {
      width: 100%;
      text-align: left;
    }
    .due small {
      justify-content: flex-start;
    }
    .editor-actions {
      flex: 1 1 100%;
    }
    .editor-actions .control {
      flex: 1 1 auto;
      padding-inline: 8px;
      gap: 4px;
      white-space: normal;
    }
    .editor-actions .accept {
      flex-grow: 3;
    }
    .posted-meta {
      flex-direction: column;
      gap: 1px;
    }
    .posted-meta time::before {
      content: none;
    }
    .posted-value {
      font-size: 17px;
    }
  }
  @container (min-width: 276px) and (max-width: 490px) {
    .editor-head > strong {
      flex: 1 1 112px;
    }
    .fill-balance {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 1px 8px;
      padding: 5px 10px;
      width: auto;
      min-width: 142px;
      text-align: left;
    }
    .fill-balance :global(svg) {
      grid-row: span 2;
    }
    .fill-balance strong {
      grid-column: 2;
      margin: 0;
      border: 0;
      padding: 0;
    }
  }
  @container (max-width: 380px) {
    .editor-actions .control :global(svg) {
      display: none;
    }
  }
  @keyframes applied {
    from {
      opacity: 0.25;
      transform: scale(0.65);
    }
  }
  @media (pointer: coarse) {
    .row-actions .control {
      width: 44px;
      min-height: 44px;
    }
    .control {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .meter div {
      transition: width 240ms ease-out;
    }
    .fill-balance :global(svg) {
      transition: translate 200ms var(--ease-brand);
    }
    .fill-balance:not(.applied):hover :global(svg) {
      translate: -2px 2px;
    }
    .fill-balance.applied :global(svg) {
      animation: applied 220ms ease-out;
    }
    .control,
    .fill-balance {
      transition:
        background-color 140ms,
        border-color 140ms,
        color 140ms;
    }
  }
</style>
