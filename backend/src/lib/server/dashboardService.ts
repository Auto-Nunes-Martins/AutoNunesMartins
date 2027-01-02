import { addAppointmentTimes, todayAgenda } from '../data/taskAppointment.js';
import { taskDay } from './taskDay.js';
import { readPolicy } from '../../middleware/roleAccess.js';
import { campaignKey } from '../data/campaignPricing.js';
import { highlightsKey } from './homepageHighlights.js';
import { loadVatSummary } from './vatSummary.js';
import type { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { prisma } from '../../db.js';
import { vehiclePrincipalPath } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import { taskAttentionWhere } from '../data/task.js';
import { appSettings } from '../data/appSettings.js';
import { signedThumbnails } from '../data/storage.js';
import { logger } from '../../logger.js';
import { contextualActivity, type ActivityContext } from './activityContext.js';

interface MonthlyKpi {
  current: string;
  previous: string;
  deltaPct: number | null;
}

export interface DashboardKpis {
  vendasMes: { count: number; previousCount: number; deltaPct: number | null };
  faturacaoMes: MonthlyKpi;
  lucroMes: MonthlyKpi;
  /**
   * Sum of intermediation commissions (e.g. financing referrals) booked on
   * sales in the period. Net amounts after identified commission VAT, already
   * folded into `lucroMes`, surfaced separately so the dashboard can show
   * how much of the bottom line depends on credit referrals.
   */
  comissoesMes: MonthlyKpi;
  despesasOperacionaisMes: MonthlyKpi;
  resultadoAposDespesasMes: MonthlyKpi;
  margemMedia: { current: number | null; previous: number | null; deltaPct: number | null };
  /** 6-point sparkline trends for the last 6 months (oldest first). */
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
  /**
   * DRAFT vehicles have entered inventory, typically through a trade-in,
   * but do not have a price yet and are not shown as available.
   * Show them in the dashboard banner and notification bell so the owner
   * does not overlook vehicles awaiting a price.
   */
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
    agedValue: string;
    agedPriced: number;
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

const MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];
const MS_PER_DAY = 86_400_000;

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

interface MonthlyBucket {
  count: number;
  received: number;
  due: number;
  unreviewed: number;
  unreviewedValue: number;
  tradeIns: number;
  credits: number;
  taxReview: number;
  revenue: number;
  profit: number;
  commission: number;
  vat: number;
  operatingExpenses: number;
}

// Sale and expense dates are stored as calendar dates. Keep two years for comparisons,
// with day-level resolution only for the three months the operator can drill into.
async function loadBuckets(now: Date) {
  const monthStart = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const start = monthStart(-23);
  const end = monthStart(1);
  const split = monthStart(-2);
  type Row = {
    bucket: Date;
    count: number;
    received: Prisma.Decimal;
    due: Prisma.Decimal;
    unreviewed: number;
    unreviewedValue: Prisma.Decimal;
    tradeIns: Prisma.Decimal;
    credits: Prisma.Decimal;
    taxReview: number;
    revenue: Prisma.Decimal;
    profit: Prisma.Decimal;
    commission: Prisma.Decimal;
    expenses: Prisma.Decimal;
  };
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT CASE WHEN stamp >= ${split} THEN date_trunc('day', stamp)
                ELSE date_trunc('month', stamp) END AS bucket,
           SUM(units)::int AS count, SUM(revenue) AS revenue, SUM(profit) AS profit,
           SUM(commission) AS commission, SUM(expenses) AS expenses,
           SUM(received) AS received, SUM(due) AS due, SUM(unreviewed)::int AS unreviewed,
           SUM(unverified_value) AS "unreviewedValue", SUM(trade) AS "tradeIns",
           SUM(credit) AS credits, SUM(tax_pending)::int AS "taxReview"
    FROM (
      SELECT s."saleDate" AS stamp, 1 AS units, s."salePrice" AS revenue, s."realProfit" AS profit,
             COALESCE(s."commission", 0) AS commission, 0 AS expenses, r.paid AS received,
             CASE WHEN s."receiptsReviewed" AND r.classified
               THEN GREATEST(0, s."salePrice" - COALESCE(t."allowanceValue", 0) - r.paid)
               ELSE 0 END AS due,
             CASE WHEN s."receiptsReviewed" AND r.classified THEN 0 ELSE 1 END AS unreviewed,
             -- This is a face value for context, never a debt estimate.
             CASE WHEN s."receiptsReviewed" AND r.classified THEN 0 ELSE s."salePrice" END AS unverified_value,
             CASE WHEN s."receiptsReviewed" AND r.classified THEN COALESCE(t."allowanceValue", 0) ELSE 0 END AS trade,
             CASE WHEN s."receiptsReviewed" AND r.classified
               THEN GREATEST(0, r.paid + COALESCE(t."allowanceValue", 0) - s."salePrice")
               ELSE 0 END AS credit,
             -- Match the provisional flag in listSales, without joining each
             -- expense to the receipts (which would multiply the sale amount).
             CASE WHEN (s."commissionGross" IS NULL AND s."commission" <> 0) OR EXISTS (
               SELECT 1 FROM "VehicleExpense" e
               WHERE e."vehicleId" = s."vehicleId" AND e."vatAmount" IS NULL
             ) THEN 1 ELSE 0 END AS tax_pending
        FROM "Sale" s
        LEFT JOIN "TradeIn" t ON t."saleId" = s.id
        CROSS JOIN LATERAL (
          SELECT COALESCE(SUM(amount), 0) AS paid,
                 COALESCE(BOOL_AND(payer IN ('CUSTOMER', 'LENDER')), TRUE) AS classified
            FROM "SaleReceipt"
            WHERE "saleId" = s.id AND "voidedAt" IS NULL
        ) r
        WHERE s."saleDate" >= ${start} AND s."saleDate" < ${end} AND s."cancelledAt" IS NULL
      UNION ALL
      SELECT "date", 0, 0, 0, 0, "amount", 0, 0, 0, 0, 0, 0, 0 FROM "OperationalExpense"
        WHERE "date" >= ${start} AND "date" < ${end}
    ) AS ledger GROUP BY 1 ORDER BY 1
  `;
  const months = Array.from({ length: 24 }, (_, index) => ({
    key: monthStart(index - 23)
      .toISOString()
      .slice(0, 7),
    count: 0,
    received: 0,
    due: 0,
    unreviewed: 0,
    unreviewedValue: 0,
    tradeIns: 0,
    credits: 0,
    taxReview: 0,
    revenue: 0,
    profit: 0,
    commission: 0,
    operatingExpenses: 0,
  }));
  const byKey = new Map(months.map((month) => [month.key, month]));
  const days: DashboardBucket[] = [];
  for (const row of rows) {
    const key = row.bucket.toISOString().slice(0, 10);
    const month = byKey.get(key.slice(0, 7))!;
    const point = {
      key,
      count: row.count,
      received: Number(row.received),
      due: Number(row.due),
      unreviewed: row.unreviewed,
      unreviewedValue: Number(row.unreviewedValue),
      tradeIns: Number(row.tradeIns),
      credits: Number(row.credits),
      taxReview: row.taxReview,
      revenue: Number(row.revenue),
      profit: Number(row.profit),
      commission: Number(row.commission),
      operatingExpenses: Number(row.expenses),
    };
    if (row.bucket >= split) days.push(point);
    month.count += point.count;
    month.unreviewed += point.unreviewed;
    month.taxReview += point.taxReview;
    for (const field of [
      'revenue',
      'profit',
      'commission',
      'operatingExpenses',
      'received',
      'due',
      'unreviewedValue',
      'tradeIns',
      'credits',
    ] as const) {
      month[field] = new Decimal(month[field]).plus(point[field]).toNumber();
    }
  }
  return {
    buckets: months.slice(12).map((month) => ({ ...month, vat: 0 })),
    previous: months.slice(0, 12),
    days,
  };
}

async function currentStock(now: Date) {
  // Match the stock alert's cutoff. The six oldest vehicles are only a preview.
  const cutoff = new Date(now.getTime() - (await appSettings.stockAgingDays()) * MS_PER_DAY);
  return prisma.$queryRaw<DashboardAnalytics['stock']>`
    SELECT "status", COUNT(*)::int AS count, COUNT("salePrice")::int AS priced,
           COALESCE(SUM("salePrice"), 0)::text AS value,
           COALESCE(SUM("salePrice") FILTER (WHERE "acquisitionDate" < ${cutoff}::timestamp), 0)::text AS "agedValue",
           (COUNT("salePrice") FILTER (WHERE "acquisitionDate" < ${cutoff}::timestamp))::int AS "agedPriced",
           ARRAY[
             (COUNT(*) FILTER (WHERE days <= 30))::int,
             (COUNT(*) FILTER (WHERE days BETWEEN 31 AND 60))::int,
             (COUNT(*) FILTER (WHERE days BETWEEN 61 AND 90))::int,
             (COUNT(*) FILTER (WHERE days > 90))::int
           ] AS ages
    FROM (
      SELECT "status", "salePrice", "acquisitionDate",
             FLOOR(EXTRACT(EPOCH FROM (${now}::timestamp - "acquisitionDate")) / 86400) AS days
        FROM "Vehicle" WHERE "status" IN ('AVAILABLE', 'RESERVED', 'DOCS_PENDING')
    ) inventory
    GROUP BY "status"
  `;
}

// Keep these counts aligned with listOpportunities, including disabled owners.
async function openOpportunities(actorId: string, calendar: Date) {
  const [counts] = await prisma.$queryRaw<NonNullable<DashboardPayload['opportunities']>[]>`
    SELECT COUNT(*)::int AS "open",
           (COUNT(*) FILTER (WHERE o."ownerId" IS NULL OR u."deactivatedAt" IS NOT NULL))::int AS unassigned,
           (COUNT(*) FILTER (WHERE t."dueDate" < ${calendar}::timestamp AND t.status <> 'DONE'))::int AS overdue,
           (COUNT(*) FILTER (WHERE o."ownerId" = ${actorId}))::int AS mine
      FROM "Opportunity" o
      LEFT JOIN "User" u ON u.id = o."ownerId"
      LEFT JOIN "Task" t ON t.id = o."taskId"
     WHERE o.state = 'OPEN'
  `;
  return counts;
}

function buildKpis(buckets: MonthlyBucket[]): DashboardKpis {
  const empty = { count: 0, revenue: 0, profit: 0, commission: 0, vat: 0, operatingExpenses: 0 };
  const cur = buckets[11] ?? empty;
  const prev = buckets[10] ?? empty;

  const curMargin = cur.revenue > 0 ? (cur.profit / cur.revenue) * 100 : cur.count > 0 ? 0 : null;
  const prevMargin =
    prev.revenue > 0 ? (prev.profit / prev.revenue) * 100 : prev.count > 0 ? 0 : null;

  const last6 = buckets.slice(6); // oldest → newest
  const metric = (current: number, previous: number) => ({
    current: current.toFixed(2),
    previous: previous.toFixed(2),
    deltaPct: pctDelta(current, previous),
  });

  return {
    despesasOperacionaisMes: metric(cur.operatingExpenses, prev.operatingExpenses),
    resultadoAposDespesasMes: metric(
      cur.profit - cur.operatingExpenses,
      prev.profit - prev.operatingExpenses,
    ),
    vendasMes: {
      count: cur.count,
      previousCount: prev.count,
      deltaPct: pctDelta(cur.count, prev.count),
    },
    faturacaoMes: {
      current: cur.revenue.toFixed(2),
      previous: prev.revenue.toFixed(2),
      deltaPct: pctDelta(cur.revenue, prev.revenue),
    },
    lucroMes: {
      current: cur.profit.toFixed(2),
      previous: prev.profit.toFixed(2),
      deltaPct: pctDelta(cur.profit, prev.profit),
    },
    comissoesMes: {
      current: cur.commission.toFixed(2),
      previous: prev.commission.toFixed(2),
      deltaPct: pctDelta(cur.commission, prev.commission),
    },
    margemMedia: {
      current: curMargin,
      previous: prevMargin,
      deltaPct:
        curMargin !== null && prevMargin !== null && prevMargin !== 0
          ? curMargin - prevMargin
          : null,
    },
    sparklines: {
      vendas: last6.map((b) => b.count),
      faturacao: last6.map((b) => b.revenue),
      lucro: last6.map((b) => b.profit),
      comissoes: last6.map((b) => b.commission),
      margem: last6.map((b) => (b.revenue > 0 ? (b.profit / b.revenue) * 100 : 0)),
    },
  };
}

function buildSalesChart(buckets: MonthlyBucket[], now: Date): SalesChartData {
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - i), 1));
    return MONTHS_PT[d.getUTCMonth()] ?? '';
  });
  const sold = buckets.map((b) => b.count);
  const revenue = buckets.map((b) => b.revenue);
  const monthKeys = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - i), 1))
      .toISOString()
      .slice(0, 7),
  );
  const ytd = buckets.filter((_, i) => monthKeys[i]?.startsWith(String(now.getUTCFullYear())));
  const sum = (
    rows: MonthlyBucket[],
    key: 'revenue' | 'profit' | 'commission' | 'vat' | 'operatingExpenses',
  ) => rows.reduce((n, row) => n.plus(row[key]), new Decimal(0));
  const ytdSold = ytd.reduce((n, b) => n + b.count, 0);
  const ytdRevenue = sum(ytd, 'revenue').toNumber();
  const ytdProfit = sum(ytd, 'profit').toNumber();
  const result = (rows: MonthlyBucket[]) =>
    sum(rows, 'profit').minus(sum(rows, 'operatingExpenses')).toFixed(2);

  return {
    months,
    monthKeys,
    received: buckets.map((b) => b.received),
    due: buckets.map((b) => b.due),
    unreviewed: buckets.map((b) => b.unreviewed),
    unreviewedValue: buckets.map((b) => b.unreviewedValue),
    tradeIns: buckets.map((b) => b.tradeIns),
    credits: buckets.map((b) => b.credits),
    taxReview: buckets.map((b) => b.taxReview),
    profit: buckets.map((b) => b.profit),
    commission: buckets.map((b) => b.commission),
    vat: buckets.map((b) => b.vat),
    operatingExpenses: buckets.map((b) => b.operatingExpenses),
    resultAfterExpenses: buckets.map((b) =>
      new Decimal(b.profit).minus(b.operatingExpenses).toNumber(),
    ),
    totals12m: {
      sold: sold.reduce((a, b) => a + b, 0),
      revenue: sum(buckets, 'revenue').toFixed(2),
      profit: sum(buckets, 'profit').toFixed(2),
      commission: sum(buckets, 'commission').toFixed(2),
      vat: sum(buckets, 'vat').toFixed(2),
      operatingExpenses: sum(buckets, 'operatingExpenses').toFixed(2),
      resultAfterExpenses: result(buckets),
    },
    sold,
    revenue,
    ytdSold,
    ytdRevenue: ytdRevenue.toFixed(2),
    ytdProfit: sum(ytd, 'profit').toFixed(2),
    ytdCommission: sum(ytd, 'commission').toFixed(2),
    ytdVat: sum(ytd, 'vat').toFixed(2),
    ytdOperatingExpenses: sum(ytd, 'operatingExpenses').toFixed(2),
    ytdResultAfterExpenses: result(ytd),
    ytdAvgMarginPct: ytdRevenue > 0 ? (ytdProfit / ytdRevenue) * 100 : null,
  };
}

async function loadBestSellers(now: Date) {
  const start = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const rows = await prisma.$queryRaw<
    (BestSeller & { period: keyof DashboardAnalytics['rankings'] | 'all' })[]
  >`
    WITH periods(period, since, until) AS (VALUES
      ('month', ${start(0)}::timestamp, ${start(1)}::timestamp),
      ('last', ${start(-1)}::timestamp, ${start(0)}::timestamp),
      ('six', ${start(-5)}::timestamp, ${start(1)}::timestamp),
      ('year', ${start(-now.getUTCMonth())}::timestamp, ${start(1)}::timestamp),
      ('all', ${start(-11)}::timestamp, ${start(1)}::timestamp)
    ), ranked AS (
      SELECT p.period, v.brand, v.model, COUNT(*)::int AS count,
             ROW_NUMBER() OVER (PARTITION BY p.period ORDER BY COUNT(*) DESC, v.brand, v.model)::int AS rank
      FROM "Sale" s JOIN "Vehicle" v ON v.id = s."originalVehicleId"
      JOIN periods p ON s."saleDate" >= p.since AND s."saleDate" < p.until
      WHERE s."cancelledAt" IS NULL
      GROUP BY p.period, v.brand, v.model
    ) SELECT * FROM ranked WHERE rank <= 4 ORDER BY rank
  `;
  const rankings: DashboardAnalytics['rankings'] = { month: [], last: [], six: [], year: [] };
  const bestSellers: BestSeller[] = [];
  for (const { period, ...row } of rows) {
    (period === 'all' ? bestSellers : rankings[period]).push(row);
  }
  return { rankings, bestSellers };
}

async function loadStockAged(now: Date): Promise<StockAgedRow[]> {
  const thresholdDays = await appSettings.stockAgingDays();
  const cutoff = new Date(now.getTime() - thresholdDays * MS_PER_DAY);
  const rows = await prisma.vehicle.findMany({
    where: { status: 'AVAILABLE', acquisitionDate: { lt: cutoff } },
    orderBy: { acquisitionDate: 'asc' },
    take: 6,
    select: {
      id: true,
      brand: true,
      model: true,
      year: true,
      vin: true,
      licensePlate: true,
      mileage: true,
      salePrice: true,
      acquisitionDate: true,
      photos: true,
      webPublished: true,
    },
  });

  const paths = rows.map(vehiclePrincipalPath).filter((p): p is string => Boolean(p));
  let signed = new Map<string, string | null>();
  let originalUrls = new Map<string, string>();
  if (paths.length > 0) {
    try {
      const urls = await signedThumbnails(paths);
      signed = urls.thumbnails;
      originalUrls = urls.originals;
    } catch (err) {
      logger.warn({ err }, 'Failed to batch-sign stock-aged thumbnails');
    }
  }

  return rows.map((r) => ({
    id: r.id,
    brand: r.brand,
    model: r.model,
    year: r.year,
    vin: r.vin,
    licensePlate: r.licensePlate,
    mileage: r.mileage,
    salePrice: r.salePrice?.toString() ?? null,
    thumbnailUrl: vehiclePrincipalPath(r) ? (signed.get(vehiclePrincipalPath(r)!) ?? null) : null,
    thumbnailOriginalUrl: vehiclePrincipalPath(r)
      ? (originalUrls.get(vehiclePrincipalPath(r)!) ?? null)
      : null,
    daysInStock: Math.floor((now.getTime() - r.acquisitionDate.getTime()) / MS_PER_DAY),
  }));
}

export async function loadTodayTasks(actorId: string): Promise<TodayTaskRow[]> {
  const { start: todayStart, end: todayEnd } = taskDay();
  // Surface anything the user can act on today:
  //   - In progress (always, regardless of dates)
  //   - To do with due today, overdue, or a reminder today
  // Same visibility rule as the rest of the task system: own or unassigned.
  const rows = await prisma.task.findMany({
    where: {
      status: { not: 'DONE' },
      AND: [
        { OR: [{ assigneeId: null }, { assigneeId: actorId }] },
        {
          OR: [
            { status: 'IN_PROGRESS' },
            { dueDate: { gte: todayStart, lte: todayEnd } },
            { dueDate: { lt: todayStart } },
            { reminderDate: { gte: todayStart, lte: todayEnd } },
          ],
        },
      ],
    },
    orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }, { id: 'asc' }],
    include: {
      opportunity: { select: { id: true, state: true } },
      assignee: { select: { id: true, name: true } },
      vehicle: { select: { brand: true, model: true } },
    },
  });

  const top = todayAgenda(await addAppointmentTimes(prisma, rows),todayStart,todayEnd);

  return top.map((t) => ({
    id: t.id,
    title: t.title,
    opportunity: t.opportunity,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate?.toISOString() ?? null,
    dueTime: t.dueTime,
    reminderDate: t.reminderDate?.toISOString() ?? null,
    vehicle: t.vehicle ?? null,
    assignee: t.assignee ? { id: t.assignee.id, name: t.assignee.name } : null,
    isOverdue: Boolean(t.dueDate && t.dueDate < todayStart),
  }));
}

async function loadRecentActivity(
  where?: Prisma.ActivityLogWhereInput,
): Promise<RecentActivityRow[]> {
  const rows = await prisma.activityLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: { actor: { select: { id: true, name: true } } },
  });
  const contexts = await contextualActivity(prisma, rows);
  return rows.map((r, index) => ({
    id: r.id,
    type: r.type,
    entityType: r.entityType,
    entityId: r.entityId,
    message: r.message,
    ...contexts[index],
    createdAt: r.createdAt.toISOString(),
    actor: r.actor ? { id: r.actor.id, name: r.actor.name } : null,
  }));
}

export async function managerActivityScope(actorId: string): Promise<Prisma.ActivityLogWhereInput> {
  const [tasks, { access }] = await Promise.all([
    prisma.task.findMany({
      where: { OR: [{ assigneeId: actorId }, { assigneeId: null }] },
      select: { id: true },
    }),
    readPolicy('MANAGER'),
  ]);
  return {
    OR: [
      { entityType: { in: ['sale', 'customer', 'contact'] } },
      {
        entityType: 'vehicle',
        ...(access.editCatalog ? {} : { entityId: { notIn: [campaignKey, highlightsKey, '-'] } }),
      },
      { entityType: 'expense', NOT: { entityId: 'stockAgingDays' } },
      { entityType: 'task', entityId: { in: tasks.map((t) => t.id) } },
    ],
  };
}

export async function loadPersonalDashboard(actorId: string, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const [sales, todayTasks, recentActivity] = await Promise.all([
    prisma.$queryRaw<{ count: number }[]>`SELECT COUNT(*)::int AS count FROM "Sale" s
      WHERE s."cancelledAt" IS NULL AND s."saleDate" >= ${start} AND s."saleDate" < ${end}
      AND EXISTS (SELECT 1 FROM "ActivityLog" a WHERE a."entityId" = s.id
        AND a."entityType" = 'sale' AND a.type = 'SALE_CREATED' AND a."actorId" = ${actorId})`,
    loadTodayTasks(actorId),
    managerActivityScope(actorId).then(loadRecentActivity),
  ]);
  return { salesCount: sales[0]?.count ?? 0, todayTasks, recentActivity };
}

async function loadAlerts(actorId: string, now: Date): Promise<SmartAlerts> {
  const thresholdDays = await appSettings.stockAgingDays();
  const cutoff = new Date(now.getTime() - thresholdDays * MS_PER_DAY);
  const [stockAged, tasksDueOrOverdue, remindersToday, draftVehicles] = await Promise.all([
    prisma.vehicle.count({
      where: { status: 'AVAILABLE', acquisitionDate: { lt: cutoff } },
    }),
    prisma.task.count({
      where: {
        status: { not: 'DONE' },
        OR: [{ assigneeId: null }, { assigneeId: actorId }],
        AND: [taskAttentionWhere('due', now)],
      },
    }),
    prisma.task.count({
      where: {
        status: { not: 'DONE' },
        OR: [{ assigneeId: null }, { assigneeId: actorId }],
        AND: [taskAttentionWhere('reminders', now)],
      },
    }),
    prisma.vehicle.count({ where: { status: 'DRAFT' } }),
  ]);
  return {
    stockAged,
    stockAgingDays: thresholdDays,
    tasksDueOrOverdue,
    remindersToday,
    draftVehicles,
  };
}

export async function loadDashboard(actorId: string, now = new Date()): Promise<DashboardPayload> {
  const asOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(now);
  const calendar = new Date(asOf + 'T00:00:00Z');
  const [history, leaders, stockAged, todayTasks, recentActivity, alerts, stock, opportunities] =
    await Promise.all([
      loadBuckets(calendar),
      loadBestSellers(calendar),
      loadStockAged(now),
      loadTodayTasks(actorId),
      loadRecentActivity(),
      loadAlerts(actorId, now),
      currentStock(now),
      openOpportunities(actorId, calendar),
    ]);

  const { buckets, previous, days } = history;
  const { rankings, bestSellers } = leaders;
  const fiscalVat = await loadVatSummary(
    new Date(Date.UTC(calendar.getUTCFullYear(), calendar.getUTCMonth() - 11, 1)),
    new Date(Date.UTC(calendar.getUTCFullYear(), calendar.getUTCMonth() + 1, 1)),
  );
  for (let i = 0; i < buckets.length; i++) {
    const month = new Date(Date.UTC(calendar.getUTCFullYear(), calendar.getUTCMonth() - 11 + i, 1))
      .toISOString()
      .slice(0, 7);
    buckets[i]!.vat = Number(fiscalVat.months.find((r) => r.month === month)?.payable ?? 0);
  }
  const kpis = buildKpis(buckets);
  const salesChart = buildSalesChart(buckets, calendar);

  return {
    analytics: { asOf, days, previous, rankings, stock },
    opportunities,
    fiscalVat,
    kpis,
    salesChart,
    bestSellers,
    stockAged,
    todayTasks,
    recentActivity,
    alerts,
  };
}
