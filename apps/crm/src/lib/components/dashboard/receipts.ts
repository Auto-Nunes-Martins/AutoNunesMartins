import type { SalesChartData } from '$lib/server/dashboard';

// Receipts belong to the selected sales, regardless of the day the money came in.
// A missing ledger is different from a reviewed ledger with zero outstanding.
export function receiptsFor(
  chart: Pick<
    SalesChartData,
    'monthKeys' | 'received' | 'due' | 'unreviewed' | 'tradeIns' | 'credits' | 'unreviewedValue'
  >,
  months: string[],
) {
  const { received, due, unreviewed } = chart;
  if (!received || !due || !unreviewed || !months.length) return null;
  let paid = 0,
    pending = 0,
    reviews = 0;
  for (const month of months) {
    const index = chart.monthKeys.indexOf(month);
    const settled = received[index],
      balance = due[index],
      unresolved = unreviewed[index];
    if (
      settled == null ||
      balance == null ||
      unresolved == null ||
      ![settled, balance, unresolved].every(Number.isFinite)
    )
      return null;
    paid += Math.round(settled * 100);
    pending += Math.round(balance * 100);
    reviews += unresolved;
  }
  // Older backends lack this breakdown. An unknown amount is not zero.
  function sum(entries: number[] | undefined) {
    if (!entries) return;
    let cents = 0;
    for (const key of months) {
      const amount = entries[chart.monthKeys.indexOf(key)];
      if (amount == null || !Number.isFinite(amount)) return;
      cents += Math.round(amount * 100);
    }
    return cents / 100;
  }
  const credits = sum(chart.credits);
  return {
    credits,
    tradeIns: sum(chart.tradeIns),
    unreviewedValue: sum(chart.unreviewedValue),
    received: paid / 100,
    due: pending / 100,
    unreviewed: reviews,
    share: reviews || credits || paid + pending <= 0 ? null : paid / (paid + pending),
  };
}
