import { receiptBalance, pendingDocFlagsSchema, pendingSaleDocuments } from '@anm/types';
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
