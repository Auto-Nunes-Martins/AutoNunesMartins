import type {
  SaleDocumentTaskDates,
  BuyerType,
  DeliveryStatus,
  Fuel,
  SaleCreate,
  SaleOrigin,
  SaleAttribution,
  SaleCancellation,
  SaleCancellationDecision,
  TradeInDisposition,
} from '@anm/types';
import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';

export interface SaleListItem {
  taxReview?: boolean;
  /** Reviewed balances are integer cents. No figure means it has not been verified. */
  progress?: {
    documents: string[] | null;
    remaining: number | null;
    lender: number | null;
    customer: number | null;
  };
  id: string;
  origin: SaleOrigin;
  saleDate: string;
  salePrice: string;
  purchasePrice: string;
  expensesTotal: string;
  vatAmount: string;
  commission: string;
  realProfit: string;
  marginPct: number;
  deliveryStatus: DeliveryStatus;
  deliveryDate: string | null;
  /** True when this sale captured a trade-in; drives the `↔` chip on /vendas. */
  hasTradeIn: boolean;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    year: number;
    vin: string | null;
    licensePlate: string | null;
    thumbnailUrl?: string | null;
    thumbnailOriginalUrl?: string | null;
  };
  customer: {
    id: string;
    name: string;
    nif: string;
  };
}

export interface SaleListTotals {
  taxReview?: number;
  count: number;
  revenue: string;
  vat: string;
  expenses: string;
  commission: string;
  profit: string;
  avgMarginPct: number;
}

export type BalanceFilter = 'DUE' | 'UNVERIFIED' | 'CREDIT' | 'SETTLED';

export interface SaleListResponse {
  /** All active sales in the search, before filtering by balance or paginating. */
  collections?: { count: Record<BalanceFilter, number>; amountDue: string | null };
  items: SaleListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  totals: SaleListTotals;
}

export interface SaleListParams {
  followUp?: '1';
  balance?: BalanceFilter;
  origin?: SaleOrigin;
  websiteContact?: '1';
  state?: 'ACTIVE' | 'CANCELLED';
  q?: string;
  deliveryStatus?: DeliveryStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'saleDate' | 'salePrice' | 'realProfit' | 'marginPct';
  sortDir?: 'asc' | 'desc';
  thumbnails?: '1';
}

function toQuery(params: Record<string, unknown>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

export interface SaleDetailResponse {
  receiptsReviewed?: boolean;
  receipts: import('@anm/types').SaleReceiptEntry[];
  financeExpected: string | null;
  invoice: { status: string; officialNumber: string | null } | null;
  origin: SaleOrigin;
  opportunity: { id: string; subject: string } | null;
  documents: string[];
  documentTaskId: string | null;
  documentTaskCreated: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
  cancelledBy: string | null;
  cancellationDecision: {
    tradeInAction?: 'RETURN' | 'KEEP' | 'DELETE';
    independentPurchasePrice?: string;
    independentAcquisitionDate?: string;
  } | null;
  id: string;
  vehicleId: string | null;
  customerId: string;
  salePrice: string;
  vatAmount: string;
  commission: string;
  commissionGross?: string | null;
  commissionVat?: string | null;
  commissionDate?: string | null;
  vatDate?: string | null;
  expensesCost?: string;
  expensesVat?: string;
  expensesVatUnknown?: number;
  vatBalance?: string;
  buyerType: BuyerType;
  realProfit: string;
  saleDate: string;
  deliveryDate: string | null;
  deliveryStatus: DeliveryStatus;
  createdAt: string;
  updatedAt: string;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    year: number;
    vin: string | null;
    licensePlate: string | null;
    mileage: number | null;
    fuel: string;
    purchasePrice: string;
    photos: string[];
    status: string;
    /**
     * Set when the sold vehicle ITSELF entered the dealer's stock as a
     * customer trade-in earlier. Carries the originating sale's realProfit
     * so the page can show "lucro consolidado" = this sale + the parent.
     */
    sourceTradeIn: {
      id: string;
      allowanceValue: string;
      sale: {
        cancelledAt: string | null;
        id: string;
        saleDate: string;
        realProfit: string;
        customer: { id: string; name: string };
        vehicle: { id: string; brand: string; model: string; year: number };
      };
    } | null;
  };
  customer: {
    id: string;
    name: string;
    nif: string;
    phone: string;
    email: string | null;
  };
  /**
   * Present when the customer handed over a car as partial payment. When
   * `disposition === 'STOCK'`, `resultingVehicleId` points at the newly-
   * created Vehicle row in inventory; SCRAP keeps it null.
   */
  tradeIn: {
    id: string;
    brand: string;
    model: string;
    year: number;
    fuel: Fuel;
    mileage: number;
    vin: string | null;
    licensePlate: string | null;
    allowanceValue: string;
    disposition: TradeInDisposition;
    resultingVehicleId: string | null;
    notes: string | null;
  } | null;
}

export interface CreateSaleResponse {
  id: string;
  figures: { margin: string; vatAmount: string; commission: string; realProfit: string };
}

