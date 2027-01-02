import type { SaleDetailResponse } from '$lib/server/sales';

export function saleState(
  sale: Pick<
    SaleDetailResponse,
    'id' | 'cancelledAt' | 'deliveryDate' | 'deliveryStatus' | 'financeExpected' | 'receipts'
  >,
) {
  return {
    id: sale.id,
    cancelled: !!sale.cancelledAt,
    deliveryDate: sale.deliveryDate?.slice(0, 10) ?? '',
    deliveryStatus: sale.deliveryStatus,
    financeExpected: sale.financeExpected,
    receipts: (sale.receipts ?? []).map(({ id, voidReason }) => ({ id, voided: !!voidReason })),
  };
}

export type SaleState = ReturnType<typeof saleState>;
export type SaleChange =
  | { type: 'receipt' | 'void'; id: string }
  | { type: 'finance'; amount: string }
  | { type: 'delivery'; status: string; date: string };

export function confirmsChange(snapshot: SaleState, saleId: string, change: SaleChange) {
  if (snapshot.id !== saleId || snapshot.cancelled) return false;
  switch (change.type) {
    case 'delivery':
      return snapshot.deliveryStatus === change.status && snapshot.deliveryDate === change.date;
    case 'finance':
      return change.amount === ''
        ? snapshot.financeExpected == null
        : snapshot.financeExpected != null &&
            Number(snapshot.financeExpected) === Number(change.amount);
    default:
      return snapshot.receipts.some(
        (row) => row.id === change.id && row.voided === (change.type === 'void'),
      );
  }
}
