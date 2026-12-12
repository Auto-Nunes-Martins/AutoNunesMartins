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
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string | null;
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

export interface DashboardPayload {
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

function startOfToday(): Date {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}
function endOfToday(): Date {
  const t = new Date();
  t.setHours(23, 59, 59, 999);
  return t;
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

interface MonthlyBucket {
  count: number;
  revenue: number;
  profit: number;
  commission: number;
  vat: number;
  operatingExpenses: number;
}

/**
 * Sale and operating-expense aggregates for the last 12 months.
 * Replaces what used to be ~18 separate Prisma queries (12 for the chart,
 * 6 for sparklines, 2 KPI period queries).
 */
async function loadMonthlyBuckets(now: Date): Promise<MonthlyBucket[]> {
  const earliestMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const endMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  interface Row {
    month: Date;
    sold: bigint;
    revenue: Prisma.Decimal | null;
    profit: Prisma.Decimal | null;
    commission: Prisma.Decimal | null;
    vat: Prisma.Decimal | null;
  }

  const rows = await prisma.$queryRaw<Row[]>`
    SELECT
      date_trunc('month', "saleDate")::timestamp AS month,
      COUNT(*)::bigint                            AS sold,
      SUM("salePrice")                            AS revenue,
      SUM("realProfit")                           AS profit,
      SUM("commission")                           AS commission,
      SUM("vatAmount")                            AS vat
    FROM "Sale"
    WHERE "saleDate" >= ${earliestMonth} AND "saleDate" < ${endMonth} AND "cancelledAt" IS NULL
    GROUP BY date_trunc('month', "saleDate")
    ORDER BY month ASC
  `;

  const expenses = await prisma.$queryRaw<
    { month: Date; amount: Prisma.Decimal }[]
  >`SELECT date_trunc('month', "date")::timestamp AS month, SUM("amount") AS amount FROM "OperationalExpense" WHERE "date" >= ${earliestMonth} AND "date" < ${endMonth} GROUP BY date_trunc('month', "date")`;
  const expenseByKey = new Map(
    expenses.map((row) => [row.month.toISOString().slice(0, 7), Number(row.amount.toString())]),
  );
  const byKey = new Map<string, MonthlyBucket>();
  for (const r of rows) {
    const k = r.month.toISOString().slice(0, 7);
    byKey.set(k, {
      count: Number(r.sold),
      revenue: r.revenue ? Number(r.revenue.toString()) : 0,
      profit: r.profit ? Number(r.profit.toString()) : 0,
      commission: r.commission ? Number(r.commission.toString()) : 0,
      vat: r.vat ? Number(r.vat.toString()) : 0,
      operatingExpenses: expenseByKey.get(k) ?? 0,
    });
  }

  // Materialise 12 contiguous months with zeros where no rows existed
  const buckets: MonthlyBucket[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const k = d.toISOString().slice(0, 7);
    buckets.push(
      byKey.get(k) ?? {
        count: 0,
        revenue: 0,
        profit: 0,
        commission: 0,
        vat: 0,
        operatingExpenses: expenseByKey.get(k) ?? 0,
      },
    );
  }
  return buckets;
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

async function loadBestSellers(now: Date): Promise<BestSeller[]> {
  const twelveMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const endMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  interface Row {
    brand: string;
    model: string;
    count: bigint;
  }

  // Single SQL groupBy — replaces the previous fetch-all-then-tally pattern.
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT v."brand", v."model", COUNT(*)::bigint AS count
    FROM "Sale" s
    JOIN "Vehicle" v ON v."id" = s."originalVehicleId"
    WHERE s."saleDate" >= ${twelveMonthsAgo} AND s."saleDate" < ${endMonth} AND s."cancelledAt" IS NULL
    GROUP BY v."brand", v."model"
    ORDER BY count DESC
    LIMIT 4
  `;

  return rows.map((r, i) => ({
    rank: i + 1,
    brand: r.brand,
    model: r.model,
    count: Number(r.count),
  }));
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
  const todayStart = startOfToday();
  const todayEnd = endOfToday();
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
    // Over-fetch then sort in-memory: status enum doesn't have a natural order
    // suitable for "in-progress first" in Prisma; doing it client-side is cheap.
    orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }],
    take: 30,
    include: { assignee: { select: { id: true, name: true } } },
  });

  const PRIORITY_RANK: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  rows.sort((a, b) => {
    const group = (task: typeof a) =>
      task.dueDate && task.dueDate < todayStart
        ? 0
        : task.dueDate && task.dueDate <= todayEnd
          ? 1
          : 2;
    if (group(a) !== group(b)) return group(a) - group(b);
    // IN_PROGRESS first
    const aIp = a.status === 'IN_PROGRESS' ? 0 : 1;
    const bIp = b.status === 'IN_PROGRESS' ? 0 : 1;
    if (aIp !== bIp) return aIp - bIp;
    // Then by priority
    const pa = PRIORITY_RANK[a.priority] ?? 99;
    const pb = PRIORITY_RANK[b.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    // Then by due date (overdue / earliest first)
    const da = a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
    const db = b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
    return da - db;
  });
  const top = rows.slice(0, 8);

  return top.map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate?.toISOString() ?? null,
    assignee: t.assignee ? { id: t.assignee.id, name: t.assignee.name } : null,
    isOverdue: Boolean(t.dueDate && t.dueDate < todayStart),
  }));
}

async function loadRecentActivity(where?: Prisma.ActivityLogWhereInput): Promise<RecentActivityRow[]> {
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
    prisma.task.findMany({ where: { OR: [{ assigneeId: actorId }, { assigneeId: null }] }, select: { id: true } }),
    readPolicy('MANAGER'),
  ]);
  return { OR: [
    { entityType: { in: ['sale', 'customer', 'contact'] } },
    { entityType: 'vehicle', ...(access.editCatalog ? {} : {entityId:{notIn:[campaignKey,highlightsKey,'-']}}) },
    { entityType: 'expense', NOT: { entityId: 'stockAgingDays' } },
    { entityType: 'task', entityId: { in: tasks.map(t => t.id) } },
  ] };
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
  // Parallel fan-out — about 6 queries total instead of the previous ~25.
  const [buckets, bestSellers, stockAged, todayTasks, recentActivity, alerts] = await Promise.all([
    loadMonthlyBuckets(now),
    loadBestSellers(now),
    loadStockAged(now),
    loadTodayTasks(actorId),
    loadRecentActivity(),
    loadAlerts(actorId, now),
  ]);

  const fiscalVat = await loadVatSummary(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1)),
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
  );
  for (let i = 0; i < buckets.length; i++) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1))
      .toISOString()
      .slice(0, 7);
    buckets[i]!.vat = Number(fiscalVat.months.find((r) => r.month === month)?.payable ?? 0);
  }
  const kpis = buildKpis(buckets);
  const salesChart = buildSalesChart(buckets, now);

  return {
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
