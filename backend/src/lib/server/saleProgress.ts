import { receiptBalance, pendingDocFlagsSchema, pendingSaleDocuments } from '@anm/types';
import Decimal from 'decimal.js';
import type { Prisma } from '@prisma/client';

// Only read the active receipts. A missing review, even on an old sale with no
// recorded payments, is not evidence that the full sale price is outstanding.
export const progressFields = {
  id: true,
  deliveryDate: true,
  salePrice: true,
  financeExpected: true,
  receiptsReviewed: true,

  vehicle: { select: { pendingDocFlags: true } },
  tradeIn: { select: { allowanceValue: true } },
  receipts: { where: { voidedAt: null }, select: { amount: true, payer: true } },
} as const satisfies Prisma.SaleSelect;

export function saleProgress(row: Prisma.SaleGetPayload<{ select: typeof progressFields }>) {
  const flags = pendingDocFlagsSchema.safeParse(row.vehicle.pendingDocFlags);
  const documents = flags.success ? pendingSaleDocuments(flags.data) : null;
  const reviewed =
    row.receiptsReviewed && row.receipts.every((r) => ['CUSTOMER', 'LENDER'].includes(r.payer));
  const balance = reviewed
    ? receiptBalance(
        row.salePrice.toFixed(2),
        row.tradeIn?.allowanceValue.toFixed(2) ?? '0',
        row.financeExpected?.toFixed(2) ?? null,
        row.receipts.map((r) => ({
          amount: r.amount.toFixed(2),
          payer: r.payer as 'CUSTOMER' | 'LENDER',
        })),
      )
    : null;

  return {
    documents,
    remaining: balance?.remaining ?? null,
    lender: balance?.lenderRemaining ?? null,
    customer: balance?.customerRemaining ?? null,
  };
}

// Only receipts already reviewed can reduce the amount still to collect.
// Never offset one sale's credit against another buyer's balance.
export type BalanceFilter = 'DUE' | 'UNVERIFIED' | 'CREDIT' | 'SETTLED';
export function balanceGroup(remaining: number | null | undefined): BalanceFilter {
  return remaining == null
    ? 'UNVERIFIED'
    : remaining > 0
      ? 'DUE'
      : remaining < 0
        ? 'CREDIT'
        : 'SETTLED';
}

export function collectionsFor(rows: ReadonlyArray<{ progress?: { remaining: number | null } }>) {
  const count = { DUE: 0, UNVERIFIED: 0, CREDIT: 0, SETTLED: 0 };
  let cents = new Decimal(0);
  for (const { progress } of rows) {
    const value = progress?.remaining;
    count[balanceGroup(value)]++;
    if (value != null && value > 0) cents = cents.plus(value);
  }
  return {
    count,
    amountDue: count.UNVERIFIED === rows.length ? null : cents.div(100).toFixed(2),
  };
}
