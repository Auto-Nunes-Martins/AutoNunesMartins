import { z } from 'zod';

export const receiptMethods = {
  TRANSFER: 'Transferência',
  CARD: 'Cartão',
  CASH: 'Numerário',
  OTHER: 'Outro',
} as const;
export const receiptPayers = { CUSTOMER: 'Cliente', LENDER: 'Financeira' } as const;
const money = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Indique um montante em euros com até duas casas decimais.');
export const saleReceiptSchema = z.object({
  id: z.string().uuid(),
  amount: money.refine((value) => Number(value) > 0, 'O montante deve ser superior a zero.'),
  receivedOn: z.string().date(),
  kind: z.enum(['PAYMENT', 'DEPOSIT']),
  payer: z.enum(['CUSTOMER', 'LENDER']),
  method: z.enum(['TRANSFER', 'CARD', 'CASH', 'OTHER']),
  reference: z.string().trim().max(120).default(''),
});
export const saleFinanceSchema = z.object({ amount: money.nullable(), previous: money.nullable() });
export const openingReceiptsSchema = z.object({
  financeExpected: money.nullable(),
  payments: z.array(saleReceiptSchema).max(100).refine(
    rows => new Set(rows.map(row => row.id)).size === rows.length,
    'Um recebimento está repetido.',
  ),
}).strict();
export type SaleReceiptInput = z.infer<typeof saleReceiptSchema>;
export type SaleReceiptEntry = Omit<SaleReceiptInput, 'reference'> & {
  reference: string | null;
  recordedByName: string;
  recordedByImageUrl?: string | null;
  voidReason: string | null;
};

/** Integer cents throughout, including the preview before a receipt is saved. */
export function receiptBalance(
  price: string,
  allowance: string,
  finance: string | null,
  receipts: ReadonlyArray<Pick<SaleReceiptEntry, 'amount' | 'payer'> & {voidReason?: string | null}>,
) {
  const cents = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return Number(whole + fraction.padEnd(2, '0'));
  };
  const net = cents(price) - cents(allowance);
  let customerPaid = 0,
    lenderPaid = 0;
  for (const receipt of receipts) {
    if (receipt.voidReason) continue;
    if (receipt.payer === 'LENDER') lenderPaid += cents(receipt.amount);
    else customerPaid += cents(receipt.amount);
  }
  const paid = customerPaid + lenderPaid;
  const remaining = net - paid;
  const lenderRemaining = finance === null ? null : cents(finance) - lenderPaid;
  return {
    net,
    paid,
    remaining,
    customerPaid,
    lenderPaid,
    lenderRemaining,
    customerRemaining: lenderRemaining === null ? null : remaining - lenderRemaining,
  };
}

export function openingBalanceError(balance: ReturnType<typeof receiptBalance>) {
  // A more valuable trade-in can legitimately leave credit with the customer.
  if (balance.paid > Math.max(0, balance.net))
    return 'Os recebimentos excedem o preço de venda após a retoma.';
  if (balance.lenderRemaining !== null && balance.lenderRemaining < 0)
    return 'O total a cargo da financeira é inferior ao que já pagou.';
  if ((balance.lenderRemaining ?? 0) > Math.max(0, balance.remaining))
    return 'A parte da financeira excede o saldo por receber.';
  return null;
}
