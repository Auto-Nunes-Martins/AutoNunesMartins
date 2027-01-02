import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';
import type { ActivityContext } from '$lib/activity/activityPresentation';
import type { GalleryPhotoFraming } from '@anm/types';

export interface DashboardKpis {
  vendasMes: { count: number; previousCount: number; deltaPct: number | null };
  faturacaoMes: { current: string; previous: string; deltaPct: number | null };
  lucroMes: { current: string; previous: string; deltaPct: number | null };
  /**
   * Mirrors backend `comissoesMes` — sum of financing-referral commissions
   * booked on sales this month, vs. the previous month. Already part of
   * `lucroMes`; surfaced separately so the dashboard can show the share.
   */
  comissoesMes: { current: string; previous: string; deltaPct: number | null };
  despesasOperacionaisMes: { current: string; previous: string; deltaPct: number | null };
  resultadoAposDespesasMes: { current: string; previous: string; deltaPct: number | null };
  margemMedia: { current: number | null; previous: number | null; deltaPct: number | null };
  sparklines: {
    vendas: number[];
    faturacao: number[];
    lucro: number[];
    comissoes: number[];
    margem: number[];
  };
}

export interface SalesChartData {
  months: string[];
  sold: number[];
  revenue: number[];
  /** Receipts to date, outstanding balance and pending reviews grouped by sale date. */
  received?: number[];
  due?: number[];
  unreviewed?: number[];
  unreviewedValue?: number[];
  tradeIns?: number[];
  credits?: number[];
  taxReview?: number[];
  ytdSold: number;
  ytdRevenue: string;
  ytdAvgMarginPct: number | null;
  ytdProfit: string;
  ytdCommission: string;
  ytdVat: string;
  ytdOperatingExpenses: string;
  ytdResultAfterExpenses: string;
  profit: number[];
  commission: number[];
  vat: number[];
  operatingExpenses: number[];
  resultAfterExpenses: number[];
  monthKeys: string[];
  totals12m: {
    sold: number;
    revenue: string;
    profit: string;
    commission: string;
    vat: string;
    operatingExpenses: string;
    resultAfterExpenses: string;
  };
}

export interface BestSeller {
  rank: number;
  brand: string;
  model: string;
  count: number;
}

export interface StockAgedRow {
  id: string;
  brand: string;
  model: string;
  year: number;
  vin: string | null;
  licensePlate: string | null;
  mileage: number | null;
  salePrice: string | null;
  thumbnailUrl: string | null;
  thumbnailOriginalUrl?: string | null;
  daysInStock: number;
}

export interface TodayTaskRow {
  opportunity?: { id: string; state: string } | null;
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string | null;
  dueTime?: string | null;
  reminderDate?: string | null;
  vehicle?: { brand: string; model: string } | null;
  assignee: { id: string; name: string } | null;
  isOverdue: boolean;
}

export interface RecentActivityRow extends ActivityContext {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  message: string;
  createdAt: string;
  actor: { id: string; name: string } | null;
}

export interface SmartAlerts {
  stockAged: number;
  stockAgingDays?: number;
  tasksDueOrOverdue: number;
  remindersToday: number;
  /** DRAFT vehicles awaiting a price; already counted by the backend. */
  draftVehicles: number;
}

export interface DashboardBucket {
  key: string;
  count: number;
  revenue: number;
  received?: number;
  due?: number;
  unreviewed?: number;
  unreviewedValue?: number;
  tradeIns?: number;
  credits?: number;
  taxReview?: number;
  profit: number;
  commission: number;
  operatingExpenses: number;
}

export interface DashboardAnalytics {
  asOf: string;
  days: DashboardBucket[];
  previous: DashboardBucket[];
  rankings: Record<'month' | 'last' | 'six' | 'year', BestSeller[]>;
  stock: {
    status: 'AVAILABLE' | 'RESERVED' | 'DOCS_PENDING';
    /** Counts for 0–30, 31–60, 61–90 and more than 90 complete days. */
    ages?: number[];
    count: number;
    priced: number;
    value: string;
    agedValue?: string;
    agedPriced?: number;
  }[];
}

export interface DashboardPayload {
  opportunities?: { open: number; unassigned: number; overdue: number; mine: number };
  analytics?: DashboardAnalytics;
  fiscalVat?: {
    months: { month: string; payable: string; deductible: string; balance: string }[];
    pendingDocuments: number;
  };
  kpis: DashboardKpis;
  salesChart: SalesChartData;
  bestSellers: BestSeller[];
  stockAged: StockAgedRow[];
  todayTasks: TodayTaskRow[];
  recentActivity: RecentActivityRow[];
  alerts: SmartAlerts;
}

export interface FeaturedVehicleDto {
  id: string;
  brand: string;
  model: string;
  year: number;
  fuel: string;
  mileage: number | null;
  vin: string | null;
  licensePlate: string | null;
  status: string;
  salePrice: string | null;
  purchasePrice: string;
  description: string | null;
  photoUrl: string | null;
  photoCount: number;
}

export interface DashboardHighlight {
  id: string;
  licensePlate: string | null;
  vehicle: {
    slug: string;
    brand: string;
    model: string;
    year: number;
    fuel: string;
    mileage: number | null;
    price: string | null;
    description: string | null;
    availability: string;
    transmission?: 'AUTOMATIC' | 'MANUAL' | null;
    promotion?: { referencePrice: string; startsAt: string; endsAt: string };
    photos: string[];
    galleryFraming?: (GalleryPhotoFraming | null)[];
  };
  photoIndex: number;
}

type Ev = Pick<RequestEvent, 'locals' | 'fetch'>;

export interface Workday {
  requests: import('@anm/types').OpportunitySummary[];
  open: number;
  deliveryCount?: number;
  deliveries?: {
    id: string;
    deliveryStatus?: 'PENDING' | 'SCHEDULED';
    deliveryDate: string | null;
    vehicle: string;
    customer: string;
    documents: string[] | null;
    remaining: number | null;
    lender: number | null;
  }[];
}
export const dashboardApi = {
  workday(event: Ev) {
    return apiJson<Workday>(event, '/api/dashboard/workday');
  },
  personal(event: Ev) {
    return apiJson<{
      salesCount: number;
      todayTasks: TodayTaskRow[];
      recentActivity: RecentActivityRow[];
    }>(event, '/api/dashboard/personal');
  },
  highlights(event: Ev): Promise<{
    configured: boolean;
    configuredVehicleIds?: string[];
    items: DashboardHighlight[];
  }> {
    return apiJson(event, '/api/homepage-highlights/showcase');
  },
  get(event: Ev): Promise<DashboardPayload> {
    return apiJson<DashboardPayload>(event, '/api/dashboard');
  },
  featuredVehicle(event: Ev): Promise<{ vehicle: FeaturedVehicleDto | null }> {
    return apiJson(event, '/api/dashboard/featured-vehicle');
  },
  setFeaturedVehicle(event: Ev, vehicleId: string | null): Promise<{ ok: true }> {
    return apiJson(event, '/api/dashboard/featured-vehicle', {
      method: 'PUT',
      body: JSON.stringify({ vehicleId }),
    });
  },
};
