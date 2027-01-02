import { describe, expect, it } from 'vitest';
import type { DashboardPayload } from '$lib/server/dashboard';
import {
  bucketQuery,
  chartMoney,
  performanceFor,
  readingIndex,
  resultBridge,
  totals,
} from './performance';
import { salesChartGeometry } from './salesChartGeometry';

const bucket = {
  count: 1,
  revenue: 15.15,
  profit: 1.53,
  commission: 0.13,
  operatingExpenses: 0.25,
};
const keys = Array.from({ length: 24 }, (_, i) =>
  new Date(Date.UTC(2024, 2 - i, 1)).toISOString().slice(0, 7),
).reverse();
const fill = (n: number) => keys.slice(12).map(() => n);
const data = {
  salesChart: {
    monthKeys: keys.slice(12),
    sold: fill(1),
    profit: fill(bucket.profit),
    revenue: fill(bucket.revenue),
    commission: fill(bucket.commission),
    operatingExpenses: fill(bucket.operatingExpenses),
  },
  analytics: {
    asOf: '2024-03-03',
    previous: keys.slice(0, 12).map((key) => ({ ...bucket, key })),
    days: ['2024-01-31', '2024-02-29', '2024-03-01'].map((key) => ({ ...bucket, key })),
    stock: [],
    rankings: { month: [], last: [], six: [], year: [] },
  },
  bestSellers: [],
} as unknown as DashboardPayload;

describe('dashboard analysis', () => {
  it('starts on the last relevant day without overriding a chosen day or turning a month into a day', () => {
    const month = performanceFor(data, 'month');
    expect(readingIndex(month, 'revenue', '')).toBe(0);
    expect(readingIndex(month, 'revenue', '2024-03-03')).toBe(2);
    month.series[1]!.result = -1;
    expect(readingIndex(month, 'result', '')).toBe(1);
    expect(readingIndex(month, 'count', '')).toBe(0);
    month.series[0]!.count = 0;
    expect(readingIndex(month, 'count', '')).toBe(2);
    expect(readingIndex({ ...month, daily: false }, 'result', '')).toBe(2);
  });
  it('keeps expense bridges connected across the baseline including losses, refunds and zero', () => {
    for (const [profit, result] of [
      [100, 60],
      [50, -50],
      [-40, -100],
      [-50, 50],
      [0, 0],
      [0, -20],
      [10, 10],
    ] as const) {
      const { zero, bars } = resultBridge(profit, result);
      const delta = bars[1]!;
      expect(delta.bottom).toBe(Math.min(bars[0]!.end, bars[2]!.end));
      expect(delta.bottom + delta.height).toBeCloseTo(Math.max(bars[0]!.end, bars[2]!.end));
      expect(delta.height === 0).toBe(result === profit);
      expect(bars[2]!.end < zero).toBe(result < 0);
      for (const bar of bars) {
        expect(bar.bottom).toBeGreaterThanOrEqual(0);
        expect(bar.bottom + bar.height).toBeLessThanOrEqual(100);
      }
    }
    expect(chartMoney(20)).not.toContain(',00');
    expect(chartMoney(20.01)).toContain(',01');
  });
  it('opens the exact calendar interval selected in the chart', () => {
    expect(bucketQuery('2024-02')).toBe('?dateFrom=2024-02-01&dateTo=2024-02-29');
    expect(bucketQuery('2026-03-29')).toBe('?dateFrom=2026-03-29&dateTo=2026-03-29');
  });
  it('uses the equivalent calendar months for this year and contiguous rolling ranges otherwise', () => {
    const year = performanceFor(data, 'year');
    expect(year.months).toEqual(['2024-01', '2024-02', '2024-03']);
    expect(year.previousLabel).toBe('Jan – Mar 2023');
    expect(year.previous?.count).toBe(3);
    const six = performanceFor(data, 'six');
    expect(six.query).toBe('?dateFrom=2023-10-01&dateTo=2024-03-31');
    expect(six.current).toMatchObject({ count: 6, revenue: 90.9, result: 7.68, commission: 0.78 });
    expect(performanceFor(data, 'all').previous?.count).toBe(12);
  });
  it('stops at today, fills missing days and handles leap days', () => {
    const month = performanceFor(data, 'month');
    expect(month.series.map((p) => p.count)).toEqual([1, 0, 0]);
    expect(month.partial).toBe('3 Mar 2024');
    expect(performanceFor(data, 'six').partial).toBe(month.partial);
    expect(performanceFor(data, 'last').partial).toBeNull();
    expect(month.taxReview).toBeNull();
    const counts = Array(12).fill(0);
    counts[5] = 3;
    counts[11] = 1;
    const known = { ...data, salesChart: { ...data.salesChart, taxReview: counts } };
    expect(performanceFor(known, 'six').taxReview).toBe(1);
    expect(performanceFor(known, 'all').taxReview).toBe(4);
    expect(performanceFor(known, 'last').taxReview).toBe(0);
    const last = performanceFor(data, 'last');
    expect(last.series).toHaveLength(29);
    expect(last.series.at(-1)?.result).toBe(1.28);
    expect(last.query).toContain('dateTo=2024-02-29');
  });
  it('distinguishes no sales from zero money and computes a weighted margin', () => {
    expect(totals([])).toMatchObject({
      ticket: null,
      margin: null,
      unitProfit: null,
      unitResult: null,
      resultMargin: null,
      revenue: 0,
    });
    const result = totals([
      { ...bucket, key: 'a' },
      { ...bucket, key: 'b', revenue: 84.85, profit: -3.53 },
    ]);
    expect(result).toMatchObject({
      margin: -2,
      unitProfit: -1,
      ticket: 50,
      result: -2.5,
      resultMargin: -2.5,
      unitResult: -1.25,
    });
  });
  it('plots losses below zero and gives both series the same scale', () => {
    const a = salesChartGeometry([-12.55, 0, 1], [500]);
    const b = salesChartGeometry([500], [-12.55, 0, 1]);
    expect(a.ticks).toEqual(b.ticks);
    expect(a.ticks).toContain(0);
    expect(a.points[0]!.y).toBeGreaterThan(a.points[1]!.y);
    expect(a.points[1]!.y).toBeGreaterThan(a.points[2]!.y);
  });
});
