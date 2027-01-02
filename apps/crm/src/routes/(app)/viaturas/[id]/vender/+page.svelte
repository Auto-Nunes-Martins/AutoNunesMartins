<script lang="ts">
  import PendingDocuments from '$lib/components/vehicle/PendingDocuments.svelte';
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import SaleOpeningReceipts, {
    type DraftPayment,
  } from '$lib/components/sale/SaleOpeningReceipts.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import SaleDocuments from '$lib/components/vehicle/SaleDocuments.svelte';
  import InfoTip from '$lib/components/common/InfoTip.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import { deliveryDateError } from '@anm/types/sale';
  import { lisbonClock } from '$lib/components/task/lisbonClock';
  import { normalizeDecimal } from '$lib/forms/numericField';
  import { saleToolbarBottom } from '$lib/forms/saleToolbar';
  import { revealFeedback } from '$lib/forms/revealFeedback';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import BrandCombobox from '$lib/components/vehicle/BrandCombobox.svelte';
  import {
    tradeInCreateSchema,
    licensePlatePtSchema,
    matchBuyers,
    receiptBalance,
    openingBalanceError,
    type SaleBuyerContact,
    type SaleOrigin,
  } from '@anm/types';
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
  import SaleVehicleNotes from '$lib/components/sale/SaleVehicleNotes.svelte';
  import SaleVehiclePhoto from '$lib/components/sale/SaleVehiclePhoto.svelte';
  import type { CustomerListItem } from '$lib/server/customers';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import {
    ArrowRightLeft,
    BriefcaseBusiness,
    Wallet,
    ChevronDown,
    Search,
    Tag,
    User as UserIcon,
  } from 'lucide-svelte';
  import SaleKeyboardBalance from '$lib/components/sale/SaleKeyboardBalance.svelte';
  import SaleSections from '$lib/components/sale/SaleSections.svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import { formatLisbonDateTime } from '$lib/utils/format';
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
  let summaryColumn = $state<HTMLDivElement>();
  let totalInView = $state(false);
  let aboveSummary = $state(false);
  let balanceShortcut: HTMLButtonElement;
  // Hide only the extra readout, leaving the space it occupies unchanged.
  // Never let an expansion of the sticky area retrigger the observer.
  function watchTotal(node: HTMLElement) {
    const observer = new IntersectionObserver(
      (entries) => {
        // A reversal can queue both edges before the callback runs.
        const entry = entries.at(-1);
        const shown = !!entry && entry.intersectionRatio >= 0.9;
        if (shown && document.activeElement === balanceShortcut) {
          document.getElementById('sale-summary-title')?.focus({ preventScroll: true });
        }
        totalInView = shown;
        aboveSummary = !!entry && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 64);
      },
      { rootMargin: '-64px 0px -86px', threshold: [0, 0.9, 1] },
    );
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
  const deliveryOptions = [
    { value: 'PENDING', label: 'Pendente' },
    { value: 'SCHEDULED', label: 'Agendada' },
    { value: 'DELIVERED', label: 'Entregue' },
  ] as const;
  const deliveryStates = deliveryOptions.map((option) => option.value);
  let deliveryStatus = $state<(typeof deliveryStates)[number]>('PENDING');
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
  let discardingCustomer = $state(false);
  let customerSession = $state(0);
  let customerFormVisible = $state(false);
  async function openCustomer() {
    customerSession++;
    customerFormVisible = true;
    await tick();
    customerDialog.showModal();
    customerDialog.querySelector<HTMLInputElement>('[name="name"]')?.focus({ preventScroll: true });
  }
  async function afterCustomerClose() {
    // Keep the filled form in place while the native dialog leaves the top layer.
    const session = customerSession;
    await Promise.allSettled(customerDialog.getAnimations().map((motion) => motion.finished));
    if (customerDialog && !customerDialog.open && session === customerSession)
      customerFormVisible = false;
  }
  function closeCustomer(event?: Event) {
    const form = customerDialog.querySelector('form');
    if (form && isFormDirty(form)) {
      discardingCustomer = true;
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
  let tradePhase = $state(0);
  const tradeProgress = $derived(reducedMotion.current ? Number(hasTradeIn) : tradePhase);

  function revealFields(node: HTMLElement) {
    return slide(node, {
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280,
      easing: cubicOut,
    });
  }

  function revealCost(node: HTMLElement) {
    const motion = slide(node, { duration: prefersReducedMotion() ? 0 : 320, easing: sineInOut });
    // Keep the text out of the way until its row has room for it.
    return {
      ...motion,
      css: (t: number, u: number) =>
        motion.css!(t, u) + ';opacity:' + Math.max(0, (t - 0.55) / 0.45),
    };
  }

  let tradeScroll:
    | { from: number; distance: number; lastY: number; target: number; startProgress?: number }
    | undefined;

  function startTradeScroll(event: Event) {
    const fields = event.currentTarget as HTMLElement;
    const panel = fields.closest<HTMLElement>('.trade-panel');
    if (!panel) return;
    const viewport = window.visualViewport;
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight);
    const remainingGrowth = Math.max(
      0,
      fields.scrollHeight - fields.getBoundingClientRect().height,
    );
    const clearance = parseFloat(getComputedStyle(panel).scrollMarginBottom);
    const bounds = panel.getBoundingClientRect();
    const documents = saleForm.querySelector<HTMLElement>('.sale-documents');
    const top = documents ? documents.getBoundingClientRect().bottom + 12 : 12;
    // Keep the first field reachable when the expanded panel exceeds the viewport.
    // When the user toggles a partially occluded switch, keep it in sight
    // through the reverse animation, including the returning mobile header.
    const delta = bounds.top - top;
    const distance =
      delta < -2
        ? bounds.top - Math.max(top, saleToolbarBottom(panel) + 12)
        : hasTradeIn
          ? Math.max(0, Math.min(delta, bounds.bottom + remainingGrowth + clearance - bottom))
          : 0;
    tradeScroll = undefined;
    if (Math.abs(distance) < 1) return;
    if (prefersReducedMotion()) {
      window.scrollBy({ top: distance, behavior: 'instant' });
      return;
    }
    tradeScroll = { from: scrollY, lastY: scrollY, distance, target: Number(hasTradeIn) };
  }

  function revealTradeFields(node: HTMLElement) {
    const reduced = prefersReducedMotion();
    const height = node.firstElementChild!.getBoundingClientRect().height;
    return {
      duration: reduced ? 0 : 440,
      easing: sineInOut,
      css: (progress: number) => `overflow: hidden; height: ${progress * height}px`,
      tick(progress: number) {
        // The header, balance and scroll follow the same reversible reveal.
        tradePhase = progress;
        const plan = tradeScroll;
        if (!plan || plan.target !== Number(hasTradeIn)) return;
        if (Math.abs(scrollY - plan.lastY) > 2) {
          tradeScroll = undefined;
          return;
        }
        // Use the slide's own progress, including when a partial close is reversed.
        plan.startProgress ??= progress;
        const fraction =
          progress === plan.target || plan.startProgress === plan.target
            ? 1
            : (progress - plan.startProgress) / (plan.target - plan.startProgress);
        window.scrollTo({ top: plan.from + plan.distance * fraction, behavior: 'instant' });
        plan.lastY = scrollY;
        if (progress === plan.target) tradeScroll = undefined;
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
  const tradeInName = $derived(
    [tradeInBrand.trim(), tradeInModel.trim()].filter(Boolean).join(' '),
  );
  const finalPrice = $derived(Number(normalizeDecimal(salePriceInput)));
  const hasPrice = $derived(Number.isFinite(finalPrice) && finalPrice > 0);
  let payments = $state<DraftPayment[]>([]);
  let receipts: SaleOpeningReceipts;
  let editingReceipt = $state<string | null>(null);
  let financeExpected = $state('');
  const deposit = $derived(v.reservation?.deposit ?? '0');
  const balance = $derived(
    receiptBalance(
      normalizeDecimal(salePriceInput),
      hasTradeIn ? normalizeDecimal(tradeInAllowance) : '0',
      financeExpected || null,
      [{ payer: 'CUSTOMER', amount: deposit }, ...payments],
    ),
  );
  const balanceKnown = $derived(hasPrice && (!hasTradeIn || tradeInAllowance !== ''));
  const balanceError = $derived(balanceKnown ? openingBalanceError(balance) : null);
  const canAddReceipt = $derived(
    payments.length < 100 && !balanceError && (!balanceKnown || balance.remaining > 0),
  );
  const balanceLabel = $derived(
    !balanceKnown || balanceError
      ? 'Saldo'
      : balance.remaining > 0
        ? 'Por receber'
        : balance.remaining < 0
          ? 'A devolver'
          : 'Liquidado',
  );
  const balanceText = $derived(
    !balanceKnown
      ? 'Por apurar'
      : balanceError
        ? 'Rever valores'
        : formatEUR(Math.abs(balance.remaining) / 100),
  );
  const shortcutBalance = $derived(
    !hasPrice ? 'Indicar preço' : hasTradeIn && !tradeInAllowance ? 'Indicar retoma' : balanceText,
  );
  const canSplit = $derived(balanceKnown && !balanceError && (balance.lenderRemaining ?? 0) > 0);
  let splitHidden = $state(false);
  let analysisOpen = $state(false);
  const knownSettlement = $derived(balanceKnown && !balanceError && balance.remaining >= 0);
  const sharePaid = $derived(
    knownSettlement ? Math.max(0, Math.min(100, balance.paid / finalPrice)) : 0,
  );
  const shareTrade = $derived(
    knownSettlement ? Math.max(0, Math.min(100, 100 - balance.net / finalPrice)) : 0,
  );
  $effect(() => {
    if (!canSplit) splitHidden = false;
  });
  function focusMissingSaleField() {
    if (!customerId) promptCustomer = true;
    const field = saleForm.querySelector<HTMLInputElement>(
      customerId ? '[name="salePrice"]' : '[data-error-field="customerId"]',
    );
    if (field) void revealFeedback(field);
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
    const remainingGrowth =
      content.getBoundingClientRect().height - panel.getBoundingClientRect().height;
    const bottom = card.getBoundingClientRect().bottom + remainingGrowth;
    const clearance = parseFloat(getComputedStyle(card).scrollMarginBottom);
    const viewport = window.visualViewport;
    const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    const distance = bottom + clearance - visibleBottom;
    if (distance > 0)
      window.scrollBy({
        top: distance,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
  }
  function chooseDestination(value: typeof tradeInDisposition) {
    if (tradeInDisposition === value) return;
    tradeInDisposition = value;
    // During negotiation, keeping the allowance in view matters more than
    // jumping to an empty checklist. Show it again if items were already marked.
    revealStockDocuments = value === 'STOCK' && Object.values(tradeInDocs).some(Boolean);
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
  const hasTradeDetails = $derived(
    !!(
      tradeInAllowance ||
      tradeInBrand ||
      tradeInModel ||
      tradeInYear ||
      tradeInFuel ||
      tradeInMileage ||
      tradeInPlate ||
      tradeInVin ||
      tradeInNotes ||
      Object.values(tradeInDocs).some(Boolean)
    ),
  );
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
  // The trade-in affects settlement, not profit. Keep the estimate visible
  // while the draft is incomplete and reserve the colour cue for review.
  const highlightResult = $derived(!!customerId && balanceKnown && !balanceError);
  const resultLabel = $derived.by(() => {
    if (!hasPrice) return 'Resultado por apurar';
    if (estimatedProfit > 0) return 'Lucro estimado do stand';
    if (estimatedProfit < 0) return 'Prejuízo estimado do stand';
    return 'Sem lucro nem prejuízo';
  });
  const showMargin = $derived(
    hasPrice && (Number(figures.vat) > 0 || Number(figures.commission) > 0),
  );

  const displayedPrice = $derived(hasPrice ? formatEUR(finalPrice) : 'Por indicar');
  const displayedResult = $derived(hasPrice ? formatEUR(figures.profit) : '—');
  const percent = new Intl.NumberFormat('pt-PT', {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const resultShare = $derived.by(() => {
    if (!hasPrice) return '';
    const share = estimatedProfit / finalPrice;
    // Keep a one-cent result distinct from breaking even.
    if (share !== 0 && Math.abs(share) < 0.00005) return share > 0 ? '< 0,01%' : '> −0,01%';
    return percent.format(share);
  });

  let readNotes = $state(false);
  let headingBox = $state<readonly ResizeObserverSize[]>();
  const identityHeight = $derived(headingBox?.[0]?.blockSize ?? 0);
  let sections: SaleSections;
  let deliveryDate = $state<string | null>('');
  const chosenFromRequest = $derived(
    !!data.opportunityContext &&
      !!selectedCustomer &&
      customerId === data.suggestedCustomerId &&
      !v.reservation,
  );
  const reservationWithoutRecord = $derived(v.status === 'RESERVED' && !v.reservation);
  const compactIdentity = $derived(
    [v.brand + ' ' + v.model, v.licensePlate ?? v.vin].filter(Boolean).join(' · '),
  );
  const stops = $derived([
    ...(vehicleNotes
      ? [
          {
            id: 'sale-notes-title',
            title: 'Notas da viatura',
            value: readNotes ? 'Leitura confirmada' : 'Confirmar a leitura',
            issue: !readNotes,
          },
        ]
      : []),
    {
      id: 'sale-buyer',
      title: 'Comprador',
      value: selectedCustomer?.name || 'Escolher cliente',
      issue: !selectedCustomer,
    },
    { id: 'sale-conditions-title', title: 'Preço', value: displayedPrice, issue: !hasPrice },
    {
      id: 'sale-delivery-title',
      title: 'Entrega',
      value: [
        deliveryOptions.find((o) => o.value === deliveryStatus)?.label,
        deliveryDate?.split('-').reverse().join('/'),
      ]
        .filter(Boolean)
        .join(' · '),
    },
    {
      id: 'sale-trade',
      title: 'Retoma',
      value: !hasTradeIn
        ? 'Sem retoma'
        : tradeInAllowance
          ? formatEUR(normalizeDecimal(tradeInAllowance))
          : 'Indicar o valor da retoma',
      issue: hasTradeIn && !tradeInAllowance,
    },
    {
      id: 'sale-payments',
      title: 'Recebimentos',
      value: editingReceipt
        ? 'Rever recebimento'
        : balanceError
          ? 'Rever valores'
          : balance.paid
            ? formatEUR(balance.paid / 100) + ' recebidos'
            : 'Sem pagamentos registados',
      issue: !!balanceError || !!editingReceipt,
    },
    {
      id: 'sale-summary-title',
      title: 'Resumo da venda',
      value: balanceLabel + ' · ' + balanceText,
    },
  ]);

  let now = $state(Date.now());
  const offer = $derived(v.offer && Date.parse(v.offer.validUntil) > now ? v.offer : null);
  const atOffer = $derived(!!offer && finalPrice === Number(offer.price));
  $effect(() => {
    if (!offer) return;
    const timeout = setTimeout(
      () => (now = Date.now()),
      Math.min(Math.max(0, Date.parse(offer.validUntil) - Date.now() + 40), 2147483647),
    );
    return () => clearTimeout(timeout);
  });
  async function applyOffer() {
    now = Date.now();
    if (!offer) {
      toast.error('O prazo da campanha terminou. Confirme o preço com o cliente.');
      return;
    }
    salePriceInput = offer.price;
    await tick();
    saleForm?.dispatchEvent(new Event('change', { bubbles: true }));
  }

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
        const content =
          slot.querySelector<HTMLElement>('.buyer-measure') ?? slot.firstElementChild!;
        const to = content.getBoundingClientRect().height;
        // Keep the smaller identity on screen while the available space changes.
        // The larger identity only appears when every line and the NIF already fit.
        if (to <= from) await showBuyer();
        if (!current) return;
        if (Math.abs(to - from) > 0.5) {
          resize = slot.animate([{ height: from + 'px' }, { height: to + 'px' }], {
            duration: 240,
            easing: 'ease-in-out',
            fill: 'both',
          });
          await resize.finished.catch(() => {});
        }
        if (!current) return;
        await showBuyer();
        if (!current) return;
        slot.style.height = '';
        resize?.cancel();
        resize = undefined;
      });
      return () => {
        current = false;
      };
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
        card.animate(
          [
            {
              transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
              width: from.width + 'px',
              padding: getComputedStyle(row).padding,
              minHeight: from.height + 'px',
              borderColor: 'transparent',
            },
            {
              transform: 'none',
              width: to.width + 'px',
              padding: getComputedStyle(card).padding,
              minHeight: to.height + 'px',
            },
          ],
          buyerMotion,
        );
        // Keep the selected row visible while it settles into the customer card.
        card.animate(
          [
            { boxShadow: 'inset 0 0 0 80px transparent' },
            {
              boxShadow: 'inset 0 0 0 80px color-mix(in srgb, var(--color-text) 7%, transparent)',
              offset: 0.36,
            },
            { boxShadow: 'inset 0 0 0 80px transparent' },
          ],
          { duration: 580, easing: 'ease-out' },
        );
        card
          .querySelector('.change-customer')
          ?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], buyerMotion);
        card
          .querySelector('.selected-person-name')
          ?.animate([{ fontSize: '14px' }, { fontSize: '16px' }], buyerMotion);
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
      group
        .querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')
        ?.focus({ preventScroll: true }),
    );
  }
</script>

<svelte:head>
  <title>Registar venda · {v.brand} {v.model}</title>
</svelte:head>

<section
  data-edit-tone={saleTone}
  class="list-frame sale-workflow pt-8 pb-12"
  class:trade-open={hasTradeIn}
>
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
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(
        new Date(),
      );
      const invalidHandover = deliveryDateError(deliveryStatus, deliveryDate);
      if (invalidHandover) {
        outcome = 'error';
        showFormErrors(saleForm, { error: invalidHandover, field: 'deliveryDate' });
        saleForm.querySelector<HTMLInputElement>('[name=deliveryDate]')?.focus();
        cancel();
        return;
      }
      const invalidReceiptDate = payments.some(
        (row) =>
          row.receivedOn && (row.receivedOn > today || (saleDate && row.receivedOn > saleDate)),
      );
      const receiptError = invalidReceiptDate
        ? 'A data do recebimento não pode ser posterior à venda nem a hoje.'
        : balanceError;
      if (receiptError) {
        outcome = 'error';
        showFormErrors(saleForm, { error: receiptError });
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
            toast.success('Venda registada.', {
              duration: 2100,
              classes: { toast: 'sale-registered' },
            });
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
              if (vehicleNotes !== result.data.currentVehicleNotes) readNotes = false;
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
    <SaleKeyboardBalance
      label={balanceLabel}
      amount={shortcutBalance}
      {resultLabel}
      result={displayedResult}
    />
    <input type="hidden" name="vehicleId" value={v.id} />
    {#if v.reservation}<input type="hidden" name="reservationId" value={v.reservation.id} />{/if}
    <input type="hidden" name="customerId" value={customerId} />
    <input type="hidden" name="buyerType" value={buyerType} />
    <!-- Trade-in toggle + disposition travel as hidden inputs so the action
         can branch on a single boolean string. When `hasTradeIn === 'true'`
         the action collects the remaining `tradeIn.*` named fields. -->
    <input type="hidden" name="hasTradeIn" value={hasTradeIn ? 'true' : 'false'} />
    <input type="hidden" name="tradeIn.disposition" value={tradeInDisposition} />

    <div class="sale-documents" style:--heading-height={identityHeight + 'px'}>
      <SaleDocuments scope="draft" id={v.id} summary={summaryColumn} withCover={!!data.coverPhoto}>
        {#snippet identity()}
          <header
            bind:borderBoxSize={headingBox}
            class="sale-heading"
            class:with-photo={!!data.coverPhoto}
          >
            {#if data.coverPhoto}
              <div class="cover-slot">
                <div class="vehicle-cover">
                  <SaleVehiclePhoto
                    cover={data.coverPhoto}
                    framing={v.galleryFraming}
                    brand={v.brand}
                    model={v.model}
                    year={v.year}
                  />
                </div>
              </div>
            {/if}
            <div class="vehicle-identity">
              <h1 id="sale-title" tabindex="-1">Registar venda</h1>
              <p class="vehicle-name">{v.brand} {v.model}</p>
              <div class="registration">
                {#if v.licensePlate}<VehiclePlate plate={v.licensePlate} />
                {:else if v.vin}<span class="vehicle-vin">VIN {v.vin}</span>{/if}
                {#if v.year}<span class="model-year">{v.year}</span>{/if}
              </div>
            </div>
          </header>
        {/snippet}
        {#snippet steps(compact)}
          <SaleSections bind:this={sections} {compact} car={compactIdentity} {stops} />
        {/snippet}
      </SaleDocuments>
      <div
        class="pocket-balance"
        class:visible={!!customerId}
        class:settled={totalInView}
        inert={!customerId || totalInView}
      >
        <div>
          <button
            bind:this={balanceShortcut}
            type="button"
            aria-controls="sale-summary-title"
            onclick={() => sections?.jump('sale-summary-title')}
          >
            <span>{balanceLabel}</span>
            <strong><SaleSummaryAmount value={shortcutBalance} /></strong>
            <span
              >Resumo <ChevronDown
                size={15}
                aria-hidden="true"
                style={aboveSummary ? 'rotate:180deg' : 'rotate:0deg'}
              /></span
            >
          </button>
        </div>
      </div>
    </div>

    <!-- LEFT: customer + sale fields -->
    <div class="sale-fields crm-form-layout crm-entry lg:col-span-8">
      {#if v.reservation}
        <div class="reservation-signal">
          <small>Reserva · {v.reservation.customer.name}</small>
          <strong>{Number(deposit) > 0 ? 'Sinal ' + formatEUR(deposit) : 'Sem sinal'}</strong>
        </div>
      {:else if reservationWithoutRecord}
        <p class="reservation-signal empty">
          Viatura reservada sem cliente ou sinal associado. Confirme os dados da reserva.
        </p>
      {/if}
      {#if vehicleNotes}
        {#key v.id + ':' + vehicleNotes}
          <SaleVehicleNotes notes={vehicleNotes} bind:reviewed={readNotes} />
        {/key}
      {/if}
      <Panel class="customer-panel" validationSection="Cliente">
        <PanelHeader
          icon={UserIcon}
          title={chosenFromRequest
            ? 'Comprador do pedido'
            : v.reservation
              ? 'Comprador da reserva'
              : 'Comprador'}
          focusTarget="sale-buyer"
          wrapTitle
          level={2}
        >
          {#snippet actions()}
            {#if !v.reservation && !selectedCustomer}<Button
                variant="outline"
                size="sm"
                hasPopup="dialog"
                onclick={openCustomer}
              >
                <BrandPlus class="h-4 w-4" />
                Novo cliente
              </Button>{/if}
          {/snippet}
        </PanelHeader>
        <div class="p-5 customer-fields">
          <div class="buyer-field">
            <div class="buyer-label">
              {#if !selectedCustomer && filteredCustomers.length && customerSearchFailed}
                <span class="customer-list-meta"
                  >Resultados locais
                  <button type="button" onclick={() => searchAttempt++}>Repetir pesquisa</button>
                </span>
              {:else if !selectedCustomer && (remoteCustomers !== null ? remoteCustomerTotal : matchingCustomers.length) > filteredCustomers.length}
                <span class="customer-list-meta"
                  >Primeiros {filteredCustomers.length} resultados</span
                >
              {/if}
            </div>
            <div
              class="buyer-stage"
              class:has-selection={!!selectedCustomer}
              bind:this={buyerStage}
            >
              {#if selectedCustomer}
                <div class="selected-person" class:from-request={chosenFromRequest}>
                  <Portrait name={selectedCustomer.name} size={38} />
                  <div class="grow">
                    <div class="selected-person-name font-display font-semibold text-[16px]">
                      {selectedCustomer.name}
                    </div>
                    <div class="selected-contacts">
                      {#if selectedCustomer.nif}<span>NIF {selectedCustomer.nif}</span>{/if}
                      {#if selectedCustomer.phone}<span>{selectedCustomer.phone}</span>{/if}
                    </div>
                  </div>
                  {#if !v.reservation}<button
                      type="button"
                      onclick={clearCustomer}
                      class="change-customer crm-field-caption"
                    >
                      Trocar
                    </button>{/if}
                </div>
              {:else}
                <div class="buyer-picker" transition:fadeBuyerList>
                  <div
                    class="customer-search"
                    class:selection-needed={promptCustomer && !customerId}
                  >
                    <span
                      class="search-indicator"
                      class:busy={searchingCustomers}
                      aria-hidden="true"
                    >
                      <Search class="h-4 w-4 text-[var(--color-text-faint)]" />
                    </span>
                    <input
                      type="search"
                      maxlength="120"
                      aria-label="Pesquisar cliente por nome, NIF, telefone ou email"
                      data-error-field="customerId"
                      placeholder="Nome, NIF ou telefone"
                      bind:value={customerSearch}
                      class="crm-search-inner min-w-0 flex-1 px-3 text-[13px] placeholder:text-[var(--color-text-faint)]"
                    />
                    {#if customerSearch.trim()}
                      <span
                        class="search-feedback"
                        role="status"
                        class:pending={searchingCustomers}
                      >
                        {#if searchingCustomers}A pesquisar…
                        {:else if filteredCustomers.length && !customerSearchFailed}
                          {@const count =
                            remoteCustomers !== null
                              ? remoteCustomerTotal
                              : matchingCustomers.length}
                          {count}
                          {count === 1 ? 'cliente' : 'clientes'}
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
                              <button
                                type="button"
                                class="search-retry"
                                onclick={() => searchAttempt++}>Tentar novamente</button
                              >
                            {:else}
                              <span role="status">Nenhum cliente encontrado.</span>
                              <Button
                                variant="primary"
                                size="sm"
                                hasPopup="dialog"
                                onclick={openCustomer}
                              >
                                <BrandPlus class="h-4 w-4" /> Criar cliente
                              </Button>
                            {/if}
                          </div>
                        {:else}
                          {#each filteredCustomers as c (c.id)}
                            <button
                              type="button"
                              onclick={(event) => pickCustomer(c.id, event.currentTarget)}
                              class="customer-option"
                            >
                              <Portrait name={c.name} size={38} />
                              <div>
                                <div class="font-display font-semibold text-[14px]">{c.name}</div>
                                <div
                                  class="mt-0.5 text-xs tabular-nums text-[var(--color-text-muted)]"
                                >
                                  {[c.nif && 'NIF ' + c.nif, c.phone].filter(Boolean).join(' · ')}
                                </div>
                              </div>
                              {#if c._count.sales}<span class="crm-field-caption">
                                  {c._count.sales}
                                  {c._count.sales === 1 ? 'compra' : 'compras'}
                                </span>{/if}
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
        <PanelHeader
          icon={Tag}
          title="Condições da venda"
          focusTarget="sale-conditions-title"
          level={2}
        />
        <div
          class="terms-group sale-detail-fields crm-field-grid"
          role="group"
          aria-labelledby="sale-conditions-title"
        >
          {#if offer}
            <div class="offer-line crm-field-full">
              <div>
                <strong>Campanha · {formatEUR(offer.price)}</strong>
                <span
                  >Até {formatLisbonDateTime(offer.validUntil)} · Preço base {formatEUR(
                    v.salePrice,
                  )}</span
                >
              </div>
              <button type="button" aria-disabled={atOffer} onclick={() => !atOffer && applyOffer()}
                >{atOffer ? 'Preço aplicado' : 'Usar preço da campanha'}</button
              >
            </div>
          {/if}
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
              placeholder="Indicar preço"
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
          <label class="commission-field flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5 flex items-center gap-2">
              Comissão de financiamento
            </span>
            <NumericInput
              name="commissionGross"
              unit="€"
              min={0}
              max={9999999999.99}
              bind:value={commissionInput}
              placeholder="Opcional"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
            <span class="mt-1.5 sale-field-help"> Valor bruto com IVA de 23%. </span>
          </label>
        </div>
        <div
          class="terms-group delivery-fields crm-field-grid"
          role="group"
          aria-labelledby="sale-delivery-title"
        >
          <h4 id="sale-delivery-title" tabindex="-1" class="crm-field-full">Entrega</h4>
          <div class="flex flex-col crm-field-8">
            <span class="sale-field-label mb-1.5">Estado da entrega</span>
            <input type="hidden" name="deliveryStatus" value={deliveryStatus} />
            <div
              class="sale-choice delivery-choice"
              role="radiogroup"
              tabindex="-1"
              aria-label="Estado da entrega"
              style:--selected={deliveryStates.indexOf(deliveryStatus)}
              onkeydown={(event) =>
                navigateRadio(
                  event,
                  deliveryStatus,
                  deliveryStates,
                  (value) => (deliveryStatus = value),
                )}
            >
              {#each deliveryOptions as option}
                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryStatus === option.value}
                  tabindex={deliveryStatus === option.value ? 0 : -1}
                  onclick={() => (deliveryStatus = option.value)}>{option.label}</button
                >
              {/each}
            </div>
          </div>
          <label class="flex flex-col crm-field-4">
            <span class="sale-field-label mb-1.5">Data da entrega</span>
            <DateInput
              name="deliveryDate"
              bind:value={deliveryDate}
              max={deliveryStatus === 'DELIVERED' ? $lisbonClock.day : undefined}
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
          </label>
          {#if deliveryStatus === 'DELIVERED' && deliveryDate && deliveryDate > $lisbonClock.day}
            <p class="crm-field-full text-[var(--color-danger)]" role="alert">
              Para dar a entrega como concluída, escolha hoje ou um dia anterior.
            </p>
          {/if}
        </div>
      </Panel>

      <!-- Trade-in is disabled by default and appears only when the customer provides a car as part of payment. The allowance is a separate acquisition and never reduces the sale VAT base. STOCK creates a Vehicle in inventory; SCRAP records the deal without adding stock. -->
      <Panel class="trade-panel" validationSection="Retoma">
        <div
          class="trade-intro"
          style:--trade-progress={tradeProgress}
          style:--icon-scale={1 + 0.16 * Math.sin(Math.PI * tradeProgress)}
          style:--prompt-row={`${Math.min(1, (1 - tradeProgress) / 0.8)}fr`}
        >
          <PanelHeader icon={ArrowRightLeft} title="Retoma" focusTarget="sale-trade" level={2}>
            {#snippet titleGroup(heading)}
              <div class="trade-heading">
                {@render heading()}
                <div class="trade-status">
                  <span class="panel-meta" aria-hidden={hasTradeIn}
                    >{hasTradeDetails && !hasTradeIn ? 'Excluída' : 'Opcional'}</span
                  >
                  <span class="trade-destinations" class:scrap={tradeInDisposition === 'SCRAP'}>
                    <span
                      class="panel-meta"
                      aria-hidden={!hasTradeIn || tradeInDisposition !== 'STOCK'}
                      >Entra no stock</span
                    >
                    <span
                      class="panel-meta"
                      aria-hidden={!hasTradeIn || tradeInDisposition !== 'SCRAP'}>Para abate</span
                    >
                  </span>
                </div>
                <div class="trade-prompt" aria-hidden={hasTradeIn}>
                  <span
                    >{hasTradeDetails && !hasTradeIn
                      ? 'Ative de novo para recuperar os dados e incluir a retoma no saldo.'
                      : 'O cliente entrega uma viatura como parte do pagamento.'}</span
                  >
                </div>
              </div>
            {/snippet}
            {#snippet actions()}
              <label class="trade-action">
                <input
                  type="checkbox"
                  bind:checked={hasTradeIn}
                  aria-label="Cliente entrega carro como retoma"
                  aria-controls={hasTradeIn ? 'trade-in-fields' : undefined}
                  class="trade-check"
                />
                <span aria-hidden="true" class="trade-switch"></span>
              </label>
            {/snippet}
          </PanelHeader>
        </div>
        <div class="trade-body">
          <fieldset class="trade-fieldset" disabled={!hasTradeIn} inert={!hasTradeIn}>
            {#if hasTradeIn}
              <div
                id="trade-in-fields"
                class="trade-fields"
                transition:revealTradeFields
                onintrostart={startTradeScroll}
                onintroend={() => (tradePhase = 1)}
                onoutrostart={startTradeScroll}
                onoutroend={() => (tradePhase = 0)}
              >
                <div class="trade-content">
                  <div class="trade-offer">
                    <div class="trade-destination" bind:this={destinationPicker}>
                      <div class="destination-heading">
                        <h4 class="trade-subheading">Destino da retoma</h4>
                        <InfoTip
                          label="Informação sobre o destino da retoma"
                          text={(tradeInDisposition === 'STOCK'
                            ? 'Entra no stock como rascunho. O preço e as fotos podem ser adicionados depois.'
                            : 'A retoma fica registada para abate, fora do stock.') +
                            ' A retoma é uma compra separada e não afeta a margem nem o IVA da venda.'}
                        />
                      </div>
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
                    </div>

                    <label class="flex flex-col allowance">
                      <span class="sale-field-label mb-1.5"> Valor da retoma </span>
                      <NumericInput
                        name="tradeIn.allowanceValue"
                        required
                        unit="€"
                        min={0}
                        bind:value={tradeInAllowance}
                        placeholder="Indicar valor"
                        class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
                        style="border-radius: var(--radius-btn);"
                      />
                      <span class="mt-1.5 sale-field-help">
                        {#if tradeInDisposition === 'STOCK'}
                          Compra em rascunho no stock.
                        {:else}
                          Para abate, fora do stock.
                        {/if}
                      </span>
                    </label>
                  </div>

                  <div class="crm-field-grid trade-identification">
                    <h4 class="trade-subheading crm-field-full">Identificação da viatura</h4>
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
                        placeholder="Indicar modelo"
                        class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors"
                        style="border-radius: var(--radius-btn);"
                      />
                    </label>
                    <label class="flex flex-col crm-field-4">
                      <span class="sale-field-label mb-1.5"> Ano </span>
                      <NumericInput
                        name="tradeIn.year"
                        required
                        group={false}
                        min={1950}
                        max={new Date().getFullYear() + 1}
                        bind:value={tradeInYear}
                        class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
                        style="border-radius: var(--radius-btn);"
                      />
                    </label>
                    <label class="flex flex-col crm-field-4">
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
                    <label class="flex flex-col crm-field-4">
                      <span class="sale-field-label mb-1.5"> Quilometragem </span>
                      <NumericInput
                        name="tradeIn.mileage"
                        required
                        unit="km"
                        max={2000000}
                        min={0}
                        bind:value={tradeInMileage}
                        class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
                        style="border-radius: var(--radius-btn);"
                      />
                    </label>
                    <label class="flex flex-col crm-field-4">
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
                    <label class="flex flex-col crm-field-full">
                      <span class="sale-field-label mb-1.5">
                        Estado, manutenção e observações
                      </span>
                      <textarea
                        name="tradeIn.notes"
                        maxlength="2000"
                        bind:value={tradeInNotes}
                        rows="3"
                        placeholder="Estado, danos visíveis, documentação em falta…"
                        class="px-3 py-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors resize-y"
                        style="border-radius: var(--radius-btn);"
                      ></textarea>
                    </label>
                  </div>
                  <fieldset
                    class="trade-documents"
                    disabled={tradeInDisposition !== 'STOCK'}
                    inert={tradeInDisposition !== 'STOCK'}
                  >
                    {#if tradeInDisposition === 'STOCK'}
                      <div
                        class="trade-documents-content"
                        transition:revealFields
                        onintrostart={showStockDocuments}
                      >
                        <div class="trade-documents-inset">
                          <div class="trade-documents-band">
                            <PendingDocuments
                              tradeIn
                              title="Documentos pendentes da retoma"
                              prefix="tradeIn.pendingDocFlags"
                              bind:flags={tradeInDocs}
                            />
                          </div>
                        </div>
                      </div>
                    {/if}
                  </fieldset>
                </div>
              </div>
            {/if}
          </fieldset>
        </div>
      </Panel>

      <Panel id="recebimentos" class="receipts-panel" validationSection="Recebimentos">
        <PanelHeader icon={Wallet} title="Recebimentos" focusTarget="sale-payments" level={2}>
          {#snippet actions()}
            <InfoTip
              label="Como funcionam os recebimentos"
              text="Acompanhe quanto falta receber do cliente e da financeira. O financiamento previsto só conta como recebido quando registar o pagamento da financeira."
              note="Adicione um sinal ou pagamento já recebido. Pode registar o restante depois da venda."
            />
          {/snippet}
        </PanelHeader>
        <SaleOpeningReceipts
          bind:this={receipts}
          bind:editing={editingReceipt}
          bind:payments
          bind:finance={financeExpected}
          {saleDate}
          {deposit}
          {balance}
          {balanceKnown}
          {balanceError}
          {balanceLabel}
          {balanceText}
          {hasTradeIn}
          {canAddReceipt}
        />
      </Panel>
    </div>

    <!-- RIGHT: live profit preview and final action remain together. -->
    <div class="summary-column lg:col-span-4" bind:this={summaryColumn}>
      <aside class="sale-summary" aria-labelledby="sale-summary-title">
        <Panel>
          <article class="sale-sheet">
            <header class="sheet-header" class:dealer-header={buyerType === 'COMERCIANTE'}>
              <div class="sheet-masthead">
                <h2 id="sale-summary-title" tabindex="-1">Resumo da venda</h2>
                {#if saleDate}
                  <time datetime={saleDate}>{saleDate.split('-').reverse().join('/')}</time>
                {/if}
              </div>
              <div class="summary-buyer">
                {#snippet identity(buyer: typeof selectedCustomer)}
                  <div class="buyer-heading" class:identified={!!buyer}>
                    <span class="buyer-monogram" aria-hidden="true">
                      {#if buyer}<Portrait name={buyer.name} size={40} priority />{:else}<UserIcon
                          size={20}
                        />{/if}
                    </span>
                    <h3 class="buyer-name" class:buyer-placeholder={!buyer}>
                      {buyer?.name || 'Cliente por selecionar'}
                    </h3>
                    <div class="buyer-meta">
                      {#if buyer?.nif}<p class="buyer-identification">NIF {buyer.nif}</p>
                      {:else}<span>{buyer ? 'NIF por indicar' : 'NIF —'}</span>{/if}
                      <div class="kind-slot">
                        {#key buyerType}
                          <span class="buyer-kind" class:merchant={buyerType === 'COMERCIANTE'}>
                            <span class="kind-mark" aria-hidden="true">
                              {#if buyerType === 'COMERCIANTE'}<BriefcaseBusiness
                                  size={14}
                                />{:else}<UserIcon size={14} />{/if}
                            </span>
                            {buyerType === 'COMERCIANTE' ? 'Comerciante' : 'Particular'}
                          </span>
                        {/key}
                      </div>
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
                    <div class="buyer-measure" aria-hidden="true" inert>
                      {@render identity(selectedCustomer)}
                    </div>
                  {/if}
                </div>
              </div>
            </header>
            <div class="sheet-accounts">
              <div class="settlement">
                <dl class="settlement-lines">
                  <dt>
                    {#if canSplit}<button
                        type="button"
                        class="split-toggle"
                        aria-expanded={!splitHidden}
                        onclick={() => (splitHidden = !splitHidden)}
                        >{balanceLabel}<ChevronDown size={14} /></button
                      >{:else}{balanceLabel}{/if}
                  </dt>
                  <dd
                    use:watchTotal
                    class="settlement-total"
                    class:placeholder={!balanceKnown || !!balanceError}
                  >
                    <SaleSummaryAmount value={balanceText} />
                  </dd>
                  <dt>{editingReceipt ? 'Com este registo' : 'Já recebido'}</dt>
                  <dd><SaleSummaryAmount value={formatEUR(balance.paid / 100)} /></dd>
                </dl>
                <div
                  class="trade-slot"
                  style:grid-template-rows={`${tradeProgress}fr`}
                  inert={!hasTradeIn}
                  aria-hidden={!hasTradeIn}
                >
                  <div>
                    <dl class="summary-trade" style:opacity={Math.max(0, tradeProgress * 2 - 1)}>
                      <dt title={tradeInName || undefined}>
                        {tradeInName ? 'Retoma · ' + tradeInName : 'Retoma'}
                      </dt>
                      <dd>
                        <SaleSummaryAmount
                          value={tradeInAllowance
                            ? formatEUR(normalizeDecimal(tradeInAllowance))
                            : 'Falta indicar o valor'}
                          subtle
                        />
                      </dd>
                    </dl>
                  </div>
                </div>
                {#if canSplit && !splitHidden}
                  <dl class="settlement-split" transition:revealFields>
                    <dt>Cliente</dt>
                    <dd>
                      <SaleSummaryAmount
                        value={formatEUR((balance.customerRemaining ?? 0) / 100)}
                      />
                    </dd>
                    <dt>Financeira</dt>
                    <dd>
                      <SaleSummaryAmount value={formatEUR((balance.lenderRemaining ?? 0) / 100)} />
                    </dd>
                  </dl>
                {/if}
                {#if balanceError}<p class="settlement-error">{balanceError}</p>{/if}
                <div
                  class="settlement-ledger"
                  aria-hidden="true"
                  class:empty={!knownSettlement || (!sharePaid && !shareTrade)}
                >
                  <span class="exchange" style:width={shareTrade + '%'}></span>
                  <span class="received" style:width={sharePaid + '%'}></span>
                </div>
              </div>
              <dl class="deal-overview">
                <dt>Preço de venda</dt>
                <dd class="num-value" class:placeholder={!hasPrice}>
                  <SaleSummaryAmount value={displayedPrice} />
                </dd>
                <dt>Preço de compra</dt>
                <dd>{formatEUR(v.purchasePrice)}</dd>
              </dl>
            </div>
            <footer
              class="sale-result"
              class:profit={highlightResult && estimatedProfit > 0}
              class:loss={highlightResult && estimatedProfit < 0}
            >
              <div class="result-total">
                <span class="result-label" role="status" aria-atomic="true">{resultLabel}</span>
                <span class="result-share">
                  {#if hasPrice}<b><SaleSummaryAmount value={resultShare} subtle /></b> da venda{:else}Indique
                    o preço de venda{/if}
                </span>
                <strong class="num-value">
                  <SaleSummaryAmount value={displayedResult} />
                </strong>
              </div>
            </footer>
            <div class="charges">
              <button
                type="button"
                class="analysis"
                aria-expanded={analysisOpen}
                onclick={() => (analysisOpen = !analysisOpen)}
              >
                Cálculo do resultado e IVA <ChevronDown size={17} aria-hidden="true" />
              </button>
              {#if analysisOpen}
                <div transition:revealFields>
                  <dl class="summary-costs">
                    <dt>Despesas sem IVA</dt>
                    <dd>{formatEUR(Number(v.expensesTotal) - Number(v.expensesVat ?? 0))}</dd>
                    {#if buyerType === 'PARTICULAR' || Number(figures.commission) > 0}
                      <div class="cost-row" class:reserved={!showMargin} transition:revealCost>
                        {#if showMargin}
                          <dt>Margem após despesas</dt>
                          <dd><SaleSummaryAmount value={formatEUR(figures.margin)} subtle /></dd>
                        {/if}
                      </div>
                    {/if}
                    {#if Number(figures.commission) > 0}
                      <div class="cost-row" transition:revealCost>
                        <dt>Comissão líquida</dt>
                        <dd>
                          + <SaleSummaryAmount value={formatEUR(figures.commission)} subtle />
                        </dd>
                      </div>
                    {/if}
                    <dt>
                      IVA da viatura
                      {#if buyerType === 'PARTICULAR'}
                        <small class="vat-regime" transition:revealCost
                          >Regime da margem · 23%</small
                        >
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
                      <summary class="crm-text-disclosure"
                        >Ver detalhe do IVA<ChevronDown size={16} aria-hidden="true" /></summary
                      >
                      <dl class="vat-breakdown">
                        <dt>IVA da viatura</dt>
                        <dd><SaleSummaryAmount value={formatEUR(figures.vat)} subtle /></dd>
                        <dt>IVA da comissão</dt>
                        <dd>
                          <SaleSummaryAmount value={formatEUR(figures.commissionVat)} subtle />
                        </dd>
                        <dt>IVA dedutível das despesas</dt>
                        <dd>− {formatEUR(v.expensesVat ?? 0)}</dd>
                        <dt>Saldo estimado de IVA</dt>
                        <dd>
                          <SaleSummaryAmount
                            value={formatEUR(
                              Number(figures.vat) +
                                figures.commissionVat -
                                Number(v.expensesVat ?? 0),
                            )}
                            subtle
                          />
                        </dd>
                      </dl>
                    </details>{/key}
                </div>
              {/if}
            </div>
            <div class="closing-car">
              <span class="closing-model">{v.brand} {v.model}</span>
              {#if v.licensePlate}
                <VehiclePlate plate={v.licensePlate} />
              {:else if v.vin}
                <span class="closing-number">VIN {v.vin}</span>
              {:else if v.year}
                <span class="closing-number">{v.year}</span>
              {/if}
            </div>
            <div class="sale-summary-actions">
              <a
                class="cancel-sale"
                href={crmPath(
                  data.opportunityContext
                    ? '/oportunidades?id=' + encodeURIComponent(data.opportunityContext.id)
                    : '/viaturas/' + v.id,
                )}>Cancelar</a
              >
              {#if editingReceipt}
                <Button variant="primary" onclick={() => receipts.openPayment()}
                  >Rever recebimento</Button
                >
              {:else if !customerId || !hasPrice}
                <Button variant="primary" onclick={focusMissingSaleField}>
                  {customerId ? 'Indicar preço de venda' : 'Selecionar cliente'}
                </Button>
              {:else}
                <Button variant="primary" type="submit" loading={submitting} disabled={submitting}>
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

<ConfirmDialog
  protectEdits
  bind:open={discardingCustomer}
  title="Descartar os dados deste cliente?"
  message="A venda continua aberta. Se descartar, perde os dados que preencheu nesta ficha de cliente."
  cancelLabel="Continuar a editar"
  confirmLabel="Descartar cliente"
  onconfirm={() => {
    discardingCustomer = false;
    customerDialog.close();
  }}
/>
<dialog
  bind:this={customerDialog}
  class="customer-dialog crm-dialog-motion"
  aria-labelledby="new-customer-title"
  aria-describedby="new-customer-description"
  oncancel={closeCustomer}
  onclose={afterCustomerClose}
>
  <div class="customer-sheet">
    <header>
      <h2 id="new-customer-title">Novo cliente</h2>
      <p id="new-customer-description">Ao guardar, o cliente fica selecionado nesta venda.</p>
    </header>
    {#if customerFormVisible}
      {#key customerSession}
        <CustomerForm
          inDialog
          action="?/createCustomer"
          submitLabel="Criar e selecionar"
          redirectOnSuccess={false}
          onsaved={customerCreated}
          oncancel={closeCustomer}
        />
      {/key}
    {/if}
  </div>
  <DialogDismiss ondismiss={() => closeCustomer()} />
</dialog>

<style>
  .sale-documents {
    grid-column: 1 / -1;
    min-width: 0;
    position: sticky;
    top: var(--crm-sticky-offset, 12px);
    z-index: 20;
    align-self: start;
    pointer-events: none;
  }
  form > :global([data-form-error-summary]) {
    grid-column: 1 / -1;
    grid-row: 1;
    min-width: 0;
  }
  .sale-fields {
    --sale-panel-inset: clamp(14px, 2vw, 22px);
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
  .sheet-masthead,
  .buyer-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .sheet-masthead h2 {
    font: 650 18px/1.35 var(--font-display);
    letter-spacing: -0.015em;
  }
  .sheet-masthead time,
  .buyer-meta {
    color: var(--color-text-muted);
    font: 400 13px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .summary-buyer {
    margin-top: 14px;
    padding-top: 16px;
    border-top: 1px solid var(--color-border);
  }
  .buyer-space {
    position: relative;
    min-height: min-content;
  }
  .buyer-measure {
    position: absolute;
    inset: 0 0 auto;
    visibility: hidden;
  }
  .sheet-accounts {
    padding: 18px var(--sheet-inset) 8px;
  }
  .sale-summary-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 16px var(--sheet-inset);
    border-top: 1px solid var(--color-border);
  }
  .cancel-sale {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--color-text-muted);
    font-size: 14px;
    text-decoration: none;
    border-radius: var(--radius-card);
  }
  .cancel-sale::before {
    content: '';
    position: absolute;
    inset: 2px -10px;
    border-radius: inherit;
    background: var(--color-interaction-hover);
    opacity: 0;
  }
  .cancel-sale:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .cancel-sale:is(:hover, :focus-visible)::before {
    opacity: 0.8;
  }
  .cancel-sale:active::before {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sheet-header {
      transition: background-color 320ms var(--ease-brand);
    }
    .cancel-sale {
      transition: color 150ms;
    }
    .cancel-sale::before {
      transition:
        opacity 150ms,
        background-color 120ms;
    }
  }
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
    letter-spacing: -0.015em;
    overflow-wrap: anywhere;
    text-wrap: pretty;
  }
  .buyer-placeholder {
    color: var(--color-text-muted);
    font-weight: 500;
    font-size: 17px;
  }
  .buyer-meta {
    gap: 5px;
    font-size: 12px;
  }
  .buyer-identification {
    margin: 0;
    letter-spacing: 0.025em;
  }
  /* The longer badge must not push the NIF to a new line on a buyer-type change. */
  .kind-slot {
    display: flex;
    min-width: 124px;
    margin-inline-start: auto;
  }
  @container (max-width: 324px) {
    .buyer-heading {
      column-gap: 9px;
    }
    .buyer-kind {
      gap: 6px;
      padding-inline-end: 7px;
    }
    .buyer-identification {
      letter-spacing: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .buyer-display .buyer-monogram {
      animation: buyer-arrive 460ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    .buyer-display .buyer-name {
      transition:
        translate 400ms var(--ease-brand),
        opacity 300ms ease-out;
    }
    .buyer-display .buyer-identification {
      transition:
        translate 360ms 70ms var(--ease-brand),
        opacity 280ms 70ms ease;
    }
    .buyer-display .buyer-kind {
      transition:
        scale 400ms cubic-bezier(0.18, 0.95, 0.25, 1.25),
        opacity 240ms ease-out;
      transform-origin: right center;
    }
    @starting-style {
      .buyer-display .buyer-name {
        translate: 0 7px;
        opacity: 0.16;
      }
      .buyer-display .buyer-identification {
        translate: 0 1px;
        opacity: 0;
      }
      .buyer-display .buyer-kind {
        scale: 0.88;
        opacity: 0.2;
      }
    }
  }
  @keyframes buyer-arrive {
    from {
      opacity: 0.3;
      transform: scale(0.75) rotate(-8deg);
    }
    55% {
      opacity: 1;
      transform: scale(1.045);
    }
    to {
      transform: scale(1);
    }
  }
  .settlement {
    padding-bottom: 16px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--color-border);
  }
  .settlement-lines,
  .settlement-split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 4px 12px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .settlement dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .settlement-lines dt:first-child {
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text);
  }
  .split-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .split-toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  @media (prefers-reduced-motion: no-preference) {
    .split-toggle :global(svg) {
      transition: transform 200ms ease;
    }
  }
  /* Keep the same line box as an amount when a value is still missing. */
  .settlement-total {
    --amount-size: clamp(23px, 7.85cqi, 35px);
    font: 650 var(--amount-size)/calc(var(--amount-size) * 1.15) var(--font-display);
    color: var(--color-text);
  }
  .settlement-lines > :nth-child(-n + 2),
  .deal-overview > :nth-child(-n + 2) {
    align-self: center;
  }
  .settlement-split {
    margin-top: 9px;
    padding-inline-start: 12px;
    border-inline-start: 2px solid var(--color-border);
  }
  .settlement-error {
    font-size: 13px;
    margin-top: 8px;
    color: var(--color-text);
  }
  .sale-workflow :global(.receipts-panel) {
    --section-tone: var(--color-success);
    margin-block-start: 24px;
  }
  .deal-overview,
  .summary-costs,
  .vat-breakdown {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 12px 16px;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .summary-costs {
    --cost-spacing: 12px;
    row-gap: 0;
    margin-block-start: 20px;
    padding-block-start: 20px;
    border-block-start: 1px solid var(--color-border);
  }
  .vat-breakdown {
    font-size: 13px;
  }
  .summary-costs > :nth-child(n + 3) {
    margin-top: var(--cost-spacing);
  }
  /* The longer "Sem cobrança" must not rewrap the margin or commission above it. */
  .cost-row {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 12px;
    align-items: baseline;
    line-height: 1.5;
  }
  /* Keep the result still as a price crosses the margin threshold. */
  .cost-row.reserved {
    order: 1;
    height: 1.5em;
  }
  .summary-costs dt {
    color: var(--color-text-muted);
  }
  .vat-regime {
    display: block;
    margin-top: 3px;
    font-size: 12px;
  }
  .summary-costs dd {
    font-weight: 450;
  }
  /* Keep the buyer header fixed. The allowance follows payments on the same timeline as the form. */
  .trade-slot {
    display: grid;
  }
  .trade-slot > div {
    min-height: 0;
    overflow: hidden;
  }
  .summary-trade {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 12px;
    padding-top: 4px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .summary-trade dt {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .deal-overview dt {
    color: var(--color-text-muted);
  }
  .deal-overview dt:first-child {
    font-weight: 600;
    color: var(--color-text);
  }
  .deal-overview dd {
    margin: 0;
    font-weight: 550;
  }
  .sale-summary .deal-overview .num-value {
    --amount-size: clamp(18px, 5.5cqi, 22px);
    font: 650 var(--amount-size)/calc(var(--amount-size) * 1.2) var(--font-display);
    font-variant-numeric: tabular-nums;
  }
  .sale-summary .settlement-total.placeholder,
  .sale-summary .deal-overview .num-value.placeholder {
    color: var(--color-text-muted);
    font-family: var(--font-sans);
    font-size: 14px;
    font-weight: 500;
    letter-spacing: normal;
  }
  @media (prefers-reduced-motion: no-preference) {
    .settlement-total.placeholder,
    .deal-overview .placeholder {
      animation: pending-value-in 190ms ease-out;
    }
  }
  @keyframes pending-value-in {
    from {
      opacity: 0.5;
    }
    to {
      opacity: 1;
    }
  }
  .sale-workflow {
    --section-tone: var(--brand-text);
    --sale-gap: clamp(16px, 1.8vw, 25px);
    padding-block-start: 18px;
  }
  .sale-workflow > form {
    column-gap: var(--sale-gap);
  }
  .sale-heading {
    display: flex;
    align-items: center;
    gap: clamp(14px, 1.65vw, 24px);
    padding-bottom: 16px;
  }
  .sale-heading h1 {
    font: 735 clamp(27px, 2.4vw, 36px)/1.14 var(--font-display);
    letter-spacing: -0.03em;
  }
  .cover-slot {
    flex: none;
    position: relative;
    isolation: isolate;
    width: clamp(136px, 14vw, 211px);
    aspect-ratio: 1.75;
  }
  .vehicle-cover {
    position: absolute;
    inset: 0 auto auto 0;
    width: 100%;
    height: 100%;
    border-radius: 20px;
    overflow: clip;
    pointer-events: auto;
    background: var(--color-bg-2);
  }
  .vehicle-identity {
    display: grid;
    align-items: center;
    justify-items: start;
    gap: 7px 18px;
    grid-template-columns: minmax(0, auto) minmax(0, 1fr);
  }
  .vehicle-identity h1 {
    grid-column: 1/-1;
  }
  .vehicle-name {
    font: 625 18px/1.35 var(--font-sans);
    overflow-wrap: anywhere;
  }
  .model-year,
  .vehicle-vin {
    font-weight: 525;
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }
  .reservation-signal {
    width: 100%;
    display: grid;
    gap: 3px;
    padding: 12px 16px;
    background: var(--color-bg-1);
    color: var(--color-text);
    border-radius: 18px;
    font: 625 17px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .reservation-signal small {
    color: var(--color-text-muted);
    font: 560 14px/1.42 var(--font-sans);
  }
  .reservation-signal.empty {
    font-size: 14px;
    color: var(--color-warning);
  }
  @media (max-width: 1023px) {
    .sale-heading {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px 15px;
    }
    .sale-heading.with-photo {
      grid-template-columns: clamp(100px, 29vw, 164px) minmax(0, 1fr);
    }
    .vehicle-identity {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 5px;
    }
    .cover-slot {
      width: 100%;
      height: 100%;
      max-height: 107px;
      aspect-ratio: 1.2;
    }
    .sale-heading h1 {
      font-size: clamp(21px, 5.55vw, 28px);
      line-height: 1.16;
    }
    .vehicle-name,
    .vehicle-vin {
      font-size: 14px;
    }
    .reservation-signal {
      grid-column: 1/-1;
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      justify-content: space-between;
      margin: 0;
      font-size: 15px;
      max-width: none;
    }
  }
  @media (max-width: 359px) {
    .sale-heading.with-photo {
      grid-template-columns: 90px minmax(0, 1fr);
      gap: 10px 12px;
    }
    .sale-heading .vehicle-cover {
      border-radius: 16px;
    }
    .sale-heading h1 {
      font-size: 20px;
    }
  }
  .customer-fields {
    --customer-space: clamp(20px, 3.5cqw, 24px);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding-block: var(--customer-space);
    gap: var(--customer-space);
  }
  .buyer-field,
  .buyer-picker {
    display: grid;
    min-width: 0;
    gap: 14px;
  }
  .customer-results {
    min-width: 0;
  }
  .buyer-stage {
    position: relative;
    overflow: clip;
    overflow-clip-margin: 3px;
    overflow-anchor: none;
  }
  .buyer-stage.has-selection .buyer-picker {
    position: absolute;
    inset: 0 0 auto;
    pointer-events: none;
  }
  .buyer-stage.has-selection .customer-option:global([data-departing]) {
    visibility: hidden;
  }
  .buyer-stage .selected-person {
    position: relative;
    z-index: 1;
  }
  .origin-field {
    container-type: inline-size;
    min-width: 0;
    padding-top: 2px;
  }
  .origin-field :global(.sale-opportunity .picker-row) {
    align-items: center;
    gap: 8px;
  }
  .origin-field :global(.sale-opportunity .picker-row > span:first-child) {
    font: var(--crm-field-label-font);
    color: var(--crm-field-label-color);
  }
  @container (min-width: 590px) {
    .origin-field :global(.sale-opportunity .picker-row) {
      grid-template-columns: minmax(148px, 31%) minmax(0, 1fr);
    }
    .origin-field :global(.sale-opportunity .picker-row .crm-field-error) {
      grid-column: 2;
    }
  }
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
    min-height: 44px;
    border-radius: var(--crm-field-radius);
    border-color: var(--crm-field-edge);
  }
  .customer-search input {
    width: 100%;
    font-size: 14px;
    padding-inline: 4px;
  }
  .customer-search:focus-within {
    border-color: var(--color-text-muted);
    box-shadow: var(--crm-field-ring);
  }
  .customer-search.selection-needed {
    border-color: var(--color-red);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-red) 12%, transparent);
    transition-property: box-shadow;
  }
  .customer-list {
    --list-padding: 4px;
    height: min(264px, calc(var(--rows-height) + 2 * var(--list-padding)));
    max-height: 264px;
    border-radius: var(--radius-btn);
    overflow-y: auto;
    scrollbar-width: thin;
    padding: var(--list-padding);
    background: var(--color-bg-2);
  }
  @media (prefers-reduced-motion: no-preference) {
    .customer-list {
      transition: height 200ms var(--ease-brand);
    }
  }
  .buyer-label,
  .customer-list-meta {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .buyer-label {
    justify-content: space-between;
    flex-wrap: wrap;
    min-height: 21px;
  }
  .customer-list-meta {
    font-size: 12px;
    color: var(--color-text-muted);
    flex-wrap: wrap;
    justify-content: end;
  }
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
  .search-retry,
  .customer-list-meta button {
    color: var(--color-text);
    cursor: pointer;
    font-weight: 550;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-color: var(--color-border-strong);
  }
  .search-indicator {
    display: grid;
    place-items: center;
    position: relative;
    flex: none;
  }
  .search-feedback {
    flex: none;
    min-width: 9ch;
    font-size: 12px;
    text-align: end;
    color: var(--color-text-muted);
  }
  .buyer-loading-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding-inline: 10px;
  }
  .buyer-loading-row::before,
  .buyer-loading-row::after {
    content: '';
    background: var(--color-border);
  }
  .buyer-loading-row::before {
    width: 34px;
    height: 34px;
    border-radius: 50%;
  }
  .buyer-loading-row::after {
    width: min(126px, 45%);
    height: 9px;
    border-radius: 3px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .search-feedback.pending,
    .buyer-loading-row {
      animation: search-visible 120ms 120ms backwards;
    }
  }
  .search-indicator.busy::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 1.5px solid var(--color-border-strong);
    border-top-color: var(--color-text);
    border-radius: 50%;
    opacity: 0;
    animation:
      search-visible 120ms 300ms forwards,
      search-turn 850ms linear infinite;
  }
  .search-indicator.busy :global(svg) {
    animation: search-visible 120ms 300ms reverse forwards;
  }
  @keyframes search-visible {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes search-turn {
    to {
      transform: rotate(1turn);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .search-indicator.busy::after {
      animation: search-visible 0s 300ms forwards;
    }
    .search-indicator.busy :global(svg) {
      animation-duration: 0s;
    }
  }
  .customer-option {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 64px;
    padding: 10px 12px;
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
    padding: 16px;
  }
  .change-customer {
    flex: none;
    min-height: 36px;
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
      transition:
        background-color 160ms ease-out,
        color 160ms ease-out;
    }
  }
  .trade-offer {
    min-width: 0;
    display: grid;
    gap: 16px;
  }
  .trade-offer .allowance {
    min-width: 0;
  }
  .trade-offer .allowance :global(input) {
    font: 555 20px/1.3 var(--font-numeric) !important;
    font-variant-numeric: tabular-nums !important;
  }
  .trade-offer .allowance .sale-field-help {
    font-size: 12px;
  }
  .trade-offer .allowance :global(input::placeholder) {
    font: 520 15px/1.35 var(--font-sans);
  }
  @container (max-width: 324px) {
    .sale-choice.trade-choice button {
      padding-inline: 3px;
    }
  }
  @container (min-width: 580px) {
    .trade-offer {
      grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
      align-items: start;
      gap: 18px;
    }
    .trade-offer .trade-destination {
      align-content: start;
      gap: 6px;
    }
    .trade-offer .trade-destination .destination-heading {
      height: 21px;
    }
    .trade-offer .allowance .sale-field-label {
      min-height: 21px;
    }
    .trade-offer .trade-choice {
      width: 100%;
      min-height: var(--crm-field-height);
    }
    .trade-offer .trade-choice button {
      padding-inline: 5px;
    }
    .trade-offer .trade-choice {
      margin-block-end: 0;
    }
  }
  .trade-destination {
    scroll-margin-top: var(--crm-sticky-offset, 12px);
    display: grid;
    justify-items: start;
    gap: 12px;
  }
  .destination-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    gap: 12px;
  }
  .trade-choice {
    max-width: 100%;
  }

  .trade-subheading,
  .terms-group h4 {
    margin: 0;
    font: 600 14px/1.35 var(--font-sans);
    color: var(--color-text);
  }
  .commission-field .sale-field-help {
    font-size: 12px;
  }
  .trade-identification,
  .trade-valuation {
    padding-top: var(--trade-group-space);
    border-top: 1px solid var(--color-border);
  }
  .trade-identification,
  .trade-valuation {
    gap: 18px;
  }
  @container (min-width: 480px) and (max-width: 719px) {
    .trade-identification > label:last-child {
      grid-column: 1 / -1;
    }
  }
  @container (max-width: 479px) {
    .trade-identification,
    .trade-valuation {
      gap: 16px;
    }
    .sale-choice.trade-choice {
      width: 100%;
    }
    .sale-choice.trade-choice button {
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
    background: var(--color-control);
    border: 0;
    border-radius: var(--crm-field-radius);
  }
  .sale-choice::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc(50% - 3px);
    border-radius: calc(var(--crm-field-radius) - 3px);
    background: var(--color-bg-1);
    box-shadow: 0 1px 5px #0000000e;
    pointer-events: none;
    z-index: -1;
  }
  .sale-choice:not(.delivery-choice):has(button:last-child[aria-checked='true'])::before {
    transform: translateX(100%);
  }
  .delivery-choice {
    width: 100%;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .delivery-choice::before {
    width: calc((100% - 6px) / 3);
    transform: translateX(calc(var(--selected) * 100%));
  }
  .sale-choice.delivery-choice button {
    padding-inline: 2px;
    min-height: 44px;
  }
  @container (max-width: 559px) {
    .delivery-fields > * {
      grid-column: 1 / -1;
    }
  }
  @container (min-width: 560px) {
    .delivery-fields > div {
      grid-column: span 8;
    }
    .delivery-fields > label {
      grid-column: span 4;
    }
  }
  .sale-choice button {
    min-height: 44px;
    padding: 6px 16px;
    border-radius: calc(var(--crm-field-radius) - 3px);
    font-weight: 615;
    font-size: 13px;
    color: var(--color-text-muted);
    box-shadow: none;
  }
  .sale-choice button[aria-checked='true'] {
    color: var(--color-text);
    font-weight: 710;
  }
  .sale-choice button:global([data-crm-press]) {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sale-choice::before {
      transition: transform 320ms cubic-bezier(0.22, 0.75, 0.2, 1);
    }
    .sale-choice button {
      transition:
        color 190ms ease,
        background-color 190ms ease;
    }
  }
  .sale-choice button:not([aria-checked='true']):hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .sale-choice button:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 1px;
  }
  .sale-workflow :global(.panel-surface),
  .sale-fields :global(:is(input, select, button):focus-visible) {
    scroll-margin-block-start: var(--crm-sticky-offset, 12px);
  }
  .sale-workflow > form {
    row-gap: 16px;
    overflow-anchor: none;
  }
  .sale-workflow :global(.panel-header) {
    --header-inset: 10px;
    --header-control: 44px;
    min-height: calc(var(--header-control) + 2 * var(--header-inset));
    padding: var(--header-inset) clamp(14px, 2vw, 22px);
    background: none;
    border: 0;
  }
  .sale-workflow :global(.panel-icon) {
    color: var(--brand-text);
    background: none;
    width: 20px;
    flex-basis: 20px;
  }
  .sale-workflow :global(.panel-icon svg) {
    width: 20px;
    height: 20px;
  }
  .sale-workflow :global(.panel-heading-title) {
    font-size: clamp(17px, 1.48vw, 21px);
    letter-spacing: -0.015em;
  }
  .sale-workflow :global(.panel-meta) {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .sale-workflow :global(.panel-surface) {
    border-color: transparent;
    box-shadow: none;
  }
  .sale-fields :global(.panel-surface > .p-5) {
    --sale-panel-inset: clamp(14px, 2vw, 22px);
    padding: 0 var(--sale-panel-inset) var(--sale-panel-inset);
  }
  .sale-fields {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .sale-fields > :global(*) {
    flex: none;
  }
  .sale-fields :global(:is(.terms-panel, .trade-panel, .receipts-panel)) {
    margin: 0;
  }
  .selected-person {
    border: 0;
    background: var(--color-bg-2);
  }
  .customer-option > .crm-field-caption {
    color: var(--color-text-muted);
    font-weight: 565;
    font-size: 13px;
  }
  .sale-workflow :global(.panel-header) :global(.crm-action) {
    min-height: 44px;
  }
  .buyer-label:not(:has(> span)) {
    display: none;
  }
  .buyer-field,
  .buyer-picker {
    gap: 7px;
  }
  .customer-search {
    background: var(--color-bg-2);
    border-radius: 16px;
    min-height: 49px;
    border: 1px solid transparent;
  }
  .customer-search input {
    font-size: 16px;
  }
  .customer-search:focus-within {
    border-color: var(--brand-focus);
  }
  .customer-list {
    background: none;
    --list-padding: 0px;
    border-radius: 0;
  }
  .customer-option {
    gap: 12px;
    padding: 8px;
    min-height: 66px;
    border-radius: 15px;
  }
  .customer-option > div > :first-child {
    font: 685 15px/1.39 var(--font-sans);
  }
  .customer-option > div > :last-child,
  .selected-person .grow > :last-child {
    font: 505 13px/1.36 var(--font-sans);
  }
  .customer-option:global([data-crm-press]) {
    background: var(--brand-faint);
  }
  .customer-option:global([data-crm-press]) :global(.portrait) {
    scale: 0.91;
  }
  .change-customer {
    min-height: 44px;
    color: var(--brand-text);
    font: 680 14px/1.4 var(--font-sans);
  }
  .buyer-stage .selected-person {
    min-height: 60px;
    border-radius: 0;
    padding: 2px 0 12px;
    background: none;
    border-bottom: 1px solid var(--color-border);
  }
  .selected-person .selected-contacts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin-top: 3px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .selected-contacts span {
    white-space: nowrap;
    max-width: 100%;
  }
  .selected-person .change-customer {
    background: var(--color-control);
    min-height: 44px;
    border-radius: 23px;
    padding-inline: 14px;
    color: var(--color-text);
    font-weight: 660;
  }
  @media (hover: hover) and (pointer: fine) {
    .selected-person .change-customer:hover {
      color: var(--brand-text);
      background: var(--brand-faint);
    }
  }
  .selected-person .change-customer:global([data-crm-press]) {
    background: var(--color-interaction-active);
    color: var(--brand-text);
  }

  .customer-fields {
    --customer-space: 14px;
  }
  .offer-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
    flex-wrap: wrap;
    border-radius: 16px;
    background: var(--brand-faint);
    padding: 12px 16px;
  }
  .offer-line span {
    display: block;
    color: var(--color-text-muted);
    font: 530 13px/1.5 var(--font-sans);
  }
  .offer-line strong {
    font: 695 16px/1.46 var(--font-sans);
  }
  .offer-line button {
    color: var(--brand-text);
    min-height: 44px;
    font: 665 14px/1.4 var(--font-sans);
    border-radius: 18px;
  }
  .offer-line button:hover {
    text-decoration: underline;
  }
  .offer-line button[aria-disabled='true'] {
    color: var(--color-success);
    cursor: default;
    text-decoration: none;
  }
  @media (max-width: 520px) {
    .customer-option {
      gap: 9px;
      padding-inline: 0 6px;
    }
    .customer-option > .crm-field-caption {
      display: none;
    }
    .buyer-stage .selected-person {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 4px 10px;
      padding-bottom: 12px;
    }
    .selected-person .change-customer {
      font-size: 13px;
      padding-inline: 12px;
    }
    .selected-person .grow {
      display: contents;
    }
    .selected-person-name {
      overflow-wrap: anywhere;
    }
    .selected-person .grow > :last-child {
      grid-area: 2/1 / auto/-1;
    }
    .change-customer {
      font-size: 13px;
      padding: 0 5px;
    }
    .sale-workflow :global(.customer-panel .panel-header .panel-icon) {
      display: none;
    }
  }
  @media (max-width: 359px) {
    .sale-workflow :global(.customer-panel .panel-header) {
      gap: 6px;
    }
    .sale-workflow :global(.customer-panel .panel-header .crm-action) {
      padding: 0 10px;
      font-size: 13px;
    }
    .customer-search input {
      font-size: 15px;
    }
    .selected-person-name {
      font-size: 15px;
    }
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
  .customer-option > .crm-field-caption {
    margin-inline-start: auto;
    white-space: nowrap;
  }

  .trade-intro {
    position: relative;
    cursor: pointer;
    user-select: none;
  }
  .trade-intro :global(.panel-header) {
    padding-block: calc(var(--header-inset) + (1 - var(--trade-progress)) * 12px);
    border-color: color-mix(
      in srgb,
      var(--color-border) calc(var(--trade-progress) * 100%),
      transparent
    );
  }
  .trade-check:focus-visible + .trade-switch {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  @media (hover: hover) {
    .trade-intro:hover :global(.panel-header) {
      background-color: var(--color-interaction-hover);
    }
  }
  .trade-heading {
    display: flex;
    flex-wrap: wrap;
    column-gap: 12px;
    align-items: center;
    min-width: 0;
  }
  /* The widest label keeps the heading still during both transitions. */
  .trade-status,
  .trade-destinations {
    display: grid;
  }
  .trade-status .panel-meta {
    color: var(--color-text-muted);
    font-weight: 500;
    grid-area: 1 / 1;
  }
  .trade-destinations {
    grid-area: 1 / 1;
    opacity: clamp(0, (var(--trade-progress) - 0.4) * 2, 1);
  }
  .trade-status > .panel-meta {
    opacity: clamp(0, 1 - var(--trade-progress) * 2.5, 1);
  }
  .trade-destinations:not(.scrap) > :last-child,
  .trade-destinations.scrap > :first-child {
    opacity: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .trade-destinations .panel-meta {
      transition:
        opacity 190ms 110ms ease-out,
        translate 210ms 110ms var(--ease-brand);
    }
    .trade-destinations:not(.scrap) > :last-child,
    .trade-destinations.scrap > :first-child {
      transition:
        opacity 110ms ease-in,
        translate 120ms ease-in;
      translate: 6px 0;
    }
    .trade-destinations.scrap > :first-child {
      translate: -6px 0;
    }
  }
  .trade-heading :global([data-section-error-count]) {
    order: 1;
  }
  /* Reserve the full description height until its text has disappeared. */
  .trade-prompt {
    flex-basis: 100%;
    display: grid;
    grid-template-rows: var(--prompt-row);
    opacity: clamp(0, 1 - var(--trade-progress) * 5, 1);
    color: var(--color-text-muted);
    font: 400 13px/1.55 var(--font-sans);
    pointer-events: none;
  }
  .trade-prompt span {
    min-height: 0;
  }
  .trade-prompt span::before {
    content: '';
    display: block;
    height: 4px;
  }
  .trade-action {
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .trade-action .trade-check {
    position: absolute;
    inset: 0;
    z-index: 1;
    margin: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .trade-switch {
    width: 44px;
    height: 26px;
    border-radius: 20px;
    padding: 3px;
    background: var(--color-text-muted);
    display: flex;
  }
  .trade-switch::after {
    content: '';
    width: 20px;
    border-radius: 20px;
    background: var(--color-bg-1);
  }
  .trade-check:checked + .trade-switch {
    background: var(--action);
  }
  .trade-check:checked + .trade-switch::after {
    translate: 18px 0;
    background: var(--action-ink);
  }
  .trade-check:global([data-crm-press]) + .trade-switch::after,
  .trade-check:active + .trade-switch::after {
    width: 24px;
  }
  .trade-check:checked:global([data-crm-press]) + .trade-switch::after,
  .trade-check:checked:active + .trade-switch::after {
    translate: 14px 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .trade-switch {
      transition: background 0.19s ease-out;
    }
    .trade-switch::after {
      transition:
        background 0.19s ease-out,
        translate 0.22s var(--ease-brand),
        width 0.12s;
    }
  }
  @media (forced-colors: active) {
    .trade-switch {
      display: none;
    }
    .trade-action .trade-check {
      position: static;
      opacity: 1;
      width: 18px;
      height: 18px;
    }
  }
  .trade-body {
    --sale-panel-inset: clamp(14px, 2vw, 20px);
  }
  @media (prefers-reduced-motion: no-preference) {
    .trade-intro :global(.panel-icon svg) {
      transform-origin: center;
      transform: rotate(calc(var(--trade-progress) * 180deg)) scale(var(--icon-scale));
    }
  }
  .trade-fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .trade-content {
    --trade-group-space: clamp(20px, 3.5cqw, 26px);
    display: grid;
    gap: var(--trade-group-space);
    min-width: 0;
    padding: var(--sale-panel-inset);
  }
  .trade-documents {
    border: 0;
    min-width: 0;
    margin: calc(-1 * var(--trade-group-space)) calc(-1 * var(--sale-panel-inset)) 0;
    padding: 0;
    overflow-anchor: none;
  }
  .trade-documents-inset {
    padding-top: var(--trade-group-space);
  }
  .trade-documents-band {
    container-type: inline-size;
    border-top: 1px solid var(--color-border);
    padding: var(--sale-panel-inset) var(--sale-panel-inset) 0;
    background: linear-gradient(var(--color-bg-2), transparent 136px);
  }
  .trade-documents-band :global(.document-checklist legend) {
    font: 600 14px/1.45 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 68%, var(--color-text-muted));
  }
  /* Keep the four standard controls in pairs when only three would fit. */
  @container (min-width: 560px) and (width < 750px) {
    .trade-documents-band :global(.document-options) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .sale-workflow {
    --trade-clearance: clamp(56px, 8vh, 96px);
  }
  :global(.sale-workflow .trade-panel) {
    margin-block-end: 0;
    scroll-margin-bottom: var(--trade-clearance);
  }
  @media (min-width: 1024px) {
    .sale-workflow.trade-open {
      padding-block-end: var(--trade-clearance);
    }
  }
  @media (max-width: 767px) {
    .sale-workflow {
      --trade-clearance: calc(64px + clamp(24px, 5vh, 48px) + env(safe-area-inset-bottom, 0px));
    }
  }
  .sale-summary .sale-result {
    --result-tone: var(--color-text-muted);
    color: var(--result-tone);
    padding: 20px var(--sheet-inset);
    background: color-mix(in srgb, currentColor 4%, var(--color-bg-1));
  }
  .sale-summary .sale-result.profit {
    --result-tone: var(--color-success);
  }
  .sale-summary .sale-result.loss {
    --result-tone: var(--color-danger);
  }
  .result-total {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
  }
  .result-total,
  .result-details {
    color: var(--color-text);
  }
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
  .result-share b {
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sale-summary .sale-result {
      transition: color 300ms ease-out;
    }
    .result-label,
    .result-total strong {
      transition: color 210ms ease-out;
    }
  }
  .result-total strong {
    margin-inline-start: auto;
    font: 600 clamp(22px, 7cqi, 30px)/1.2 var(--font-display);
    white-space: nowrap;
  }
  .loss .result-total strong {
    color: var(--color-danger);
  }
  .profit .result-total strong {
    color: var(--color-success);
  }
  .result-details {
    margin-top: 6px;
    font-size: 13px;
  }
  .result-details summary {
    width: 100%;
    justify-content: space-between;
    color: var(--color-text-muted);
    border: 0;
    background: none;
    padding: 0;
    font-weight: 500;
  }
  .result-details summary::after {
    display: none;
  }
  .result-details summary:hover {
    background: none;
    color: var(--color-text);
  }
  .result-details[open] summary :global(svg) {
    rotate: 180deg;
  }
  .vat-breakdown {
    margin-top: 0;
    gap: 8px;
    padding: 12px;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
  }
  .vat-breakdown dt {
    color: var(--color-text-muted);
  }
  /* A zero amount and a full amount must leave the same room for the label. */
  .vat-breakdown {
    grid-template-columns: minmax(0, 1fr) minmax(9ch, max-content);
  }
  .vat-breakdown :is(dt, dd):nth-last-child(-n + 2) {
    font-weight: 600;
    color: var(--color-text);
  }
  .result-details.unavailable {
    visibility: hidden;
  }
  @media (prefers-reduced-motion: no-preference) {
    .result-details summary :global(svg) {
      transition: rotate 240ms var(--ease-brand);
    }
    .result-details::details-content {
      transition-duration: 200ms;
    }
    .result-details[open]::details-content {
      transition-duration: 240ms;
    }
  }
  .terms-group {
    margin-inline: var(--sale-panel-inset);
    padding-block: 18px;
    gap: 17px 20px;
  }
  .terms-group + .terms-group {
    border-top: 1px solid var(--color-border);
  }
  .terms-group.sale-detail-fields {
    padding-top: 2px;
  }
  .terms-group .sale-field-label {
    margin-bottom: 6px;
  }
  .terms-group label .sale-field-label {
    margin-bottom: 0;
  }
  .terms-group .sale-field-help {
    margin-block-start: 0;
  }
  .sale-fields .sale-field-label,
  .sale-fields .trade-subheading {
    font: var(--crm-field-label-font);
    letter-spacing: 0;
  }
  .sale-fields :global(:is(input, textarea, select, button, [tabindex]):focus) {
    scroll-margin-block: calc(var(--crm-sticky-offset, 12px) + 108px) 90px;
  }
  .sale-fields .trade-identification :is(input, select) {
    font-size: var(--crm-field-text-size);
  }
  .terms-group .sale-field-label :global(button) {
    align-self: center;
  }
  .sale-fields :global(input:not([type='hidden']):not([type='checkbox'])) {
    font-variant-numeric: tabular-nums;
  }
  .sale-fields :global(.crm-number-control) {
    min-height: var(--crm-field-height);
  }
  .sale-fields :global(.crm-date-control) {
    min-height: var(--crm-field-height);
  }
  @container (max-width: 479px) {
    .terms-group {
      padding-block: 20px;
      gap: 16px;
    }
  }
  .buyer-type-field .sale-choice {
    width: 100%;
  }
  .buyer-type-field .sale-choice button {
    padding-inline: 8px;
    min-height: 44px;
  }
  @container (min-width: 480px) {
    .sale-detail-fields > :is(.buyer-type-field, label) {
      grid-column: span 6;
    }
  }
  @container (min-width: 940px) {
    .sale-detail-fields > :is(.buyer-type-field, label) {
      grid-column: span 3;
    }
  }
  .sale-fields {
    min-width: 0;
  }
  /* The summary shares the live bottom edge of the document toolbar. */
  .summary-column {
    min-width: 0;
    align-self: stretch;
  }
  @media (prefers-reduced-motion: reduce) {
    .summary-column,
    .sale-summary {
      transition-property: none;
    }
  }
  @media (max-width: 1023px) {
    .summary-column {
      padding-top: var(--sale-menu-height, 0px);
      overflow-anchor: none;
    }
  }
  @media (min-width: 1024px) {
    .sale-fields {
      padding-bottom: clamp(48px, 9dvh, 112px);
      /* Keep the sticky point reachable after folding on tall displays. */
      min-block-size: calc(100dvh - 56px);
    }
    /* Include the form and main content bottom padding in the sticky track,
       so the taller toolbar never covers the summary at the end of the page. */
    .summary-column {
      margin-block-end: -6rem;
    }
    .trade-open .summary-column {
      margin-block-end: calc(-3rem - var(--trade-clearance));
    }
    .sale-summary {
      position: sticky;
      --summary-top: calc(
        var(--crm-sticky-offset, 12px) + var(--sale-documents-height, 0px) +
          var(--sale-menu-height, 0px) + 12px
      );
      top: var(--summary-top);
      max-block-size: calc(100dvh - var(--summary-top) - 12px);
      overflow: auto;
      border-radius: var(--radius-card);
    }
  }
  @media (max-height: 940px) {
    .sale-sheet {
      --sheet-inset: 18px;
    }
    .sheet-header,
    .sheet-accounts {
      padding-block: 14px;
    }
    .sale-summary .sale-result {
      padding-block: 18px;
    }
    .summary-buyer {
      padding-block-start: 12px;
    }
    .buyer-name:not(.buyer-placeholder) {
      font-size: 21px;
    }
    .settlement {
      padding-bottom: 12px;
      margin-bottom: 12px;
    }
    .summary-costs {
      --cost-spacing: 8px;
      margin-block-start: 12px;
      padding-block-start: 12px;
    }
    .sale-summary-actions {
      padding-block: 10px;
    }
  }
  .customer-dialog {
    --sheet-gutter: clamp(16px, 3vw, 26px);
    width: min(640px, calc(100vw - 24px));
    max-width: none;
    max-height: none;
    overflow: hidden;
    padding: 0;
    margin: auto;
    border: 1px solid var(--color-border-strong);
    border-radius: 12px;
    background: var(--color-bg-elevated);
    color: var(--color-text);
    box-shadow: 0 22px 80px #0007;
  }
  .customer-sheet {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 32px);
  }
  .customer-sheet header {
    padding: 20px 52px 18px var(--sheet-gutter);
    border-bottom: 1px solid var(--color-border);
    background: linear-gradient(110deg, var(--color-bg-2), transparent);
  }
  .customer-sheet h2 {
    font: 650 23px/1.2 var(--font-display);
    letter-spacing: -0.025em;
  }
  .customer-sheet p {
    margin: 5px 0 0;
    font: 400 13px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  .customer-dialog :global(.dialog-dismiss) {
    inset: 14px 14px auto auto;
  }
  :global(html:has(.customer-dialog:modal)) {
    overflow: hidden;
  }
  @media (max-height: 460px) {
    .customer-sheet header {
      padding-block: 10px;
    }
    .customer-sheet p {
      display: none;
    }
    .customer-dialog :global(.dialog-dismiss) {
      top: 6px;
    }
  }
  .customer-dialog::backdrop {
    background: #0008;
    backdrop-filter: blur(2px);
  }
  .pocket-balance {
    display: none;
  }
  @media (max-width: 1023px) {
    .sale-workflow {
      padding-top: 15px;
    }
    .pocket-balance {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      background: var(--color-bg-1);
      border-radius: 0 0 6px 6px;
    }
    .pocket-balance.visible {
      grid-template-rows: 1fr;
      opacity: 1;
      pointer-events: auto;
    }
    .pocket-balance.visible.settled {
      opacity: 0;
      pointer-events: none;
      translate: 0 -8px;
    }
    .pocket-balance > div {
      min-height: 0;
      overflow: hidden;
    }
    .pocket-balance button {
      display: flex;
      width: 100%;
      gap: 8px;
      align-items: center;
      padding: 0 10px;
      min-height: 44px;
      font: 550 12px/1.3 var(--font-sans);
      color: var(--color-text-muted);
    }
    .pocket-balance button:focus-visible {
      outline-offset: -3px;
    }
    .pocket-balance button:hover {
      background: var(--color-interaction-hover);
    }
    .pocket-balance button > span:last-child {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }
    .pocket-balance strong {
      color: var(--color-text);
      font-weight: 650;
      font-size: 14px;
      min-width: 0;
      font-variant-numeric: tabular-nums;
    }
    #sale-summary-title,
    .sale-fields :global(input:focus),
    .sale-fields :global(textarea:focus) {
      scroll-margin-top: calc(var(--crm-sticky-offset, 12px) + 128px);
    }
    @media (prefers-reduced-motion: no-preference) {
      .pocket-balance {
        transition:
          grid-template-rows 0.25s var(--ease-brand),
          opacity 0.15s,
          translate 0.2s var(--ease-brand);
      }
    }
  }
  @media (max-width: 767px) {
    :global(html[data-keyboard]) .sale-documents {
      position: relative;
      top: 0;
    }
  }
  .sheet-header,
  .settlement {
    --color-text: var(--night-text);
    --color-text-muted: var(--night-muted);
    --color-border: color-mix(in srgb, var(--night-text) 17%, transparent);
    background-color: var(--night);
    color: var(--night-text);
  }
  .sheet-header {
    padding: 17px var(--sheet-inset) 0;
    border-radius: 0;
  }
  .sheet-header.dealer-header {
    background-color: color-mix(in srgb, var(--night-plate) 35%, var(--night));
  }
  .sheet-header :global(.portrait) {
    --color-text-muted: var(--night-text);
    --color-bg-3: var(--night-plate);
  }
  .sheet-header .buyer-monogram {
    width: 40px;
    height: 40px;
  }
  .sheet-header :global(.portrait[data-tone]) {
    color: var(--night-text);
    background: var(--night-plate);
  }
  .summary-buyer {
    border-top: 0;
    padding-top: 0;
    margin-top: 12px;
  }
  .sale-workflow .sheet-header .buyer-name {
    font: 670 clamp(16px, 4.4cqi, 20px)/1.34 var(--font-display);
  }
  .sheet-header .buyer-name.buyer-placeholder {
    font-weight: 550;
  }
  .sheet-header .buyer-placeholder + .buyer-meta > span {
    display: none;
  }
  .sheet-header .buyer-placeholder + .buyer-meta .kind-slot {
    margin-left: 0;
  }
  .sheet-header .buyer-placeholder + .buyer-meta .buyer-kind {
    margin-left: 0;
  }
  .sheet-header .buyer-monogram {
    background: var(--night-plate);
    border: 0;
  }
  .sheet-header .buyer-heading {
    row-gap: 2px;
    column-gap: 11px;
  }
  .sheet-header .buyer-identification {
    letter-spacing: 0;
    font: 535 13px/1.35 var(--font-sans);
  }
  .buyer-kind {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font: 580 13px/1.35 var(--font-sans);
    margin-left: auto;
    color: var(--night-muted);
  }
  .kind-mark {
    display: grid;
    place-items: center;
  }
  .buyer-kind.merchant {
    color: var(--night-text);
  }
  .sheet-masthead h2 {
    color: var(--night-text);
    flex: 1;
  }
  .sheet-masthead time {
    color: var(--night-muted);
  }
  .sheet-masthead h2:focus-visible {
    outline: 2px solid var(--night-text);
    outline-offset: 3px;
  }
  .settlement {
    position: relative;
    margin: 0 calc(-1 * var(--sheet-inset)) 16px;
    padding: 16px var(--sheet-inset);
    border-radius: 0 0 22px 22px;
  }
  .settlement::before {
    content: '';
    position: absolute;
    inset: 10px var(--sheet-inset) auto;
    height: 1px;
    background: var(--color-border);
  }
  .settlement-ledger {
    display: flex;
    height: 5px;
    gap: 0;
    align-items: stretch;
    background: var(--night-plate);
    border-radius: 8px;
    overflow: hidden;
    margin-top: 12px;
  }
  .settlement-ledger span {
    flex: none;
    background: var(--night-text);
    width: 0;
  }
  .settlement-ledger .exchange {
    background: repeating-linear-gradient(
      120deg,
      var(--night-muted) 0px 2px,
      var(--night-plate) 2px 4px
    );
  }
  .settlement-ledger .received {
    background: var(--night-text);
  }
  .settlement-lines {
    margin-top: 7px;
    gap: 6px 12px;
  }
  .settlement-lines dd,
  .settlement-split dd,
  .summary-trade dd {
    font-weight: 610;
    font-family: var(--font-numeric);
    font-size: 15px;
    color: var(--night-text);
  }
  .settlement-lines .settlement-total {
    font: 575 var(--amount-size)/calc(var(--amount-size) * 1.15) var(--font-numeric);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: var(--night-text);
  }

  .settlement-lines .split-toggle {
    min-height: 44px;
  }
  .settlement-lines .split-toggle:is(:focus-visible, :hover) {
    color: var(--brand-bright);
  }
  .sale-workflow .sheet-accounts {
    padding-block: 0;
  }
  .sale-summary
    .sale-sheet
    :is(.deal-overview, .summary-costs, .summary-trade, .settlement-split, .settlement-lines) {
    font-size: 14px;
  }
  .sale-summary .sale-sheet .num-value {
    font-family: var(--font-numeric) !important;
    font-weight: 555 !important;
  }
  .sale-summary .deal-overview {
    row-gap: 8px;
    padding-bottom: 14px;
  }
  .sale-summary .sale-result {
    border-top: 0;
    padding-block: 12px;
    background: var(--color-bg-2);
  }
  .sale-result .result-total {
    gap: 4px 10px;
  }
  .sale-result .result-total strong {
    font-size: clamp(20px, 6.1cqi, 27px);
  }
  .analysis {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font: 665 14px/1.4 var(--font-sans);
    color: var(--color-text-muted);
    width: 100%;
    min-height: 44px;
  }
  .analysis:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .analysis[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .charges {
    padding: 0 var(--sheet-inset);
    overflow: clip;
  }
  .charges .summary-costs {
    margin-block: 0;
    border-top: 0;
    padding-block: 5px 0;
  }
  .charges .result-details summary {
    min-height: 44px;
  }
  .charges .vat-breakdown {
    margin-bottom: 10px;
  }
  .closing-car {
    padding: 12px var(--sheet-inset) 0;
    border-top: 1px solid var(--color-border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 12px;
    font: 600 14px/1.35 var(--font-sans);
  }
  .closing-model {
    flex: 1 1 124px;
    min-width: 0;
    overflow-wrap: anywhere;
    text-wrap: pretty;
  }
  .closing-number {
    font: 530 13px/1.4 var(--font-numeric);
    overflow-wrap: anywhere;
  }
  .closing-car :global(.vehicle-plate) {
    --plate-height: 20px;
    font-size: 13px;
  }
  .sale-summary .sale-summary-actions {
    padding-block: 9px 13px;
    border-top: 0;
  }
  @media (max-width: 767px) {
    .sale-summary-actions :is(a, :global(button)),
    .analysis,
    .result-details summary {
      scroll-margin-bottom: var(--dock-clearance);
    }
  }
  @media (min-width: 1024px) and (max-height: 680px), (max-width: 767px) and (max-height: 755px) {
    .sheet-header {
      padding-top: 11px;
    }
    .summary-buyer {
      margin-top: 8px;
    }
    .settlement {
      padding-block: 15px 8px;
      margin-bottom: 10px;
    }
    .settlement-ledger {
      margin-top: 5px;
      height: 4px;
    }
    .closing-car .closing-model {
      font-size: 13px;
    }
    .sale-summary .deal-overview {
      row-gap: 5px;
      padding-bottom: 10px;
    }
    .sale-summary .sale-result {
      padding-block: 8px;
    }
    .closing-car {
      padding-top: 8px;
    }
    .sale-summary .sale-summary-actions {
      padding-block: 6px 8px;
    }
  }
  @container (max-width:355px) {
    .sale-summary
      .sale-sheet
      :is(.deal-overview, .summary-costs, .summary-trade, .settlement-split, .settlement-lines) {
      font-size: 13px;
    }
    .settlement-lines .settlement-total {
      --amount-size: 22px;
    }
    .sheet-header .kind-slot {
      min-width: auto;
    }
    .sheet-header .buyer-kind {
      padding: 0;
    }
    .sheet-header .kind-mark {
      display: none;
    }
    .sale-summary .sheet-masthead h2 {
      font-size: 17px;
    }
    .sale-summary .sheet-masthead time {
      font-size: 12px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .analysis :global(svg) {
      transition: rotate 0.22s var(--ease-brand);
    }
    .settlement-ledger span {
      transition: width 0.26s var(--ease-brand);
    }
    .customer-option :global(.portrait) {
      transition: scale 0.18s var(--ease-brand);
    }
  }
  .sale-workflow
    .sale-documents:has(.pocket-balance.visible:not(.settled))
    :global(:is(.sale-index, .draft .document-surface)) {
    border-bottom-left-radius: 0 !important;
    border-bottom-right-radius: 0 !important;
  }
  .sale-workflow .sale-documents :global(.draft .document-surface) {
    border-color: transparent;
  }
  .sale-documents .pocket-balance {
    position: relative;
    border-radius: 0 0 var(--radius-card) var(--radius-card);
    background: var(--night);
  }
  .pocket-balance button {
    color: var(--night-muted);
    padding-inline: 16px;
    font-weight: 590;
    font-size: 13px;
    border-radius: inherit;
  }
  .pocket-balance strong {
    color: var(--night-text);
    font: 535 clamp(16px, 4.6vw, 19px)/1.2 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: -0.01em;
  }
  .pocket-balance button span:first-child {
    color: var(--night-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .pocket-balance button :global(svg) {
      transition: rotate 180ms var(--ease-brand);
    }
  }
  .pocket-balance button:hover {
    background: var(--night-plate);
  }
  .pocket-balance button:focus-visible {
    outline: 2px solid var(--night-text);
    outline-offset: -4px;
  }
  .pocket-balance button:global([data-crm-press]) :global(svg) {
    translate: 0 3px;
  }
  .pocket-balance button span:last-child {
    font-size: 13px;
    color: var(--night-muted);
  }
  .sale-fields .customer-search {
    background-color: var(--color-bg-2) !important;
    box-shadow: none;
    border: 1px solid transparent !important;
    padding-block: 4px;
  }
  .sale-fields .customer-search:focus-within {
    border-color: var(--brand-focus) !important;
  }
  .sale-fields .customer-search:has(input:focus-visible) {
    box-shadow: 0 0 0 2px var(--brand-focus);
  }
  .sale-fields .customer-search input {
    background: transparent !important;
  }
  .sale-fields :global(input[name='salePrice']) {
    font-family: var(--font-numeric);
    font-weight: 570;
    font-size: 20px !important;
  }
  @media (max-width: 359px) {
    .pocket-balance button {
      padding-inline: 10px;
      gap: 6px;
      font-size: 12px;
    }
    .pocket-balance button span:last-child {
      font-size: 12px;
    }
    .pocket-balance strong {
      font-size: 15px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .sale-documents :global(:is(.sale-index, .draft .document-surface)) {
      transition:
        border-bottom-left-radius 0.22s var(--ease-brand),
        border-bottom-right-radius 0.22s var(--ease-brand);
    }
    .pocket-balance button :global(svg) {
      transition: translate 0.18s var(--ease-brand);
    }
  }
  .sale-heading {
    pointer-events: none;
  }
  .sale-documents:global([data-pinned])::before {
    content: '';
    position: absolute;
    inset: -14px -6px -17px;
    pointer-events: none;
    background: linear-gradient(to bottom, var(--color-bg-0) calc(100% - 14px), transparent);
  }
  @media (max-width: 1023px) {
    .sale-documents:global([data-pinned]):has(.pocket-balance.visible.settled)::before {
      bottom: 18px;
      background: linear-gradient(to bottom, var(--color-bg-0) calc(100% - 15px), transparent);
    }
  }
  .registration {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .model-year {
    font-size: 14px;
  }
  @media (min-width: 1024px) {
    .sale-heading {
      position: absolute;
      z-index: 2;
      inset: 0 auto auto 0;
      width: var(--vehicle-lead);
      gap: clamp(12px, 1.3vw, 19px);
      pointer-events: none;
      padding: 0 12px 0 0;
    }
    .cover-slot {
      width: clamp(108px, 11.5vw, 176px);
      height: 108px;
      aspect-ratio: auto;
      z-index: 2;
    }
    .sale-heading {
      padding-bottom: 0;
    }
    .sale-heading.with-photo .vehicle-identity {
      clip-path: inset(
        0 0 0
          clamp(0px, calc((100cqw - var(--column-width, 100%) - 65px) * var(--fold) - 6px), 100%)
      );
    }
    .vehicle-cover {
      width: calc(100% - (100% - 49px) * var(--fold));
      height: calc(100% - (100% - 48px) * var(--fold));
      border-radius: calc(20px - var(--fold) * 5px);
      translate: calc((100cqw - var(--column-width, 100%) + 6px) * var(--fold))
        calc(6px * var(--fold));
    }
    .sale-heading h1 {
      font-size: clamp(22px, 1.92vw, 31px);
      letter-spacing: -0.025em;
    }
    .vehicle-identity {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 7px;
      opacity: clamp(0, 1 - var(--fold) * 5.35, 1);
      translate: 0 calc(-8px * var(--fold));
    }
    .vehicle-name {
      font-size: clamp(15px, 1.17vw, 18px);
    }
    .sale-heading:not(.with-photo) .vehicle-identity {
      padding-block: 8px;
    }
    .reservation-signal {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      justify-content: space-between;
    }
  }
  @media (max-width: 1023px) {
    .sale-documents {
      top: calc(var(--crm-sticky-offset, 0px) - var(--heading-height, 0px));
    }
    .sale-heading {
      padding-bottom: 14px;
    }
    .registration {
      gap: 7px;
    }
    .model-year {
      font-size: 13px;
    }
  }
  .settlement-ledger.empty {
    visibility: hidden;
  }
  .settlement .settlement-error {
    color: var(--night-warning);
  }
</style>
