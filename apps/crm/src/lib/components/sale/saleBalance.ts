import { receiptBalance } from '@anm/types';
import type { SaleDetailResponse } from '$lib/server/sales';

export function saleBalance(sale: SaleDetailResponse) {
  const values = receiptBalance(
    sale.salePrice,
    sale.tradeIn?.allowanceValue ?? '0',
    sale.financeExpected ?? null,
    sale.receipts ?? [],
  );
  const title = !sale.receiptsReviewed
    ? 'Saldo por confirmar'
    : values.remaining < 0
      ? 'Crédito a rever'
      : values.remaining === 0
        ? 'Liquidado'
        : 'Por receber';
  return { ...values, title };
}
export type SaleBalance = ReturnType<typeof saleBalance>;
