import type { DashboardBucket, DashboardPayload } from '$lib/server/dashboard';
import { formatEUR, formatInt } from '$lib/utils/format';

export const periods = [
  ['month', 'Este mês'],
  ['last', 'Mês passado'],
  ['six', '6 meses'],
  ['year', 'Este ano'],
  ['all', '12 meses'],
] as const;
export type Period = (typeof periods)[number][0];
export const metrics = [
  ['revenue', 'Faturação'],
  ['count', 'Vendas'],
  ['profit', 'Lucro das vendas'],
  ['result', 'Resultado'],
] as const;
export type Metric = (typeof metrics)[number][0];
export const metricValue = (key: Metric, value: number) =>
  key === 'count' ? formatInt(value) : formatEUR(value);

/** Leave cents visible whenever they carry information. */
export const chartMoney = (value: number) => formatEUR(value).replace(/,00(?=\s*€$)/, '');

/** The operational expense is a bridge from profit to result, not a third
 * absolute bar. Both endpoints and zero have to fit even in a loss month. */
export function resultBridge(profit: number, result: number) {
  const floor = Math.min(0, profit, result);
  const range = Math.max(0, profit, result) - floor || 1;
  const position = (n: number) => ((n - floor) / range) * 100;
  const zero = position(0);
  const before = position(profit);
  const after = position(result);
  return {
    zero,
    bars: [
      [zero, before],
      [before, after],
      [zero, after],
    ].map(([start = 0, end = 0]) => ({
      bottom: Math.min(start, end),
      height: Math.abs(end - start),
      end,
    })),
  };
}

const short = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });
function monthLabel(key: string, full = false) {
  const name = short.format(new Date(key + '-01T00:00:00Z')).replace('.', '');
  return name.charAt(0).toUpperCase() + name.slice(1) + (full ? ' ' + key.slice(0, 4) : '');
}
function rangeLabel(rows: DashboardBucket[]) {
  const first = rows[0]!.key;
  const last = rows.at(-1)!.key;
  if (first === last) return monthLabel(first, true);
  return monthLabel(first, first.slice(0, 4) !== last.slice(0, 4)) + ' – ' + monthLabel(last, true);
}
const cents = (amount: number) => Math.round(amount * 100);
export function totals(rows: DashboardBucket[]) {
  const sum = (field: 'revenue' | 'profit' | 'commission' | 'operatingExpenses') =>
    rows.reduce((acc, r) => acc + cents(r[field]), 0);
  const count = rows.reduce((acc, r) => acc + r.count, 0);
  const revenue = sum('revenue');
  const profit = sum('profit');
  const expenses = sum('operatingExpenses');
  return {
    count,
    revenue: revenue / 100,
    profit: profit / 100,
    commission: sum('commission') / 100,
    expenses: expenses / 100,
    result: (profit - expenses) / 100,
    resultMargin: revenue > 0 ? ((profit - expenses) * 100) / revenue : null,
    unitResult: count ? (profit - expenses) / count / 100 : null,
    margin: revenue > 0 ? (profit * 100) / revenue : null,
    ticket: count ? revenue / count / 100 : null,
    unitProfit: count ? profit / count / 100 : null,
  };
}

function daysIn(key: string) {
  const start = new Date(key + '-01T00:00:00Z');
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
}

/** Scope a ledger link to a single calendar bucket without changing the report period. */
export function bucketQuery(key: string) {
  return key.length === 7
    ? '?dateFrom=' + key + '-01&dateTo=' + key + '-' + daysIn(key)
    : '?dateFrom=' + key + '&dateTo=' + key;
}

