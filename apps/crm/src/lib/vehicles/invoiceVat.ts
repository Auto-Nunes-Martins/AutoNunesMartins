import { normalizeDecimal } from '$lib/forms/numericField';

export const invoiceVatRate = 23;

export function calculateInvoiceVat(total: string): string | null {
  const amount = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalizeDecimal(total));
  if (!amount) return null;

  const cents = BigInt(amount[1] + (amount[2] ?? '').padEnd(2, '0'));
  const rate = BigInt(invoiceVatRate);
  const divisor = 100n + rate;
  // The invoice total is gross. Calculate the VAT share and round half up in cents.
  const vat = (cents * rate + divisor / 2n) / divisor;
  return `${vat / 100n}.${String(vat % 100n).padStart(2, '0')}`;
}
