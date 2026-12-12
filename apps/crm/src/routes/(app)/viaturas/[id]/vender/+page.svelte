<script lang="ts">
  import PendingDocuments from "$lib/components/vehicle/PendingDocuments.svelte";
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import SaleOpeningReceipts, {type DraftPayment} from '$lib/components/sale/SaleOpeningReceipts.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import SaleDocuments from '$lib/components/vehicle/SaleDocuments.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import { normalizeDecimal } from '$lib/forms/numericField';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import BrandCombobox from '$lib/components/vehicle/BrandCombobox.svelte';
  import { tradeInCreateSchema, licensePlatePtSchema, matchBuyers, receiptBalance, openingBalanceError, type SaleBuyerContact, type SaleOrigin } from '@anm/types';
  import { sessionFetch } from '$lib/auth/session';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import { saleDocumentWarning } from '$lib/forms/saleDocumentWarning';
  import { crmPath } from '$lib/paths';
  import { tick, untrack } from 'svelte';
  import { prefersReducedMotion as reducedMotion } from 'svelte/motion';
  import { fade, slide } from 'svelte/transition';
  import { cubicOut, sineInOut } from 'svelte/easing';
  import { enhance } from '$lib/auth/enhance';
  import {
    formFeedback,
    isFormDirty,
    markFormSaved,
    showFormErrors,
  } from '$lib/forms/formFeedback';
  import CustomerForm from '$lib/components/customer/CustomerForm.svelte';
  import SaleOpportunityPicker from '$lib/components/sale/SaleOpportunityPicker.svelte';
  import type { CustomerListItem } from '$lib/server/customers';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import {
    ArrowRightLeft,
    BriefcaseBusiness,
    TriangleAlert,
    Wallet,
    ChevronDown,
    Search,
    Tag,
    User as UserIcon,
  } from 'lucide-svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import BrandPlus from '$lib/components/brand/icons/BrandPlus.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const v = $derived(data.vehicle);
  let documentsHeight = $state(0);
  let vehicleNotes = $derived(v.description?.trim() ?? '');
  const documentWarning = $derived(saleDocumentWarning(v));
  let documentWarningOpen = $state(false);
  let resolveDocumentWarning: ((continueSale: boolean) => void) | undefined;
  function answerDocumentWarning(continueSale: boolean) {
    documentWarningOpen = false;
    const resolve = resolveDocumentWarning;
    resolveDocumentWarning = undefined;
    resolve?.(continueSale);
  }
  let saleDate = $state<string | null>(new Date().toISOString().slice(0, 10));

  let customerDialog: HTMLDialogElement;
  let customerDialogOpen = $state(false);
  async function openCustomer() {
    customerDialogOpen = true;
    await tick();
    customerDialog.showModal();
  }
  function closeCustomer(event?: Event) {
    const form = customerDialog.querySelector('form');
    if (form && isFormDirty(form) && !window.confirm('Descartar os dados deste cliente?')) {
      event?.preventDefault();
      return;
    }
    customerDialog.close();
  }
  let createdCustomers = $state<CustomerListItem[]>([]);
  const customers = $derived([
    ...createdCustomers,
    ...data.customers.filter((c) => !createdCustomers.some((n) => n.id === c.id)),
  ]);
  async function customerCreated(id: string, customer?: CustomerListItem) {
    if (customer) createdCustomers = [...createdCustomers, customer];
    customerId = id;
    customerSearch = '';
    customerDialog.close();
    saleForm?.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    saleForm?.querySelector<HTMLInputElement>('[name="salePrice"]')?.focus({ preventScroll: true });
  }
  let saleForm: HTMLFormElement;
  let outcome = $state<'idle' | 'error' | 'success'>('idle');
  let customerSearch = $state('');
  let promptCustomer = $state(false);
  let manualOrigin = $state<SaleOrigin | ''>('');
  let customerId = $state(untrack(() => data.suggestedCustomerId ?? ''));
  let selectedFromSearch = $state<SaleBuyerContact | null>(null);
  let remoteCustomers = $state<SaleBuyerContact[] | null>(null);
  let remoteCustomerTotal = $state(0);
  let searchingCustomers = $state(false);
  let customerSearchFailed = $state(false);
  let searchAttempt = $state(0);
  $effect(() => {
    const q = customerSearch.trim();
    void searchAttempt;
    remoteCustomers = null;
    customerSearchFailed = false;
    searchingCustomers = false;
    if (!q || customerId || data.hasFullCustomerList) return;
    const controller = new AbortController();
    searchingCustomers = true;
    const timeout = setTimeout(async () => {
      try {
        const response = await sessionFetch(
          crmPath(`/clientes/pesquisar?q=${encodeURIComponent(q)}`),
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error('Pesquisa indisponível');
        const result = (await response.json()) as { items: SaleBuyerContact[]; total: number };
        if (controller.signal.aborted) return;
        remoteCustomers = result.items;
        remoteCustomerTotal = result.total;
      } catch {
        if (!controller.signal.aborted) customerSearchFailed = true;
      } finally {
        if (!controller.signal.aborted) searchingCustomers = false;
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  });
  // Read initial salePrice from data directly (not via $derived `v`) to avoid
  // Svelte 5's state_referenced_locally warning. We only need a default.
  let salePriceInput = $state(untrack(() => data.vehicle.salePrice ?? ''));
  // Gross financing commission with VAT included; preview adds only its net amount.
  let commissionInput = $state('');
  // Owner configuration: trader sales have zero vehicle VAT; other VAT is independent.
  let buyerType = $state<'PARTICULAR' | 'COMERCIANTE'>('PARTICULAR');
  // ─── Retoma (trade-in) ───────────────────────────────────────────────
  // Off by default — most sales are pure cash. When the dealer toggles it
  // on, the intake form appears and a TradeIn row is persisted alongside
  // the Sale. Its acquisition cost does not change this sale's margin.
  let hasTradeIn = $state(false);

  function revealFields(node: HTMLElement) {
    return slide(node, {
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280,
      easing: cubicOut,
    });
  }

  let tradeScroll: { from: number; distance: number; lastY: number; startProgress?: number } | undefined;

  function startTradeScroll(event: Event) {
    const fields = event.currentTarget as HTMLElement;
    const panel = fields.closest<HTMLElement>('.trade-panel');
    if (!panel) return;
    const viewport = window.visualViewport;
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight);
    const remainingGrowth = Math.max(0, fields.scrollHeight - fields.getBoundingClientRect().height);
    const clearance = parseFloat(getComputedStyle(panel).scrollMarginBottom);
    const distance = panel.getBoundingClientRect().bottom + remainingGrowth + clearance - bottom;
    tradeScroll = undefined;
    if (distance <= 0) return;
    if (prefersReducedMotion()) {
      window.scrollBy({ top: distance, behavior: 'instant' });
      return;
    }
    tradeScroll = { from: scrollY, lastY: scrollY, distance };
  }

  function revealTradeFields(node: HTMLElement) {
    const reduced = prefersReducedMotion();
    return {
      ...slide(node, { duration: reduced ? 0 : 480, easing: sineInOut }),
      tick(progress: number) {
        const plan = tradeScroll;
        if (!plan || !hasTradeIn) return;
        if (Math.abs(scrollY - plan.lastY) > 2) {
          tradeScroll = undefined;
          return;
        }
        // Use the slide's own progress, including when a partial close is reversed.
        plan.startProgress ??= progress;
        const fraction = progress === 1 ? 1 : (progress - plan.startProgress) / (1 - plan.startProgress);
        window.scrollTo({ top: plan.from + plan.distance * fraction, behavior: 'instant' });
        plan.lastY = scrollY;
        if (progress === 1) tradeScroll = undefined;
      },
    };
  }
  let tradeInBrand = $state('');
  let tradeInModel = $state('');
  let tradeInYear = $state('');
  let tradeInFuel = $state<
    '' | 'GASOLINE' | 'DIESEL' | 'HYBRID' | 'PLUGIN_HYBRID' | 'ELECTRIC' | 'LPG'
  >('');
  let tradeInMileage = $state('');
  let tradeInPlate = $state('');
  let tradeInVin = $state('');
  let tradeInAllowance = $state('');
  const finalPrice = $derived(Number(normalizeDecimal(salePriceInput)));
  const hasPrice = $derived(Number.isFinite(finalPrice) && finalPrice > 0);
  let payments = $state<DraftPayment[]>([]);
  let receipts: SaleOpeningReceipts;
  let editingReceipt = $state<string | null>(null);
  let financeExpected = $state('');
  const deposit = $derived(v.reservation?.deposit ?? '0');
  const balance = $derived(receiptBalance(normalizeDecimal(salePriceInput), hasTradeIn ? normalizeDecimal(tradeInAllowance) : '0',
    financeExpected || null, [{payer:'CUSTOMER', amount:deposit}, ...payments]));
  const balanceKnown = $derived(hasPrice && (!hasTradeIn || tradeInAllowance !== ''));
  const balanceError = $derived(balanceKnown ? openingBalanceError(balance) : null);
  const canAddReceipt = $derived(payments.length < 100 && !balanceError && (!balanceKnown || balance.remaining > 0));
  const balanceLabel = $derived(!balanceKnown || balanceError || balance.remaining > 0 ? 'Por receber' :
    balance.remaining < 0 ? 'A devolver' : 'Liquidado');
  const balanceText = $derived(!balanceKnown ? 'Por apurar' : balanceError ? 'Rever valores' : formatEUR(Math.abs(balance.remaining) / 100));
  const canSplit = $derived(balanceKnown && !balanceError && (balance.lenderRemaining ?? 0) > 0);
  let splitHidden = $state(false);
  $effect(() => { if (!canSplit) splitHidden = false; });
  function focusMissingSaleField() {
    if (!customerId) promptCustomer = true;
    const field = saleForm.querySelector<HTMLInputElement>(
      customerId ? '[name="salePrice"]' : '[data-error-field="customerId"]',
    );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  // STOCK creates a draft with the same identification rules as the main form.
  // SCRAP sends the car for dismantling and never adds it to inventory.
  let tradeInDisposition = $state<'STOCK' | 'SCRAP'>('STOCK');
  let destinationPicker = $state<HTMLDivElement>(null!);
  let revealStockDocuments = false;
  function showStockDocuments(event: Event) {
    if (!revealStockDocuments || !hasTradeIn || tradeInDisposition !== 'STOCK') return;
    revealStockDocuments = false;
    const panel = event.currentTarget as HTMLElement;
    // The wrapper is collapsing or expanding. Measure the unscaled content
    // inside it so the browser can scroll once, alongside the transition.
    const content = panel.firstElementChild;
    const card = panel.closest('.trade-panel');
    if (!content || !card) return;
    const remainingGrowth = content.getBoundingClientRect().height + 18 - panel.getBoundingClientRect().height;
    const bottom = card.getBoundingClientRect().bottom + remainingGrowth;
    const clearance = parseFloat(getComputedStyle(card).scrollMarginBottom);
    const viewport = window.visualViewport;
    const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    const distance = bottom + clearance - visibleBottom;
    if (distance > 0) window.scrollBy({
      top: distance,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  function chooseDestination(value: typeof tradeInDisposition) {
    if (tradeInDisposition === value) return;
    tradeInDisposition = value;
    revealStockDocuments = value === 'STOCK';
    if (revealStockDocuments) return;
    const top = destinationPicker.getBoundingClientRect().top;
    if (top < parseFloat(getComputedStyle(destinationPicker).scrollMarginTop)) {
      destinationPicker.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }
  let tradeInNotes = $state('');
  let tradeInDocs = $state({ financing: false, imt: false, registration: false, docs: false });
  // Field-level errors returned by the backend.
  // Set when the server responds with 409 and a field, such as a duplicate
  // VIN. Clear on input in the corresponding field so the warning
  // disappears as soon as the user starts correcting the value.
  let tradeInVinError = $state<string | null>(null);
  let tradeInPlateError = $state<string | null>(null);
  let submitting = $state(false);
  const saleTone = $derived(
    outcome === 'success'
      ? 'success'
      : submitting
        ? 'saving'
        : outcome === 'error'
          ? 'error'
          : 'saved',
  );

  const matchingCustomers = $derived.by(() => {
    const q = customerSearch.trim().toLowerCase();
    if (remoteCustomers !== null && q) return remoteCustomers;
    if (!q) return customers;
    return matchBuyers(customers, q);
  });
  const filteredCustomers = $derived(matchingCustomers.slice(0, 50));

  function fitBuyerList(rows: HTMLElement) {
    const list = rows.parentElement!;
    const measure = () => list.style.setProperty('--rows-height', rows.offsetHeight + 'px');
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rows);
    return { destroy: () => observer.disconnect() };
  }

  const selectedCustomer = $derived(
    customerId
      ? (customers.find((c) => c.id === customerId) ??
          (selectedFromSearch?.id === customerId ? selectedFromSearch : null))
      : null,
  );

  // Live margin VAT preview (mirrors backend computation exactly, including
  // the manual commission fold-in so the previewed "Resultado estimado" matches the
  // value that will be persisted on submit).
  const figures = $derived.by(() => {
    const price = Number(normalizeDecimal(salePriceInput));
    const purchase = Number(v.purchasePrice);
    const expensesTotal = Number(v.expensesTotal) - Number(v.expensesVat ?? 0);
    // Commission may be blank, "0", or a positive number. Treat anything
    // not parseable as 0 so the preview never reads NaN.
    const commissionNum = Number(normalizeDecimal(commissionInput));
    const gross = Number.isFinite(commissionNum) && commissionNum > 0 ? commissionNum : 0;
    const commissionVat = Math.round(((gross * 23) / 123) * 100) / 100;
    const commission = gross - commissionVat;

    if (!Number.isFinite(price) || price <= 0) {
      return {
        margin: '0.00',
        vat: '0.00',
        commissionVat,
        commission: commission.toFixed(2),
        profit: commission.toFixed(2),
      };
    }
    // A trade-in does NOT affect margin or VAT: it is a separate purchase
    // creating a stock vehicle with cost equal to the allowance. Only the
    // dealer vehicle sale margin matters here (see backend computeSaleFigures).
    const margin = price - purchase - expensesTotal;
    if (price - purchase <= 0 || buyerType === 'COMERCIANTE') {
      const profit = margin + commission;
      return {
        margin: margin.toFixed(2),
        vat: '0.00',
        commissionVat,
        commission: commission.toFixed(2),
        profit: profit.toFixed(2),
      };
    }
    const vat = Math.round((((price - purchase) * 23) / 123) * 100) / 100;
    const profit = margin - vat + commission;
    return {
      margin: margin.toFixed(2),
      vat: vat.toFixed(2),
      commissionVat,
      commission: commission.toFixed(2),
      profit: profit.toFixed(2),
    };
  });

  const estimatedProfit = $derived(Number(figures.profit));
  const resultLabel = $derived.by(() => {
    if (!hasPrice) return 'Resultado por apurar';
    if (estimatedProfit > 0) return 'Lucro estimado do stand';
    if (estimatedProfit < 0) return 'Prejuízo estimado do stand';
    return 'Sem lucro nem prejuízo';
  });
  const showMargin = $derived(hasPrice && (Number(figures.vat) > 0 || Number(figures.commission) > 0));

  const displayedPrice = $derived(hasPrice ? formatEUR(finalPrice) : 'Por indicar');
  const displayedResult = $derived(hasPrice ? formatEUR(figures.profit) : '—');
  const percent = new Intl.NumberFormat('pt-PT', {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const resultShare = $derived.by(() => {
    if (!hasPrice) return '';
    const share = estimatedProfit / finalPrice;
    // Keep a one-cent result distinct from breaking even.
    if (share !== 0 && Math.abs(share) < 0.00005)
      return share > 0 ? '< 0,01%' : '> −0,01%';
    return percent.format(share);
  });

  // Client-side guard: refuse submit when the trade-in is enabled but its
  // mandatory fields aren't filled. The allowance is NOT capped by the
  // sale price anymore (the trade-in is a parallel deal — it can perfectly
  // well be worth more than the sold car, e.g. a downgrade trade).
  function validateTradeIn(): string | null {
    if (!hasTradeIn) return null;
    const parsed = tradeInCreateSchema.safeParse({
      brand: tradeInBrand,
      model: tradeInModel,
      year: tradeInYear,
      fuel: tradeInFuel,
      mileage: tradeInMileage,
      licensePlate: tradeInPlate,
      vin: tradeInVin,
      allowanceValue: tradeInAllowance,
      disposition: tradeInDisposition,
      notes: tradeInNotes,
    });
    if (!parsed.success) {
      showFormErrors(saleForm, {
        error: 'Reveja os dados da retoma.',
        issues: parsed.error.issues.map((issue) => ({
          ...issue,
          path: ['tradeIn', ...issue.path],
        })),
      });
      return parsed.error.issues[0]?.message ?? 'Reveja os dados da retoma.';
    }
    return null;
  }

  let buyerStage: HTMLDivElement;
  let buyerResize: Animation | undefined;
  const buyerMotion = { duration: 320, easing: 'cubic-bezier(0.22, 0.7, 0.2, 1)' };
  const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initials(name: string) {
    const [first = '', ...rest] = name.trim().split(/\s+/);
    return (first.charAt(0) + (rest.at(-1)?.charAt(0) ?? '')).toLocaleUpperCase('pt-PT');
  }

  let displayedBuyer = $state.raw(untrack(() => selectedCustomer));
  function fitSummaryBuyer(slot: HTMLElement) {
    let resize: Animation | undefined;
    $effect.pre(() => {
      const next = selectedCustomer;
      const instant = reducedMotion.current;
      if (instant) {
        for (const animation of slot.getAnimations({ subtree: true })) animation.cancel();
        resize = undefined;
        displayedBuyer = next;
        slot.style.height = '';
        return;
      }
      if (!resize && untrack(() => displayedBuyer === next) && !slot.style.height) return;
      const from = slot.getBoundingClientRect().height;
      slot.style.height = from + 'px';
      resize?.cancel();
      resize = undefined;

      let current = true;
      async function showBuyer() {
        if (displayedBuyer === next) return;
        displayedBuyer = next;
        await tick();
      }
      void tick().then(async () => {
        if (!current) return;
        const content = slot.querySelector<HTMLElement>('.buyer-measure') ?? slot.firstElementChild!;
        const to = content.getBoundingClientRect().height;
        // Keep the smaller identity on screen while the available space changes.
        // The larger identity only appears when every line and the NIF already fit.
        if (to <= from) await showBuyer();
        if (!current) return;
        if (Math.abs(to - from) > 0.5) {
          resize = slot.animate([{ height: from + 'px' }, { height: to + 'px' }],
            { duration: 240, easing: 'ease-in-out', fill: 'both' });
          await resize.finished.catch(() => {});
        }
        if (!current) return;
        await showBuyer();
        if (!current) return;
        slot.style.height = '';
        resize?.cancel();
        resize = undefined;
      });
      return () => { current = false; };
    });
  }

  function fadeBuyerList(node: HTMLElement) {
    return fade(node, { duration: prefersReducedMotion() ? 0 : 140 });
  }

  function resizeBuyerStage(from: number, content: HTMLElement) {
    buyerResize?.cancel();
    if (prefersReducedMotion()) return;
    buyerResize = buyerStage.animate(
      [{ height: from + 'px' }, { height: content.offsetHeight + 'px' }],
      buyerMotion,
    );
  }

  async function pickCustomer(id: string, row: HTMLButtonElement) {
    const from = row.getBoundingClientRect();
    const previousHeight = buyerStage.getBoundingClientRect().height;
    row.dataset.departing = '';
    selectedFromSearch = filteredCustomers.find((customer) => customer.id === id) ?? null;
    customerId = id;
    customerSearch = '';
    await tick();
    const card = buyerStage.querySelector<HTMLElement>('.selected-person');
    if (card) {
      resizeBuyerStage(previousHeight, card);
      if (!prefersReducedMotion()) {
        const to = card.getBoundingClientRect();
        card.animate([
          {
            transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
            width: from.width + 'px',
            padding: '8px 10px',
            minHeight: from.height + 'px',
            borderColor: 'transparent',
          },
          { transform: 'none', width: to.width + 'px', padding: '14px', minHeight: to.height + 'px' },
        ], buyerMotion);
        // Keep the selected row visible while it settles into the customer card.
        card.animate([
          { boxShadow: 'inset 0 0 0 80px transparent' },
          { boxShadow: 'inset 0 0 0 80px color-mix(in srgb, var(--color-text) 7%, transparent)', offset: .36 },
          { boxShadow: 'inset 0 0 0 80px transparent' },
        ], { duration: 580, easing: 'ease-out' });
        card.querySelector('.change-customer')?.animate(
          [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }],
          buyerMotion,
        );
        card.querySelector('.selected-person-name')?.animate([{ fontSize: '14px' }, { fontSize: '16px' }], buyerMotion);
      }
    }
    saleForm?.querySelector<HTMLInputElement>('[name="salePrice"]')?.focus({ preventScroll: true });
  }

  async function clearCustomer() {
    const previousHeight = buyerStage.getBoundingClientRect().height;
    buyerStage.querySelector('[data-departing]')?.removeAttribute('data-departing');
    promptCustomer = false;
    customerId = '';
    selectedFromSearch = null;
    await tick();
    const picker = buyerStage.querySelector<HTMLElement>('.buyer-picker');
    if (picker) resizeBuyerStage(previousHeight, picker);
    saleForm
      ?.querySelector<HTMLInputElement>('[data-error-field="customerId"]')
      ?.focus({ preventScroll: true });
  }
  function navigateRadio<T extends string>(
    event: KeyboardEvent,
    current: T,
    choices: T[],
    select: (value: T) => void,
  ) {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = choices.indexOf(current);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? choices.length - 1
          : (index +
              (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1) +
              choices.length) %
            choices.length;
    const group = event.currentTarget as HTMLElement;
    select(choices[next]!);
    void tick().then(() =>
      group.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true }),
    );
  }
</script>

<svelte:head>
  <title>Registar Venda · {v.brand} {v.model}</title>
</svelte:head>

<section data-edit-tone={saleTone} style:--sale-documents-height={documentsHeight + 'px'} class="list-frame sale-workflow pb-12" class:trade-open={hasTradeIn}>
  <header class="sale-heading">
    <PageTitle text="Registar venda" size="md" />
    <div class="vehicle-identity">
      <strong class="vehicle-name">{v.brand} {v.model}</strong>
      <span class="vehicle-year">{v.year}</span>
    </div>
    {#if v.licensePlate}<VehiclePlate plate={v.licensePlate} large />
    {:else if v.vin}<span class="vehicle-vin">VIN {v.vin}</span>{/if}
  </header>

  <form
    method="POST"
    enctype="multipart/form-data"
    action="?/submit"
    bind:this={saleForm}
    use:formFeedback
    oninput={() => (outcome = 'idle')}
    onchange={() => (outcome = 'idle')}
    oninvalidcapture={() => (outcome = 'error')}
    use:enhance={async ({ cancel, formElement }) => {
      if (submitting || documentWarningOpen) {
        cancel();
        return;
      }
      if (editingReceipt) {
        cancel();
        void receipts.openPayment();
        return;
      }
      if (!customerId) {
        outcome = 'error';
        toast.error('Seleciona um cliente.');
        cancel();
        return;
      }
      const tradeInError = validateTradeIn();
      if (tradeInError) {
        outcome = 'error';
        toast.error(tradeInError);
        cancel();
        return;
      }
      const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Lisbon'}).format(new Date());
      const invalidReceiptDate = payments.some(row => row.receivedOn && (row.receivedOn > today || (saleDate && row.receivedOn > saleDate)));
      const receiptError = invalidReceiptDate ? 'A data do recebimento não pode ser posterior à venda nem a hoje.' : balanceError;
      if (receiptError) {
        outcome = 'error';
        showFormErrors(saleForm, {error: receiptError});
        toast.error(receiptError);
        cancel();
        return;
      }
      if (documentWarning) {
        const continueSale = await new Promise<boolean>((resolve) => {
          resolveDocumentWarning = resolve;
          documentWarningOpen = true;
        });
        if (!continueSale) {
          cancel();
          return;
        }
      }
      outcome = 'idle';
      submitting = true;
      return async ({ result, update }) => {
        try {
          if (result.type === 'success') {
            outcome = 'success';
            markFormSaved(formElement);
            toast.success('Venda registada.');
            const sale = result.data as { id?: string; opportunityId?: string };
            const next =
              documentWarning && sale.id
                ? `/vendas/${sale.id}#documentos`
                : sale.opportunityId && sale.id
                  ? `/vendas/${sale.id}`
                  : `/viaturas/${v.id}`;
            await goto(crmPath(next), { invalidateAll: true });
            return;
          } else if (result.type === 'failure') {
            outcome = 'error';
            if (typeof result.data?.currentVehicleNotes === 'string') {
              vehicleNotes = result.data.currentVehicleNotes;
              await tick();
            }
            // Preserve local fields when applying a failure; do not reset the form.
            const data = result.data as import('$lib/forms/formFeedback').FormFailure | undefined;
            showFormErrors(formElement, data);
            toast.error(data?.error ?? 'Falha ao registar.');
            // Mark an input with an inline error when the backend identifies
            // the conflicting field, such as a duplicate VIN or license plate.
            if (data?.field === 'tradeIn.vin') {
              tradeInVinError = data.error ?? 'VIN duplicado.';
            }
            if (data?.field === 'tradeIn.licensePlate') {
              tradeInPlateError = data.error ?? 'Matrícula duplicada.';
            }
          }
          if (result.type === 'error') outcome = 'error';
          await update({ reset: false, invalidateAll: false });
        } finally {
          submitting = false;
        }
      };
    }}
    class="grid grid-cols-1 lg:grid-cols-12 gap-6"
  >
    <input type="hidden" name="vehicleId" value={v.id} />
    {#if v.reservation}<input type="hidden" name="reservationId" value={v.reservation.id} />{/if}
    <input type="hidden" name="customerId" value={customerId} />
    <input type="hidden" name="buyerType" value={buyerType} />
    <!-- Trade-in toggle + disposition travel as hidden inputs so the action
         can branch on a single boolean string. When `hasTradeIn === 'true'`
         the action collects the remaining `tradeIn.*` named fields. -->
    <input type="hidden" name="hasTradeIn" value={hasTradeIn ? 'true' : 'false'} />
    <input type="hidden" name="tradeIn.disposition" value={tradeInDisposition} />

    {#if vehicleNotes}
      {#key v.id + ':' + vehicleNotes}
        <section class="vehicle-review" data-validation-section="Notas da viatura" aria-labelledby="sale-notes-title">
          <h2 id="sale-notes-title"><TriangleAlert size={17} aria-hidden="true" />Notas da viatura</h2>
          <p id="sale-notes-copy">{vehicleNotes}</p>
          <label>
            <input type="checkbox" name="reviewedVehicleNotes" data-error-label="Notas da viatura"
              aria-labelledby="sale-notes-ack" aria-describedby="sale-notes-copy" value={vehicleNotes} required />
            <span id="sale-notes-ack">Tomei conhecimento</span>
          </label>
        </section>
      {/key}
    {/if}
    <div class="sale-documents" bind:offsetHeight={documentsHeight}>
      <SaleDocuments scope="draft" id={v.id} />
    </div>

    <!-- LEFT: customer + sale fields -->
    <div class="sale-fields crm-form-layout lg:col-span-8 space-y-4">
      <Panel class="customer-panel" validationSection="Cliente">
        <PanelHeader icon={UserIcon} title="Cliente">
          {#snippet actions()}
            {#if !v.reservation}<Button variant="primary" size="sm" onclick={openCustomer}>
              <BrandPlus class="h-4 w-4" />
              Novo cliente
            </Button>{/if}
          {/snippet}
        </PanelHeader>
        <div class="p-5 customer-fields">
          <div class="buyer-field">
            {#if !v.reservation}
            <div class="buyer-label">
              <span class="sale-field-label">Comprador</span>
              {#if !selectedCustomer && filteredCustomers.length && customerSearchFailed}
                <span class="customer-list-meta">Resultados locais
                  <button type="button" onclick={() => searchAttempt++}>Repetir pesquisa</button>
                </span>
              {:else if !selectedCustomer && (remoteCustomers !== null ? remoteCustomerTotal : matchingCustomers.length) > filteredCustomers.length}
                <span class="customer-list-meta">Primeiros {filteredCustomers.length} resultados</span>
              {/if}
            </div>
            {/if}
          <div class="buyer-stage" class:has-selection={!!selectedCustomer} bind:this={buyerStage}>
          {#if selectedCustomer}
            <div class="selected-person" style="border-radius: var(--radius-btn);">
              <span class="person-mark" aria-hidden="true"
                >{selectedCustomer.name.trim().slice(0, 1).toUpperCase()}</span
              >
              <div class="grow">
                <div class="selected-person-name font-display font-semibold text-[16px]">{selectedCustomer.name}</div>
                <div class="mt-0.5 text-xs font-semibold text-[var(--color-text-muted)]">
                  {[selectedCustomer.nif && 'NIF ' + selectedCustomer.nif, selectedCustomer.phone].filter(Boolean).join(' · ')}
                </div>
              </div>
              {#if v.reservation}<span class="crm-field-caption">Cliente da reserva</span>{:else}<button
                type="button"
                onclick={clearCustomer}
                class="change-customer crm-field-caption"
              >
                Trocar
              </button>{/if}
            </div>
          {:else}
            <div class="buyer-picker" transition:fadeBuyerList>
            <div class="customer-search" class:selection-needed={promptCustomer && !customerId} style="border-radius: var(--radius-btn);">
              <span class="search-indicator" class:busy={searchingCustomers} aria-hidden="true">
                <Search class="h-4 w-4 text-[var(--color-text-faint)]" />
              </span>
              <input
                type="search"
                maxlength="120"
                aria-label="Pesquisar cliente por nome, NIF, telefone ou email"
                data-error-field="customerId"
                placeholder="Pesquisar por nome, NIF ou telefone…"
                bind:value={customerSearch}
                class="crm-search-inner min-w-0 flex-1 px-3 text-[13px] placeholder:text-[var(--color-text-faint)]"
              />
              {#if customerSearch.trim()}
                <span class="search-feedback" role="status" class:pending={searchingCustomers}>
                  {#if searchingCustomers}A pesquisar…
                  {:else if filteredCustomers.length && !customerSearchFailed}
                    {@const count = remoteCustomers !== null ? remoteCustomerTotal : matchingCustomers.length}
                    {count} {count === 1 ? 'cliente' : 'clientes'}
                  {/if}
                </span>
              {/if}
            </div>

            <div class="customer-results">
            <div class="customer-list" aria-busy={searchingCustomers}>
              <div use:fitBuyerList>
              {#if filteredCustomers.length === 0}
                <div class="customer-list-state">
                  {#if searchingCustomers}
                    <span class="buyer-loading-row" aria-hidden="true"></span>
                  {:else if customerSearchFailed}
                    <span role="status">Não foi possível concluir a pesquisa.</span>
                    <button type="button" class="search-retry" onclick={() => searchAttempt++}>Tentar novamente</button>
                  {:else}
                    <span role="status">Nenhum cliente encontrado.</span>
                    <Button variant="primary" size="sm" hasPopup="dialog" onclick={openCustomer}>
                      <BrandPlus class="h-4 w-4" /> Criar cliente
                    </Button>
                  {/if}
                </div>
              {:else}
                {#each filteredCustomers as c (c.id)}
                  <button type="button" onclick={(event) => pickCustomer(c.id, event.currentTarget)} class="customer-option">
                    <span class="person-mark" aria-hidden="true"
                      >{c.name.trim().slice(0, 1).toUpperCase()}</span
                    >
                    <div>
                      <div class="font-display font-semibold text-[14px]">{c.name}</div>
                      <div class="mt-0.5 text-xs tabular-nums text-[var(--color-text-muted)]">
                        {[c.nif && 'NIF ' + c.nif, c.phone].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span class="crm-field-caption">
                      {c._count.sales}
                      {c._count.sales === 1 ? 'compra' : 'compras'}
                    </span>
                  </button>
                {/each}
              {/if}
              </div>
            </div>
            </div>
            </div>
          {/if}
          </div>
          </div>
          <div class="origin-field">
            {#key customerId}
              <SaleOpportunityPicker
                vehicleId={v.id}
                {customerId}
                origin={data.opportunityContext}
                preferredCustomerId={data.suggestedCustomerId}
                bind:manualOrigin
                disabled={submitting}
              />
            {/key}
          </div>
        </div>
      </Panel>

      <Panel class="terms-panel" validationSection="Detalhes da venda">
        <PanelHeader icon={Tag} title="Detalhes da venda" />
        <div class="sale-detail-fields crm-field-grid p-5">
          <!-- Buyer type controls only the vehicle VAT calculation. -->
          <div class="buyer-type-field flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5"> Tipo de comprador </span>
            <div
              class="sale-choice"
              role="radiogroup"
              tabindex="-1"
              aria-label="Tipo de comprador"
              onkeydown={(event) =>
                navigateRadio(
                  event,
                  buyerType,
                  ['PARTICULAR', 'COMERCIANTE'],
                  (value) => (buyerType = value),
                )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={buyerType === 'PARTICULAR'}
                tabindex={buyerType === 'PARTICULAR' ? 0 : -1}
                onclick={() => (buyerType = 'PARTICULAR')}
              >
                Particular
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={buyerType === 'COMERCIANTE'}
                tabindex={buyerType === 'COMERCIANTE' ? 0 : -1}
                onclick={() => (buyerType = 'COMERCIANTE')}
              >
                Comerciante
              </button>
            </div>
          </div>
          <label class="flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5"> Preço de venda </span>
            <NumericInput
              name="salePrice"
              unit="€"
              min={0}
              required
              bind:value={salePriceInput}
              placeholder="17 950,00"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
          </label>
          <label class="flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5"> Data da venda </span>
            <DateInput
              name="saleDate"
              required
              bind:value={saleDate}
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
          </label>
          <label class="flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5"> Estado da entrega </span>
            <select
              name="deliveryStatus"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors"
              style="border-radius: var(--radius-btn);"
              value="PENDING"
            >
              <option value="PENDING">Pendente</option>
              <option value="SCHEDULED">Agendada</option>
              <option value="DELIVERED">Entregue</option>
            </select>
          </label>
          <label class="flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5"> Data da entrega </span>
            <DateInput
              name="deliveryDate"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
          </label>

          <label class="commission-field flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5 flex items-center gap-2">
              Comissão de financiamento
            </span>
            <NumericInput
              name="commissionGross"
              data-compact-amount
              unit="€"
              min={0} max={9999999999.99}
              bind:value={commissionInput}
              placeholder="0,00"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
            <span class="mt-1.5 sale-field-help">
              Valor bruto com IVA de 23%.
            </span>
          </label>
        </div>
      </Panel>

      <!-- Trade-in is disabled by default and appears only when the customer provides a car as part of payment. The allowance is a separate acquisition and never reduces the sale VAT base. STOCK creates a Vehicle in inventory; SCRAP records the deal without adding stock. -->
      <Panel class="trade-panel" validationSection="Retoma">
        <PanelHeader
          icon={ArrowRightLeft}
          title="Retoma"
          meta={hasTradeIn
            ? tradeInDisposition === 'STOCK'
              ? 'Entra no stock'
              : 'Para abate'
            : 'Opcional'}
        />
        <div class="p-5 space-y-4">
          <label class="trade-option">
            <input
              type="checkbox"
              bind:checked={hasTradeIn}
              aria-controls={hasTradeIn ? 'trade-in-fields' : undefined}
              class="trade-check"
            />
            <span class="text-[13px] leading-snug">
              <span class="trade-option-title">Cliente entrega carro como retoma</span>
              <span class="block mt-1 sale-field-help">
                A retoma é registada como compra separada — não afeta a margem nem o IVA desta
                venda.
              </span>
            </span>
          </label>

          <fieldset class="trade-fieldset" disabled={!hasTradeIn} inert={!hasTradeIn}>
            {#if hasTradeIn}
              <div
                id="trade-in-fields"
                class="trade-fields"
                transition:revealTradeFields
                onintrostart={startTradeScroll}
                onoutrostart={() => tradeScroll = undefined}
              >
                <!-- Disposition picker — drives whether a Vehicle row is created. -->
                <div class="trade-destination" bind:this={destinationPicker}>
                  <span class="sale-field-label mb-1.5"> Destino da retoma </span>
                  <div
                    class="sale-choice trade-choice"
                    role="radiogroup"
                    tabindex="-1"
                    aria-label="Destino da retoma"
                    onkeydown={(event) =>
                      navigateRadio(
                        event,
                        tradeInDisposition,
                        ['STOCK', 'SCRAP'],
                        chooseDestination,
                      )}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={tradeInDisposition === 'STOCK'}
                      tabindex={tradeInDisposition === 'STOCK' ? 0 : -1}
                      onclick={() => chooseDestination('STOCK')}
                    >
                      Pôr à venda no stand
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={tradeInDisposition === 'SCRAP'}
                      tabindex={tradeInDisposition === 'SCRAP' ? 0 : -1}
                      onclick={() => chooseDestination('SCRAP')}
                    >
                      Abate / desmanche
                    </button>
                  </div>
                  <span class="mt-1.5 sale-field-help">
                    {#if tradeInDisposition === 'STOCK'}
                      A viatura entra no stock em rascunho. Podes definir o preço de venda e
                      adicionar fotografias na ficha.
                    {:else}
                      A retoma fica registada para abate, fora do stock.
                    {/if}
                  </span>
                </div>

                <div class="crm-field-grid trade-identification">
                  <h3 class="trade-subheading crm-field-full">Identificação da viatura</h3>
                  <label class="flex flex-col crm-field-4">
                    <span class="sale-field-label mb-1.5"> Marca </span>
                    <BrandCombobox name="tradeIn.brand" bind:value={tradeInBrand} />
                  </label>
                  <label class="flex flex-col crm-field-8">
                    <span class="sale-field-label mb-1.5"> Modelo </span>
                    <input
                      name="tradeIn.model"
                      required
                      maxlength="80"
                      type="text"
                      bind:value={tradeInModel}
                      placeholder="Clio"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors"
                      style="border-radius: var(--radius-btn);"
                    />
                  </label>
                  <label class="flex flex-col crm-field-3">
                    <span class="sale-field-label mb-1.5"> Ano </span>
                    <NumericInput
                      name="tradeIn.year"
                      required
                      group={false}
                      min={1950} max={new Date().getFullYear() + 1}
                      bind:value={tradeInYear}
                      placeholder="2015"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
                      style="border-radius: var(--radius-btn);"
                    />
                  </label>
                  <label class="flex flex-col crm-field-3">
                    <span class="sale-field-label mb-1.5"> Combustível </span>
                    <select
                      name="tradeIn.fuel"
                      required
                      bind:value={tradeInFuel}
                      class:awaiting-selection={!tradeInFuel}
                      class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors"
                      style="border-radius: var(--radius-btn);"
                    >
                      <option value="" disabled>Selecionar combustível</option>
                      <option value="GASOLINE">Gasolina</option>
                      <option value="DIESEL">Gasóleo</option>
                      <option value="HYBRID">Híbrido</option>
                      <option value="PLUGIN_HYBRID">Híbrido Plug-in</option>
                      <option value="ELECTRIC">Elétrico</option>
                      <option value="LPG">GPL</option>
                    </select>
                  </label>
                  <label class="flex flex-col crm-field-3">
                    <span class="sale-field-label mb-1.5"> Quilometragem </span>
                    <NumericInput
                      name="tradeIn.mileage"
                      required
                      unit="km"
                      max={2000000} min={0}
                      bind:value={tradeInMileage}
                      placeholder="120 000"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
                      style="border-radius: var(--radius-btn);"
                    />
                  </label>
                  <label class="flex flex-col crm-field-3">
                    <span class="sale-field-label mb-1.5"> Matrícula </span>
                    <input
                      name="tradeIn.licensePlate"
                      required={tradeInDisposition === 'STOCK'}
                      maxlength="10"
                      onblur={() => {
                        const parsed = licensePlatePtSchema.safeParse(tradeInPlate);
                        if (parsed.success) tradeInPlate = parsed.data;
                      }}
                      type="text"
                      bind:value={tradeInPlate}
                      oninput={() => (tradeInPlateError = null)}
                      placeholder="12-AB-34"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border text-[14px] uppercase outline-none transition-colors {tradeInPlateError
                        ? 'border-[var(--color-red)] focus:border-[var(--color-red)]'
                        : 'border-[var(--color-border)] focus:border-[var(--color-red)]'}"
                      style="border-radius: var(--radius-btn);"
                    />
                    {#if tradeInPlateError}
                      <span class="mt-1.5 text-xs text-[var(--color-red)]">
                        {tradeInPlateError}
                      </span>
                    {/if}
                  </label>
                  <label class="flex flex-col crm-field-8">
                    <span class="sale-field-label mb-1.5 flex items-center gap-2"> VIN </span>
                    <input
                      name="tradeIn.vin"
                      minlength="17"
                      type="text"
                      bind:value={tradeInVin}
                      onblur={() => (tradeInVin = tradeInVin.trim().toUpperCase())}
                      oninput={() => (tradeInVinError = null)}
                      placeholder="VF1XXXXXXXXXXXXXX"
                      maxlength="17"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border text-[14px] uppercase font-mono outline-none transition-colors {tradeInVinError
                        ? 'border-[var(--color-red)] focus:border-[var(--color-red)]'
                        : 'border-[var(--color-border)] focus:border-[var(--color-red)]'}"
                      style="border-radius: var(--radius-btn);"
                    />
                    {#if tradeInVinError}
                      <span class="mt-1.5 text-xs text-[var(--color-red)]">
                        {tradeInVinError}
                      </span>
                    {/if}
                  </label>
                </div>
                <div class="crm-field-grid trade-valuation">
                  <h3 class="trade-subheading crm-field-full">Avaliação da retoma</h3>
                  <label class="flex flex-col crm-field-4">
                    <span class="sale-field-label mb-1.5"> Valor atribuído à retoma </span>
                    <NumericInput
                      name="tradeIn.allowanceValue"
                      required
                      unit="€"
                      min={0}
                      bind:value={tradeInAllowance}
                      placeholder="4 000,00"
                      class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
                      style="border-radius: var(--radius-btn);"
                    />
                    <span class="mt-1.5 sale-field-help">
                      {#if tradeInDisposition === 'STOCK'}
                        Será o preço de compra da viatura no stock.
                      {:else}
                        Custo da aquisição da retoma (só para registo — não afeta esta venda).
                      {/if}
                    </span>
                  </label>
                  <label class="flex flex-col crm-field-8">
                    <span class="sale-field-label mb-1.5"> Estado, manutenção e observações </span>
                    <textarea
                      name="tradeIn.notes"
                      maxlength="2000"
                      bind:value={tradeInNotes}
                      rows="2"
                      placeholder="Estado, danos visíveis, documentação em falta…"
                      class="px-3 py-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors resize-y"
                      style="border-radius: var(--radius-btn);"
                    ></textarea>
                  </label>
                </div>
                <fieldset class="trade-documents" disabled={tradeInDisposition !== 'STOCK'} inert={tradeInDisposition !== 'STOCK'}>
                  {#if tradeInDisposition === 'STOCK'}
                    <div class="trade-documents-content" transition:revealFields onintrostart={showStockDocuments}>
                      <div>
                      <PendingDocuments title="Documentos pendentes da retoma" prefix="tradeIn.pendingDocFlags" bind:flags={tradeInDocs} />
                      </div>
                    </div>
                  {/if}
                </fieldset>
              </div>
            {/if}
          </fieldset>
        </div>
      </Panel>

      <Panel id="recebimentos" class="receipts-panel" validationSection="Recebimentos">
        <PanelHeader icon={Wallet} title="Recebimentos" />
        <SaleOpeningReceipts
          bind:this={receipts}
          bind:editing={editingReceipt}
          bind:payments bind:finance={financeExpected}
          {saleDate} {deposit} {balance} {balanceKnown} {balanceError}
          {balanceLabel} {balanceText} {hasTradeIn} {canAddReceipt}
        />
      </Panel>
    </div>

    <!-- RIGHT: live profit preview and final action remain together. -->
    <div class="summary-column lg:col-span-4">
    <aside class="sale-summary" aria-labelledby="sale-summary-title">
      <Panel>
      <article class="sale-sheet">
        <header class="sheet-header">
          <div class="sheet-masthead">
            <h2 id="sale-summary-title">Resumo da venda</h2>
            {#if saleDate}
              <time datetime={saleDate}>{saleDate.split('-').reverse().join('/')}</time>
            {/if}
          </div>
          <div class="summary-buyer">
            {#snippet identity(buyer: typeof selectedCustomer)}
            <div class="buyer-heading" class:identified={!!buyer}>
              <span class="buyer-monogram" aria-hidden="true">
                {#if buyer}{initials(buyer.name)}{:else}<UserIcon size={20} />{/if}
              </span>
              <h3 class="buyer-name" class:buyer-placeholder={!buyer}>{buyer?.name || 'Cliente por selecionar'}</h3>
              <div class="buyer-meta">
                {#if buyer?.nif}<p class="buyer-identification">NIF {buyer.nif}</p>
                {:else}<span>{buyer ? 'NIF por indicar' : 'NIF —'}</span>{/if}
                {#key buyerType}
                  <span class="buyer-kind" class:merchant={buyerType === 'COMERCIANTE'}>
                    <span class="kind-mark" aria-hidden="true">
                      {#if buyerType === 'COMERCIANTE'}<BriefcaseBusiness size={14} />{:else}<UserIcon size={14} />{/if}
                    </span>
                    {buyerType === 'COMERCIANTE' ? 'Comerciante' : 'Particular'}
                  </span>
                {/key}
              </div>
            </div>
            {/snippet}
            <div class="buyer-space" use:fitSummaryBuyer>
              <div class="buyer-display" aria-live="polite" aria-atomic="true">
                {#key displayedBuyer?.id}
                  {@render identity(displayedBuyer)}
                {/key}
              </div>
              {#if displayedBuyer !== selectedCustomer}
                <div class="buyer-measure" aria-hidden="true" inert>{@render identity(selectedCustomer)}</div>
              {/if}
            </div>
            {#if hasTradeIn}
              <dl class="summary-trade">
                <dt>Retoma</dt>
                <dd><span>{[tradeInBrand, tradeInModel].filter(Boolean).join(' ') || 'Viatura por identificar'}</span>
                  <strong><SaleSummaryAmount value={tradeInAllowance ? formatEUR(normalizeDecimal(tradeInAllowance)) : 'Por indicar'} subtle /></strong></dd>
              </dl>
            {/if}
          </div>
        </header>
        <div class="sheet-accounts">
          <div class="settlement">
            <dl class="settlement-lines">
              <dt>{#if canSplit}<button type="button" class="split-toggle" aria-expanded={!splitHidden} onclick={() => splitHidden = !splitHidden}>{balanceLabel}<ChevronDown size={14}/></button>{:else}{balanceLabel}{/if}</dt>
              <dd class="settlement-total"><SaleSummaryAmount value={balanceText}/></dd>
              <dt>{editingReceipt ? 'Com este registo' : 'Já recebido'}</dt><dd><SaleSummaryAmount value={formatEUR(balance.paid / 100)}/></dd>
            </dl>
            {#if canSplit && !splitHidden}
              <dl class="settlement-split" transition:revealFields>
                <dt>Cliente</dt><dd><SaleSummaryAmount value={formatEUR((balance.customerRemaining ?? 0) / 100)}/></dd>
                <dt>Financeira</dt><dd><SaleSummaryAmount value={formatEUR((balance.lenderRemaining ?? 0) / 100)}/></dd>
              </dl>
            {/if}
            {#if balanceError}<p class="settlement-error">{balanceError}</p>{/if}
          </div>
          <dl class="deal-overview">
            <dt>Preço de venda</dt>
            <dd class="num-value"><SaleSummaryAmount value={displayedPrice} /></dd>
            <dt>Preço de compra</dt>
            <dd>{formatEUR(v.purchasePrice)}</dd>
          </dl>
          <dl class="summary-costs" class:reserve-margin={!showMargin && (buyerType === 'PARTICULAR' || Number(figures.commission) > 0)}>
            <dt>Despesas sem IVA</dt><dd>{formatEUR(Number(v.expensesTotal) - Number(v.expensesVat ?? 0))}</dd>
            {#if showMargin}
              <div class="margin-line"><dt>Margem após despesas</dt><dd><SaleSummaryAmount value={formatEUR(figures.margin)} subtle /></dd></div>
            {/if}
            {#if Number(figures.commission) > 0}
              <dt>Comissão líquida</dt><dd>+ <SaleSummaryAmount value={formatEUR(figures.commission)} subtle /></dd>
            {/if}
            <dt>
              IVA da viatura
              {#if buyerType === 'PARTICULAR'}
                <small class="vat-regime">Regime da margem · 23%</small>
              {/if}
            </dt>
            <dd>
              {#if buyerType === 'PARTICULAR' && !hasPrice}
                Por apurar
              {:else if Number(figures.vat) > 0}
                <SaleSummaryAmount value={formatEUR(figures.vat)} subtle />
              {:else}
                Sem cobrança
              {/if}
            </dd>
          </dl>
            {#key hasPrice}
            <details class="result-details" class:unavailable={!hasPrice} inert={!hasPrice}>
              <summary class="crm-text-disclosure">Ver detalhe do IVA<ChevronDown size={16} aria-hidden="true" /></summary>
              <dl class="vat-breakdown">
                <dt>IVA da viatura</dt><dd><SaleSummaryAmount value={formatEUR(figures.vat)} subtle /></dd>
                <dt>IVA da comissão</dt>
                <dd><SaleSummaryAmount value={formatEUR(figures.commissionVat)} subtle /></dd>
                <dt>IVA dedutível das despesas</dt>
                <dd>− {formatEUR(v.expensesVat ?? 0)}</dd>
                <dt>Saldo estimado de IVA</dt>
                <dd>
                  <SaleSummaryAmount value={formatEUR(
                    Number(figures.vat) + figures.commissionVat - Number(v.expensesVat ?? 0),
                  )} subtle />
                </dd>
              </dl>
            </details>{/key}
        </div>
        <footer class="sale-result" class:balanced={hasPrice && estimatedProfit === 0} class:profit={hasPrice && estimatedProfit > 0} class:loss={hasPrice && estimatedProfit < 0}>
            <div class="result-total">
              <span class="result-label" role="status" aria-atomic="true">{resultLabel}</span>
              <span class="result-share">
                {#if hasPrice}<b><SaleSummaryAmount value={resultShare} subtle /></b> da venda{:else}Indique o preço de venda{/if}
              </span>
              <strong class="num-value" class:text-loss={hasPrice && estimatedProfit < 0} class:text-profit={hasPrice && estimatedProfit > 0}>
                <SaleSummaryAmount value={displayedResult} />
              </strong>
            </div>
        </footer>
        <div class="sale-summary-actions">
          <a class="cancel-sale" href={crmPath(`/viaturas/${v.id}`)}>Cancelar</a>
          {#if editingReceipt}
            <Button variant="primary" onclick={() => receipts.openPayment()}>Rever recebimento</Button>
          {:else if !customerId || !hasPrice}
            <Button variant="primary" onclick={focusMissingSaleField}>
              {customerId ? 'Indicar preço de venda' : 'Selecionar cliente'}
            </Button>
          {:else}
          <Button
            variant="primary"
            type="submit"
            loading={submitting}
            disabled={submitting}
          >
            Registar venda
          </Button>
          {/if}
        </div>
      </article>
      </Panel>
    </aside>
    </div>
  </form>
</section>

<ConfirmDialog
  bind:open={documentWarningOpen}
  title="Vender com documentos em falta?"
  message={documentWarning ?? undefined}
  cancelLabel="Voltar"
  confirmLabel="Continuar venda com documentos em falta"
  oncancel={() => answerDocumentWarning(false)}
  onconfirm={() => answerDocumentWarning(true)}
/>

<dialog
  bind:this={customerDialog}
  class="customer-dialog"
  aria-labelledby="new-customer-title"
  oncancel={closeCustomer}
  onclose={() => (customerDialogOpen = false)}
>
  <h2 id="new-customer-title" class="font-display font-bold italic text-[24px]">Novo cliente</h2>
  <p class="text-[13px] text-[var(--color-text-muted)] mt-2 mb-6">
    O cliente será selecionado nesta venda. Os valores da venda mantêm-se.
  </p>
  {#if customerDialogOpen}<CustomerForm
      action="?/createCustomer"
      submitLabel="Criar e selecionar"
      redirectOnSuccess={false}
      onsaved={customerCreated}
      oncancel={closeCustomer}
    />{/if}
  <DialogDismiss ondismiss={() => closeCustomer()} />
</dialog>

<style>
  .vehicle-review {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 5px 24px;
    padding: 14px 20px;
    border: 1px solid var(--color-border);
    border-inline-start: 2px solid color-mix(in srgb, var(--color-warning) 62%, var(--color-border));
    border-radius: var(--radius-card);
    background-color: color-mix(in srgb, var(--color-warning) 3%, var(--color-bg-1));
  }
  .vehicle-review h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 550 15px/1.4 var(--font-sans);
  }
  .vehicle-review h2 :global(svg) { flex-shrink: 0; color: var(--color-warning); }
  .vehicle-review p {
    grid-column: 1;
    margin: 0;
    padding-inline-start: 25px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font: 400 14px/1.55 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 72%, var(--color-text-muted));
  }
  .vehicle-review label {
    grid-area: 1 / 2 / span 2;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    align-content: center;
    gap: 4px 8px;
    min-height: 44px;
    max-width: 240px;
    cursor: pointer;
    font: 450 13px/1.4 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 65%, var(--color-text-muted));
  }
  .vehicle-review label:hover { color: var(--color-text); }
  .vehicle-review label :global(.crm-field-error) { grid-column: 2; margin: 0; }
  .vehicle-review input {
    width: 16px;
    height: 16px;
    margin: 0;
    cursor: pointer;
    scroll-margin-top: var(--crm-sticky-offset, 12px);
  }
  @media (forced-colors: none) {
    .vehicle-review input {
      appearance: none;
      display: grid;
      place-content: center;
      border-radius: 4px;
      border: 1px solid var(--color-text-muted);
      background: var(--color-bg-1);
    }
    .vehicle-review input::after {
      content: '';
      width: 10px;
      height: 6px;
      border-inline-start: 2px solid var(--color-bg-1);
      border-bottom: 2px solid var(--color-bg-1);
      transform: translateY(-1px) rotate(-45deg);
      clip-path: inset(0 100% 0 0);
    }
    .vehicle-review label:hover input:not(:checked) { border-color: var(--color-text); }
    .vehicle-review input:checked { background: var(--color-success); border-color: var(--color-success); }
    .vehicle-review input:checked::after { clip-path: inset(0); }
    .vehicle-review input:focus-visible { outline: 2px solid var(--color-text); outline-offset: 3px; }
  }
  .vehicle-review:has(input:checked) {
    background-color: var(--color-bg-1);
    border-color: var(--color-border);
  }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-review label { transition: color 160ms ease; }
    .vehicle-review, .vehicle-review input { transition: background-color 200ms ease, border-color 180ms ease; }
    .vehicle-review input::after { transition: clip-path 180ms ease-out; }
  }
  @media (max-width: 880px) {
    .vehicle-review {
      gap: 0 8px;
      padding: 2px 12px 12px;
    }
    .vehicle-review h2 { gap: 6px; font-size: 13px; }
    .vehicle-review p { grid-column: 1 / -1; padding-inline-start: 0; }
    .vehicle-review label { grid-area: 1 / 2; gap: 7px; padding: 0; font-size: 12px; }
    .vehicle-review label:has(:global(.crm-field-error)) {
      grid-area: auto / 1 / auto / -1;
      max-width: none;
      padding-top: 6px;
    }
  }
  @media (max-width: 355px) {
    .vehicle-review { padding-block: 12px 2px; row-gap: 4px; }
    .vehicle-review label { grid-area: auto / 1 / auto / -1; }
  }
  .sale-documents {
    grid-column: 1 / -1;
    min-width: 0;
    position: sticky;
    top: var(--crm-sticky-offset, 12px);
    z-index: 20;
    align-self: start;
    max-block-size: 45dvh;
    overflow: auto;
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  form > :global([data-form-error-summary]) { grid-column: 1 / -1; grid-row: 1; min-width: 0; }
  .sale-fields {
    --crm-field-label-font: 500 13px/1.5 var(--font-sans);
    --crm-field-label-color: color-mix(in srgb, var(--color-text) 25%, var(--color-text-muted));
  }
  .sale-field-label {
    font: var(--crm-field-label-font);
    color: var(--crm-field-label-color);
  }
  select.awaiting-selection {
    --crm-field-value-color: var(--color-text-muted);
  }
  select.awaiting-selection option:not(:disabled) {
    color: var(--color-text);
  }
  .sale-field-help {
    font: 400 13px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  .sale-sheet {
    --sheet-inset: clamp(18px, 2vw, 28px);
    color: var(--color-text);
    container-type: inline-size;
  }
  .sheet-header {
    background: linear-gradient(115deg, color-mix(in srgb, var(--color-text) 6%, transparent), transparent 92%);
    padding: 18px var(--sheet-inset);
    border-bottom: 1px solid var(--color-border);
  }
  .sheet-masthead, .buyer-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .sheet-masthead h2 { font: 650 18px/1.35 var(--font-display); letter-spacing: -.015em; }
  .sheet-masthead time, .buyer-meta {
    color: var(--color-text-muted);
    font: 400 13px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .summary-buyer { margin-top: 14px; padding-top: 16px; border-top: 1px solid var(--color-border); }
  .buyer-space { position: relative; min-height: min-content; }
  .buyer-measure { position: absolute; inset: 0 0 auto; visibility: hidden; }
  .sheet-accounts { padding: 18px var(--sheet-inset) 8px; }
  .sale-summary-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 16px var(--sheet-inset);
    border-top: 1px solid var(--color-border);
  }
  .cancel-sale { display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; color: var(--color-text-muted); }
  .cancel-sale:is(:hover, :focus-visible) { color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
  .buyer-heading {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 5px 12px;
    align-items: center;
  }
  .buyer-monogram {
    grid-row: span 2;
    display: grid;
    place-items: center;
    width: clamp(38px, 13cqi, 50px);
    aspect-ratio: 1;
    border-radius: 50%;
    border: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font: 650 16px/1 var(--font-display);
  }
  .identified .buyer-monogram {
    background: color-mix(in srgb, var(--color-text) 86%, var(--color-bg-1));
    color: var(--color-bg-1);
    border-color: transparent;
  }
  .buyer-name {
    font: 600 clamp(20px, 6cqi, 24px)/1.2 var(--font-display);
    letter-spacing: -.015em;
    overflow-wrap: anywhere;
    text-wrap: pretty;
  }
  .buyer-placeholder { color: var(--color-text-muted); font-weight: 500; font-size: 17px; }
  .buyer-meta { gap: 5px; font-size: 12px; }
  .buyer-identification { margin: 0; letter-spacing: .025em; }
  .buyer-kind {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 27px;
    margin-inline-start: auto;
    padding-inline-end: 10px;
    border-radius: 5px;
    border: 1px solid #b2b7bb;
    background: linear-gradient(170deg, #f8f9fa, #dce0e3);
    color: #24292e;
    font: 600 12px/1.35 var(--font-sans);
    box-shadow: inset 0 1px 0 #ffffff66, 0 1px 2px #0001;
  }
  .kind-mark {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 26px;
    border-inline-end: 1px solid #161b2126;
    background: #161b210a;
  }
  .buyer-kind.merchant {
    color: #f6f7f8;
    border-color: #676d74;
    background: linear-gradient(160deg, #393f46, #1a1e23);
    box-shadow: inset 0 1px 0 #ffffff14, 0 1px 2px #0002;
  }
  .merchant .kind-mark { color: #dee2e6; border-color: #ffffff2b; background: #ffffff09; }
  @container (max-width: 324px) {
    .buyer-heading { column-gap: 9px; }
    .buyer-kind { gap: 6px; padding-inline-end: 7px; }
    .buyer-identification { letter-spacing: 0; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .buyer-display .buyer-monogram {
      animation: buyer-arrive 460ms cubic-bezier(.2,.8,.2,1) both;
    }
    .buyer-display .buyer-name {
      transition: translate 400ms var(--ease-brand), opacity 300ms ease-out;
    }
    .buyer-display .buyer-identification {
      transition: translate 360ms 70ms var(--ease-brand), opacity 280ms 70ms ease;
    }
    .buyer-display .buyer-kind {
      transition: scale 400ms cubic-bezier(.18,.95,.25,1.25), opacity 240ms ease-out;
      transform-origin: right center;
    }
    @starting-style {
      .buyer-display .buyer-name { translate: 0 7px; opacity: .16; }
      .buyer-display .buyer-identification { translate: 0 5px; opacity: 0; }
      .buyer-display .buyer-kind { scale: .88; opacity: .2; }
    }
  }
  @keyframes buyer-arrive {
    from { opacity: .3; transform: scale(.75) rotate(-8deg); }
    55% { opacity: 1; transform: scale(1.045); }
    to { transform: scale(1); }
  }
  .settlement {padding-bottom: 16px; margin-bottom:16px; border-bottom: 1px solid var(--color-border);}
  .settlement-lines,.settlement-split {display:grid;grid-template-columns: minmax(0,1fr) auto; align-items:baseline;gap:4px 12px;font-size:13px;color:var(--color-text-muted);}
  .settlement dd {margin:0;text-align:right;font-variant-numeric:tabular-nums;}
  .settlement-lines dt:first-child {font-size:15px;font-weight:600;color:var(--color-text);}
  .split-toggle {display:inline-flex;align-items:center;gap:6px;color:inherit;font:inherit;cursor:pointer;}
  .split-toggle[aria-expanded="true"] :global(svg) {transform:rotate(180deg);}
  @media (prefers-reduced-motion:no-preference) {.split-toggle :global(svg) {transition:transform 200ms ease;}}
  .settlement-total {font:650 clamp(25px,8cqi,34px)/1.15 var(--font-display);color:var(--color-text);}
  .settlement-split {margin-top:9px;padding-inline-start:12px;border-inline-start:2px solid var(--color-border);}
  .settlement-error {font-size:13px;margin-top:8px;color:var(--color-text);}
  .sale-workflow :global(.receipts-panel) { --section-tone: var(--color-success); }
  .deal-overview, .summary-costs, .vat-breakdown {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 12px 16px;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .summary-costs { --cost-spacing: 12px; row-gap: 0; margin-block-start: 20px; padding-block-start: 20px; border-block-start: 1px solid var(--color-border); }
  .vat-breakdown { font-size: 13px; }
  .summary-costs > :is(dt, dd):nth-child(n+3), .margin-line { margin-top: var(--cost-spacing); }
  .summary-costs.reserve-margin { padding-bottom: calc(1.5em + var(--cost-spacing)); }
  .margin-line { line-height: 1.5; display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: baseline; }
  .summary-costs dt { color: var(--color-text-muted); }
  .vat-regime { display: block; margin-top: 3px; font-size: 12px; }
  .summary-costs dd { font-weight: 450; }
  .summary-trade { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; font-size: 13px; }
  .summary-trade dt { color: var(--color-text-muted); }
  .summary-trade dd { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 2px 10px; }
  .deal-overview dt {
    color: var(--color-text-muted);
  }
  .deal-overview dt:first-child { font-weight: 600; color: var(--color-text); }
  .deal-overview dd { margin: 0; font-weight: 550; }
  .sale-summary .deal-overview .num-value {
    font: 650 clamp(18px, 5.5cqi, 22px)/1.2 var(--font-display);
    font-variant-numeric: tabular-nums;
  }
  :global(.context-back:has(+ .sale-workflow)) { margin-top: 4px; }
  .sale-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 9px 16px;
    padding-block: 8px 20px;
  }
  .sale-heading :global(h1) { grid-column: 1; }
  .vehicle-identity {
    grid-area: 2 / 1;
    display: flex;
    align-items: baseline;
    gap: 4px 10px;
    flex-wrap: wrap;
    min-width: 0;
  }
  .vehicle-name {
    font: 600 clamp(20px, 1.65vw, 24px)/1.25 var(--font-sans);
    letter-spacing: -.02em;
    overflow-wrap: anywhere;
  }
  .vehicle-year, .vehicle-vin {
    color: var(--color-text-muted);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .vehicle-year { font-size: 15px; font-weight: 500; }
  @media (min-width: 621px) {
    .vehicle-year::before { content: '·'; margin-right: 10px; }
  }
  .sale-heading :global(.vehicle-plate), .sale-heading .vehicle-vin { grid-area: 1 / 2 / span 2; }
  @media (max-width: 620px) {
    .sale-heading :global(h1) { grid-column: 1 / -1; }
    .sale-heading :global(.vehicle-plate), .sale-heading .vehicle-vin { grid-area: 2 / 2; }
    .sale-heading { gap: 10px 12px; padding-block: 6px 16px; }
    .vehicle-name { font-size: 17px; }
    .vehicle-year { font-size: 13px; }
    .sale-heading .vehicle-vin { grid-area: 3 / 1 / auto / -1; overflow-wrap: anywhere; }
  }
  .sale-workflow {
    --section-tone: var(--color-text-muted);
  }
  .customer-fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .buyer-field, .customer-results { display: grid; min-width: 0; gap: 6px; }
  .buyer-picker { display: grid; min-width: 0; gap: 8px; }
  .buyer-stage { position: relative; overflow: clip; overflow-clip-margin: 3px; overflow-anchor: none; }
  .buyer-stage.has-selection .buyer-picker { position: absolute; inset: 0 0 auto; pointer-events: none; }
  .buyer-stage.has-selection .customer-option:global([data-departing]) { visibility: hidden; }
  .buyer-stage .selected-person { position: relative; z-index: 1; }
  .origin-field { min-width: 0; padding-top: 12px; margin-top: 4px; border-top: 1px solid var(--color-border); }
  .customer-search,
  .selected-person {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-2);
  }
  .customer-search {
    min-height: 46px;
  }
  .customer-search input {
    width: 100%;
    font-size: 14px;
    padding-inline: 4px;
  }
  .customer-search:focus-within {
    border-color: var(--section-tone);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--section-tone) 20%, transparent);
  }
  .customer-search.selection-needed {
    --section-tone: var(--color-red);
    border-color: var(--section-tone);
  }
  .customer-list {
    --list-padding: 4px;
    height: min(232px, calc(var(--rows-height) + 2 * var(--list-padding)));
    max-height: 232px;
    border-radius: var(--radius-btn);
    overflow-y: auto;
    scrollbar-width: thin;
    padding: var(--list-padding);
    background: var(--color-bg-2);
  }
  @media (prefers-reduced-motion: no-preference) {
    .customer-list { transition: height 200ms var(--ease-brand); }
  }
  .buyer-label, .customer-list-meta {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .buyer-label { justify-content: space-between; min-height: 21px; }
  .customer-list-meta { font-size: 12px; color: var(--color-text-muted); flex-wrap: wrap; justify-content: end; }
  .customer-list-state {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 12px;
    min-height: 58px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .search-retry, .customer-list-meta button {
    color: var(--color-text); cursor: pointer; font-weight: 550;
    text-decoration: underline; text-underline-offset: 3px;
    text-decoration-color: var(--color-border-strong);
  }
  .search-indicator { display: grid; place-items: center; position: relative; flex: none; }
  .search-feedback { flex: none; min-width: 9ch; font-size: 12px; text-align: end; color: var(--color-text-muted); }
  .buyer-loading-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding-inline: 10px;
  }
  .buyer-loading-row::before, .buyer-loading-row::after { content: ''; background: var(--color-border); }
  .buyer-loading-row::before { width: 34px; height: 34px; border-radius: 50%; }
  .buyer-loading-row::after { width: min(126px, 45%); height: 9px; border-radius: 3px; }
  @media (prefers-reduced-motion: no-preference) {
    .search-feedback.pending, .buyer-loading-row { animation: search-visible 120ms 120ms backwards; }
  }
  .search-indicator.busy::after {
    content: ''; position: absolute; inset: 0;
    border: 1.5px solid var(--color-border-strong); border-top-color: var(--color-text);
    border-radius: 50%; opacity: 0;
    animation: search-visible 120ms 300ms forwards, search-turn 850ms linear infinite;
  }
  .search-indicator.busy :global(svg) { animation: search-visible 120ms 300ms reverse forwards; }
  @keyframes search-visible { from { opacity: 0; } to { opacity: 1; } }
  @keyframes search-turn { to { transform: rotate(1turn); } }
  @media (prefers-reduced-motion: reduce) {
    .search-indicator.busy::after { animation: search-visible 0s 300ms forwards; }
    .search-indicator.busy :global(svg) { animation-duration: 0s; }
  }
  .customer-option {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 58px;
    padding: 8px 10px;
    text-align: left;
    border-radius: var(--radius-btn);
    transition: background 0.15s;
  }
  .customer-option:hover,
  .customer-option:focus-visible {
    background: color-mix(in srgb, var(--section-tone) 10%, var(--color-bg-1));
  }
  .customer-option > div,
  .selected-person > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .selected-person {
    gap: 12px;
    padding: 14px;
  }
  .change-customer {
    flex: none;
    min-height: 32px;
    padding-inline: 10px;
    border-radius: var(--radius-btn);
    cursor: pointer;
  }
  @media (hover: hover) {
    .change-customer:hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
  }
  .change-customer:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 2px;
    color: var(--color-text);
  }
  .change-customer:active {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .change-customer {
      transition: background-color 160ms ease-out, color 160ms ease-out;
    }
  }
  .trade-destination {
    scroll-margin-top: var(--crm-sticky-offset, 12px);
    display: grid;
    justify-items: start;
    gap: 4px;
  }
  .trade-choice {
    max-width: 100%;
  }
  .trade-subheading {
    margin: 0;
    font: 650 15px/1.35 var(--font-display);
    color: var(--color-text);
  }
  .trade-identification {
    padding-top: 16px;
    border-top: 1px solid var(--color-border);
  }
  .trade-valuation {
    padding: 16px;
    background: var(--color-bg-2);
    border-radius: var(--radius-card);
  }
  @media (max-width: 540px) {
    .trade-choice {
      width: 100%;
    }
    .trade-choice button {
      padding-inline: 8px;
    }
  }
  .sale-choice {
    position: relative;
    isolation: isolate;
    display: inline-grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: fit-content;
    padding: 3px;
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
    border-radius: 9px;
  }
  .sale-choice::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc(50% - 3px);
    border-radius: 6px;
    background: var(--color-red);
    pointer-events: none;
    z-index: -1;
  }
  .sale-choice:has(button:last-child[aria-checked='true'])::before {
    transform: translateX(100%);
  }
  .sale-choice button {
    min-height: 38px;
    padding: 6px 16px;
    border-radius: 6px;
    font-weight: 600;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .sale-choice button[aria-checked='true'] { color: #fff; }
  @media (prefers-reduced-motion: no-preference) {
    .sale-choice::before { transition: transform 320ms cubic-bezier(.22, .75, .2, 1); }
    .sale-choice button { transition: color 190ms ease; }
  }
  .sale-choice button:not([aria-checked='true']):hover {
    color: var(--color-text);
  }
  .sale-choice button:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 1px;
  }
  .sale-workflow :global(.panel-surface),
  .sale-fields :global(:is(input, select, button):focus-visible) {
    scroll-margin-block-start: var(--crm-sticky-offset, 12px);
  }
  /* Leave the figures in the right column readable behind the task shortcut. */
  @media (min-width: 768px) {
    :global(body:has(.sale-workflow) .qt-bubble) {
      right: 0;
      width: 38px;
      height: 48px;
      border-radius: var(--radius-card) 0 0 var(--radius-card);
    }
  }
  .sale-workflow > form {
    row-gap: 16px;
  }
  .sale-workflow :global(.panel-header) {
    padding: 12px clamp(14px, 2vw, 20px);
  }
  .trade-option,
  .selected-person,
  .sale-workflow :global(.panel-header) {
    background: linear-gradient(
      110deg,
      color-mix(in srgb, var(--section-tone, var(--color-text-muted)) 6%, var(--color-bg-2)),
      var(--color-bg-1) 72%
    );
  }
  .sale-workflow :global(.panel-icon) {
    border: 0;
    background: color-mix(
      in oklab,
      var(--section-tone, var(--color-text-muted)) 15%,
      var(--color-bg-1)
    );
    width: 32px;
    flex-basis: 32px;
    height: 32px;
    color: color-mix(in srgb, var(--section-tone, var(--color-text-muted)) 75%, var(--color-text));
  }
  .sale-workflow :global(.panel-heading-title) {
    font-size: 17px;
    letter-spacing: -0.025em;
  }
  .sale-workflow :global(.panel-meta) {
    font-size: 11px;
    letter-spacing: 0.035em;
  }
  .sale-fields :global(.panel-surface > .p-5) {
    padding: clamp(14px, 2vw, 20px);
  }
  .sale-result {
    border-block-start: 1px solid var(--color-border);
    font-variant-numeric: tabular-nums;
  }
  .sale-summary dl dd {
    text-align: right;
  }
  .customer-option {
    gap: 12px;
  }
  .customer-option > :last-child {
    margin-inline-start: auto;
    white-space: nowrap;
  }
  .person-mark {
    display: grid;
    place-items: center;
    flex: 0 0 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--color-bg-2);
    color: var(--color-text-muted);
    font: 650 15px var(--font-display);
  }
  .trade-option {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    cursor: pointer;
    scroll-margin-top: var(--crm-sticky-offset, 12px);
    transition:
      background-color 180ms ease,
      border-color 180ms ease;
  }
  .trade-option-title {
    font-weight: 650;
  }
  .trade-option .trade-check {
    order: 1;
    margin-inline-start: auto;
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    accent-color: var(--color-red);
  }
  .trade-option:has(input:checked) {
    border-color: color-mix(in srgb, var(--section-tone) 55%, var(--color-border));
  }
  .trade-fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .trade-fields {
    display: grid;
    gap: 18px;
    min-width: 0;
    padding-top: 4px;
  }
  .trade-documents {
    border: 0;
    min-width: 0;
    margin: -18px 0 0;
    padding: 0;
    overflow-anchor: none;
  }
  .trade-documents-content {
    padding-top: 18px;
  }
  .sale-workflow { --trade-clearance: clamp(56px, 8vh, 96px); }
  :global(.sale-workflow .trade-panel) {
    scroll-margin-bottom: var(--trade-clearance);
  }
  @media (min-width: 1024px) {
    .sale-workflow.trade-open { padding-block-end: var(--trade-clearance); }
  }
  @media (max-width: 767px) {
    .sale-workflow {
      --trade-clearance: calc(64px + clamp(24px, 5vh, 48px) + env(safe-area-inset-bottom, 0px));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .trade-option {
      transition: none;
    }
  }
  .sale-summary .sale-result {
    --result-tone: var(--color-text-muted);
    color: var(--result-tone);
    padding: 20px var(--sheet-inset);
    background: color-mix(in srgb, currentColor 6%, var(--color-bg-1));
  }
  .sale-summary .sale-result.profit { --result-tone: var(--color-success); }
  .sale-summary .sale-result.loss { --result-tone: var(--color-red); }
  .result-total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }
  .result-total, .result-details { color: var(--color-text); }
  .result-label {
    flex-basis: 100%;
    color: color-mix(in srgb, var(--color-text) 89%, var(--result-tone));
    font: 600 15px/1.35 var(--font-sans);
  }
  .result-share {
    flex: 1 1 0;
    font: 400 12px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .result-share b { white-space: nowrap; font-size: 13px; font-weight: 600; color: var(--color-text); }
  @media (prefers-reduced-motion: no-preference) {
    .sale-summary .sale-result { transition: color 300ms ease-out; }
    .result-label, .result-total strong { transition: color 210ms ease-out; }
  }
  .result-total strong {
    margin-inline-start: auto;
    font: 650 clamp(25px, 8.7cqi, 35px)/1.15 var(--font-display);
    white-space: nowrap;
  }
  .result-details { margin-top: 6px; font-size: 13px; }
  .result-details summary {
    width: 100%;
    justify-content: space-between;
    color: var(--color-text-muted);
    border: 0;
    background: none;
    padding: 0;
    font-weight: 500;
  }
  .result-details summary::after { display: none; }
  .result-details summary:hover { background: none; color: var(--color-text); }
  .result-details[open] summary :global(svg) { rotate: 180deg; }
  .vat-breakdown {
    margin-top: 0;
    gap: 8px;
    padding: 12px;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
  }
  .vat-breakdown dt { color: var(--color-text-muted); }
  .vat-breakdown :is(dt,dd):nth-last-child(-n+2) { font-weight: 600; color: var(--color-text); }
  .result-details.unavailable { visibility: hidden; }
  @media (prefers-reduced-motion: no-preference) {
    .result-details summary :global(svg) { transition: rotate 240ms var(--ease-brand); }
    .result-details::details-content {
      transition-duration: 200ms;
    }
    .result-details[open]::details-content {
      transition-duration: 240ms;
    }
  }
  .buyer-type-field .sale-choice { width: 100%; max-width: 290px; }
  .buyer-type-field .sale-choice button { padding-inline: 8px; min-height: 36px; }
  @container (min-width: 480px) and (max-width: 671px) {
    .sale-detail-fields .buyer-type-field, .sale-detail-fields .commission-field { grid-column: 1 / -1; }
  }
  @container (min-width: 672px) and (max-width: 719px) {
    .sale-detail-fields > :is(.buyer-type-field, label) { grid-column: span 4; }
  }
  .sale-fields {
    min-width: 0;
  }
  .sale-fields :global(.crm-number-control:has([data-compact-amount])) {
    max-width: 240px;
  }
  /* Constrain the sticky summary to the fields row, below the full-width documents. */
  .summary-column { min-width: 0; align-self: stretch; }
  @media (min-width: 1024px) {
    .sale-summary {
      position: sticky;
      top: calc(var(--crm-sticky-offset, 12px) + var(--sale-documents-height, 0px) + 12px);
      max-block-size: calc(100dvh - var(--crm-sticky-offset, 12px) - var(--sale-documents-height, 0px) - 24px);
      overflow: auto;
      border-radius: var(--radius-card);
    }
  }
  @media (max-height: 940px) {
    .sale-sheet { --sheet-inset: 18px; }
    .sheet-header, .sheet-accounts { padding-block: 14px; }
    .sale-summary .sale-result { padding-block: 18px; }
    .summary-buyer { padding-block-start: 12px; }
    .buyer-name:not(.buyer-placeholder) { font-size: 21px; }
    .settlement { padding-bottom: 12px; margin-bottom: 12px; }
    .summary-costs { --cost-spacing: 8px; margin-block-start: 12px; padding-block-start: 12px; }
    .sale-summary-actions { padding-block: 10px; }
  }
  .customer-dialog {
    width: min(700px, calc(100vw - 32px));
    max-height: calc(100svh - 40px);
    overflow: auto;
    padding: 24px;
    margin: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-elevated);
    color: var(--color-text);
    box-shadow: 0 20px 60px #0006;
  }
  .customer-dialog::backdrop {
    background: #0008;
    backdrop-filter: blur(2px);
  }
  .text-loss {
    color: color-mix(in srgb, var(--color-red) 86%, var(--color-text));
  }
  .text-profit {
    color: var(--color-success);
  }
</style>