export function performanceFor(data: DashboardPayload, period: Period) {
  const { salesChart: chart, analytics } = data;
  const months = chart.monthKeys.map((key, i) => ({
    key,
    count: chart.sold[i]!,
    revenue: chart.revenue[i]!,
    profit: chart.profit[i]!,
    commission: chart.commission[i]!,
    operatingExpenses: chart.operatingExpenses[i]!,
  }));
  const year = months.at(-1)!.key.slice(0, 4);
  const length =
    period === 'six'
      ? 6
      : period === 'all'
        ? 12
        : period === 'year'
          ? months.filter((m) => m.key.startsWith(year)).length
          : 1;
  const stop = months.length - (period === 'last' ? 1 : 0);
  const rows = months.slice(stop - length, stop);
  const history = [...(analytics?.previous ?? []), ...months];
  const end = history.length - months.length + stop - (period === 'year' ? 12 : length);
  const before = end >= length ? history.slice(end - length, end) : [];
  const first = rows[0]!.key;
  const last = rows.at(-1)!.key;
  const daily = (period === 'month' || period === 'last') && !!analytics;
  const days = new Map(analytics?.days.map((row) => [row.key, row]));
  // Stop at today rather than drawing an artificial drop to zero through month end.
  // Keep any already recorded later entries visible so the points reconcile to the total.
  const dayCount = analytics?.asOf?.startsWith(first)
    ? Math.max(
        Number(analytics.asOf.slice(-2)),
        ...analytics.days
          .filter((row) => row.key.startsWith(first))
          .map((row) => Number(row.key.slice(-2))),
      )
    : daysIn(first);
  const series = daily
    ? Array.from({ length: dayCount }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        const key = first + '-' + day;
        const point = days.get(key);
        const prior = before[0]?.key;
        const former = days.get(prior + '-' + day);
        const comparison = prior && i < daysIn(prior) ? totals(former ? [former] : []) : null;
        return {
          key,
          comparison,
          label: day,
          title: day + ' ' + monthLabel(first, true),
          ...totals(point ? [point] : []),
        };
      })
    : rows.map((row, i) => ({
        comparison: before[i] ? totals([before[i]]) : null,
        key: row.key,
        label: monthLabel(row.key),
        title: monthLabel(row.key, true),
        ...totals([row]),
      }));
  // A full earlier month is not a like-for-like growth baseline while the
  // last month is still in progress. Keep both series available for inspection.
  const asOf = analytics?.asOf;
  const partial =
    asOf?.startsWith(last + '-') && Number(asOf.slice(-2)) < daysIn(last)
      ? Number(asOf.slice(-2)) + ' ' + monthLabel(last, true)
      : null;
  const taxReview = chart.taxReview?.slice(stop - length, stop);
  return {
    period,
    partial,
    taxReview:
      taxReview?.length === rows.length && taxReview.every(Number.isFinite)
        ? taxReview.reduce((total, count) => total + count, 0)
        : null,
    daily,
    series,
    label: rangeLabel(rows),
    span: partial
      ? (first === last
          ? 'Até '
          : monthLabel(first, first.slice(0, 4) !== last.slice(0, 4)).replaceAll(' ', '\u00a0') +
            ' a ') + partial.replaceAll(' ', '\u00a0')
      : rangeLabel(rows)
          .split(' – ')
          .map((s) => s.replaceAll(' ', '\u00a0'))
          .join(' – '),
    current: totals(rows),
    previous: before.length ? totals(before) : null,
    previousLabel: before.length ? rangeLabel(before) : '',
    months: rows.map((row) => row.key),
    sellers: period === 'all' ? data.bestSellers : analytics?.rankings[period],
    query: '?dateFrom=' + first + '-01&dateTo=' + last + '-' + daysIn(last),
  };
}
export type Performance = ReturnType<typeof performanceFor>;

/** When no date has been chosen, lead with the last movement of this measure.
 * An explicit date (including zero activity) always wins. */
export function readingIndex(
  report: Pick<Performance, 'series' | 'daily'>,
  metric: Metric,
  selected: string,
) {
  const { series, daily } = report;
  const picked = series.findIndex((row) => row.key === selected);
  if (picked >= 0) return picked;
  if (daily) {
    for (let i = series.length - 1; i >= 0; i--) if (series[i]![metric] !== 0) return i;
  }
  return series.length - 1;
}
