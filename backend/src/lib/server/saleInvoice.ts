import { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { cache } from '../data/cache.js';
import { lockSaleAccount, SaleAccountError } from './saleAccounts.js';

export const invoiceLimit = 4 * 1024 * 1024;
export type OfficialInvoice = { number: string; pdf: Buffer };

function validateInvoice({ number, pdf }: OfficialInvoice) {
  if (!number.trim() || number.length > 80 || /[\x00-\x1f\x7f]/.test(number))
    throw new SaleAccountError(400, 'Indique o número oficial da fatura (até 80 caracteres).');
  if (
    !Buffer.isBuffer(pdf) ||
    pdf.length > invoiceLimit ||
    pdf.subarray(0, 5).toString() !== '%PDF-' ||
    !pdf.subarray(-1024).includes(Buffer.from('%%EOF'))
  )
    throw new SaleAccountError(400, 'Escolha o PDF da fatura, até 4 MB.');
}

export async function saveOfficialInvoice(
  id: string,
  document: OfficialInvoice,
  source: 'manual' | 'provider',
  actor: string,
) {
  validateInvoice(document);
  const officialNumber = document.number.trim();
  const numberKey = officialNumber.toUpperCase().replace(/\s+/g, ' ');
  try {
    await prisma.$transaction(async (tx) => {
      const sale = await lockSaleAccount(tx, id);
      const invoice = await tx.saleInvoice.findUnique({ where: { saleId: id } });
      if (invoice?.status === 'LINKED') {
        if (invoice.numberKey === numberKey && invoice.pdf?.equals(document.pdf)) return;
        throw new SaleAccountError(409, 'Esta venda já tem uma fatura associada.');
      }
      if (source === 'manual' && (sale.cancelledAt || invoice?.status === 'VERIFY'))
        throw new SaleAccountError(
          409,
          'Confirme o estado da venda e da emissão antes de associar a fatura.',
        );
      if (source === 'provider' && invoice?.status !== 'VERIFY')
        throw new SaleAccountError(409, 'Pedido de emissão não encontrado.');
      const data = {
        status: 'LINKED',
        officialNumber,
        numberKey,
        pdf: document.pdf,
        linkedBy: actor,
        linkedAt: new Date(),
      };
      await tx.saleInvoice.upsert({
        where: { saleId: id },
        create: { saleId: id, ...data },
        update: data,
      });
      // Sales-list caches use the Sale row version to invalidate search results.
      await tx.sale.update({ where: { id }, data: { updatedAt: new Date() } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw new SaleAccountError(409, 'Este número de fatura já está associado a outra venda.');
    throw error;
  }
  cache.clearPrefix('search:');
}

/** A provider must enforce this key on issue AND support lookup by the same key. */
export interface InvoiceProvider {
  issue(saleId: string, idempotencyKey: string): Promise<OfficialInvoice>;
  lookup(idempotencyKey: string): Promise<OfficialInvoice | null>;
}

/** No worker is enabled until the provider's idempotency contract is verified. */
export async function processSaleInvoice(id: string, provider?: InvoiceProvider) {
  if (!provider) return 'UNCONFIGURED';
  const action = await prisma.$transaction(async (tx) => {
    const sale = await lockSaleAccount(tx, id);
    const invoice = await tx.saleInvoice.findUnique({
      where: { saleId: id },
      select: { status: true },
    });
    if (!invoice || invoice.status === 'LINKED') return 'SKIP';
    if (invoice.status === 'VERIFY') return 'LOOKUP';
    if (sale.cancelledAt) return 'SKIP';
    await tx.saleInvoice.update({ where: { saleId: id }, data: { status: 'VERIFY' } });
    return 'ISSUE';
  });
  if (action === 'SKIP') return 'SKIPPED';
  const key = 'sale-invoice/' + id;
  // Persist VERIFY before network I/O. Timeouts, process exits and inconclusive
  // lookups leave it there; none can cause a second issue call.
  const document = action === 'ISSUE' ? await provider.issue(id, key) : await provider.lookup(key);
  if (!document) return 'VERIFY';
  await saveOfficialInvoice(id, document, 'provider', 'provider');
  return 'LINKED';
}