type Ev = Pick<RequestEvent, 'locals' | 'fetch'>;

export interface ResolutionContext {
  followingVehicles: {
    id: string;
    label: string;
    licensePlate: string | null;
    purchasePrice: string;
    sold: boolean;
  }[];
  dependencies: {
    saleId: string;
    vehicleId: string;
    label: string;
    licensePlate: string | null;
    saleDate: string;
    salePrice: string;
    realProfit: string;
    vatAmount: string;
  }[];
  deletionBlockers: string[];
  tradeInDeletionBlockers: string[];
  canDeleteTradeIn: boolean;
  tradeIn: {
    id: string;
    label: string;
    licensePlate: string | null;
    status: string;
    purchasePrice: string;
    acquisitionDate: string;
    expensesCount: number;
    expensesTotal: string;
    hasLaterSale: boolean;
  } | null;
}
export interface CancellationReview extends Omit<ResolutionContext, 'tradeIn'> {
  saleId: string;
  vehicleId: string;
  decision: SaleCancellationDecision;
  reviewToken: string;
  vehicle: { id: string; label: string; licensePlate: string | null };
  customer: { id: string; name: string };
  recorded: {
    salePrice: string;
    commission: string;
    vatAmount: string;
    realProfit: string;
    deliveryStatus: string;
    deliveryDate: string | null;
  };
  tradeIn: {
    id: string;
    label: string;
    licensePlate: string | null;
    allowanceValue: string;
    purchasePrice: string;
    expensesTotal: string;
    nextStatus: string;
    nextPurchasePrice: string;
    nextAcquisitionDate: string;
  } | null;
  affectedSale: {
    id: string;
    beforeProfit: string;
    afterProfit: string;
    beforeVat: string;
    afterVat: string;
  } | null;
  eliminated: string[];
  preserved: string[];
  effects: string[];
}

export const salesApi = {
  updateAttribution(event: Ev, id: string, body: SaleAttribution) {
    return apiJson(event, '/api/sales/' + encodeURIComponent(id) + '/attribution', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  resolutionContext(event: Ev, id: string): Promise<ResolutionContext> {
    return apiJson(event, `/api/sales/${id}/cancellation/context`);
  },
  previewCancellation(
    event: Ev,
    id: string,
    body: SaleCancellationDecision,
  ): Promise<CancellationReview> {
    return apiJson(event, `/api/sales/${id}/cancellation/preview`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  cancel(
    event: Ev,
    id: string,
    body: SaleCancellation,
  ): Promise<{ vehicleId: string; saleId: string; alreadyCancelled: boolean; deleted: boolean }> {
    return apiJson(event, `/api/sales/${id}/cancellation/confirm`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async list(event: Ev, params: SaleListParams = {}): Promise<SaleListResponse> {
    const list = await apiJson<SaleListResponse>(
      event,
      `/api/sales${toQuery(params as Record<string, unknown>)}`,
    );
    // Never label or export unfiltered results if an older API ignored this criterion.
    if (params.balance && !list.collections) throw new Error('Filtro de saldo indisponível.');
    return list;
  },
  async listAll(event: Ev, params: SaleListParams = {}): Promise<SaleListResponse> {
    const first = await salesApi.list(event, { ...params, page: 1, pageSize: 100 });
    const items = [...first.items];
    for (let page = 2; page <= first.totalPages; page++) {
      const next = await salesApi.list(event, { ...params, page, pageSize: 100 });
      if (
        next.total !== first.total ||
        JSON.stringify(next.totals) !== JSON.stringify(first.totals)
      )
        throw new Error('As vendas mudaram durante a exportação. Repita a exportação.');
      items.push(...next.items);
    }
    if (items.length !== first.total || new Set(items.map((item) => item.id)).size !== items.length)
      throw new Error('A lista mudou durante a exportação. Repita a exportação.');
    return { ...first, items };
  },
  create(
    event: Ev,
    body: SaleCreate & { documents?: { name: string; data: string; warranty: boolean }[] },
  ): Promise<CreateSaleResponse> {
    return apiJson(event, '/api/sales', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  createDocumentTask(event: Ev, id: string, dates: SaleDocumentTaskDates) {
    return apiJson(event, '/api/sales/' + encodeURIComponent(id) + '/document-task', {
      method: 'POST',
      body: JSON.stringify(dates),
    });
  },
  get(event: Ev, id: string): Promise<SaleDetailResponse> {
    return apiJson(event, `/api/sales/${id}`);
  },
  updateCommission(
    event: Ev,
    id: string,
    commission: string,
    document?: { gross?: boolean; commissionDate?: string; vatDate?: string },
  ): Promise<{ ok: true }> {
    return apiJson(event, `/api/sales/${id}/commission`, {
      method: 'PATCH',
      body: JSON.stringify({ commission, ...document }),
    });
  },
  updateDelivery(
    event: Ev,
    id: string,
    body: { deliveryStatus: DeliveryStatus; deliveryDate?: string | null },
  ): Promise<{ ok: true }> {
    return apiJson(event, `/api/sales/${id}/delivery`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
};
