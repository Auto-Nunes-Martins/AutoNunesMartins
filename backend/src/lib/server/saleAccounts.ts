import type { Prisma, SaleReceipt } from '@prisma/client';
import { receiptBalance, type SaleReceiptEntry, type SaleReceiptInput } from '@anm/types';
import { prisma } from '../../db.js';
import { lockVehicle } from './saleFinancials.js';

export class SaleAccountError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function lockSaleAccount(tx: Prisma.TransactionClient, id: string) {
  const ref = await tx.sale.findUnique({ where: { id }, select: { originalVehicleId: true } });
  if (!ref) throw new SaleAccountError(404, 'Venda não encontrada.');
  await lockVehicle(tx, ref.originalVehicleId);
  const sale = await tx.sale.findUnique({
    where: { id },
    select: {
      salePrice: true,
      financeExpected: true,
      cancelledAt: true,
      tradeIn: { select: { allowanceValue: true } },
    },
  });
  if (!sale) throw new SaleAccountError(404, 'Venda não encontrada.');
  return sale;
}

export function receiptEntry(row: SaleReceipt): SaleReceiptEntry {
  return {
    id: row.id,
    amount: row.amount.toFixed(2),
    receivedOn: row.receivedOn.toISOString().slice(0, 10),
    method: row.method as SaleReceiptEntry['method'],
    payer: row.payer as SaleReceiptEntry['payer'],
    kind: row.kind as SaleReceiptEntry['kind'],
    reference: row.reference,
    recordedByName: row.recordedByName,
    voidReason: row.voidReason,
  };
}

export async function recordReceipt(
  id: string,
  input: SaleReceiptInput,
  actor: { id: string; name: string },
) {
  return prisma.$transaction(async (tx) => {
    const sale = await lockSaleAccount(tx, id);
    const rows = await tx.saleReceipt.findMany({ where: { saleId: id } });
    const previous = rows.find((row) => row.id === input.id);
    if (previous) {
      if (
        previous.amount.eq(input.amount) &&
        previous.receivedOn.toISOString().slice(0, 10) === input.receivedOn &&
        previous.payer === input.payer &&
        previous.method === input.method &&
        previous.kind === input.kind &&
        (previous.reference ?? '') === input.reference
      )
        return;
      throw new SaleAccountError(409, 'Este registo já foi usado para outro recebimento.');
    }
    if (sale.cancelledAt) throw new SaleAccountError(409, 'Esta venda está anulada.');
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(
      new Date(),
    );
    if (input.receivedOn > today)
      throw new SaleAccountError(400, 'Indique a data em que recebeu o pagamento.');
    const balance = receiptBalance(
      sale.salePrice.toString(),
      sale.tradeIn?.allowanceValue.toString() ?? '0',
      sale.financeExpected?.toString() ?? null,
      rows.map(receiptEntry),
    );
    const payerRemaining =
      input.payer === 'LENDER' ? balance.lenderRemaining : balance.customerRemaining;
    if (
      Math.round(Number(input.amount) * 100) >
      Math.min(balance.remaining, payerRemaining ?? balance.remaining)
    )
      throw new SaleAccountError(
        409,
        'O montante ultrapassa o saldo disponível para este pagador. Reveja o valor e a repartição.',
      );
    await tx.saleReceipt.create({
      data: {
        ...input,
        saleId: id,
        reference: input.reference || null,
        receivedOn: new Date(input.receivedOn),
        recordedBy: actor.id,
        recordedByName: actor.name,
      },
    });
  });
}

export async function setExpectedFinance(
  id: string,
  amount: string | null,
  previous: string | null,
) {
  await prisma.$transaction(async (tx) => {
    const sale = await lockSaleAccount(tx, id);
    if (sale.cancelledAt) throw new SaleAccountError(409, 'Esta venda está anulada.');
    const current = sale.financeExpected?.toFixed(2) ?? null;
    const format = (value: string | null) => (value === null ? null : Number(value).toFixed(2));
    if (current === format(amount)) return;
    if (current !== format(previous))
      throw new SaleAccountError(409, 'A repartição mudou. Atualize a ficha.');
    const rows = await tx.saleReceipt.findMany({ where: { saleId: id } });
    const balance = receiptBalance(
      sale.salePrice.toString(),
      sale.tradeIn?.allowanceValue.toString() ?? '0',
      amount,
      rows.map(receiptEntry),
    );
    if ((balance.lenderRemaining ?? 0) < 0 || (balance.customerRemaining ?? 0) < 0)
      throw new SaleAccountError(
        400,
        'A repartição deve respeitar o preço, a retoma e os pagamentos já recebidos.',
      );
    await tx.sale.update({ where: { id }, data: { financeExpected: amount } });
  });
}

export async function voidReceipt(id: string, receiptId: string, reason: string, actorId: string) {
  await prisma.$transaction(async (tx) => {
    const sale = await lockSaleAccount(tx, id);
    if (sale.cancelledAt) throw new SaleAccountError(409, 'Esta venda está anulada.');
    const row = await tx.saleReceipt.findFirst({ where: { id: receiptId, saleId: id } });
    if (!row) throw new SaleAccountError(404, 'Recebimento não encontrado.');
    if (!row.voidedAt)
      await tx.saleReceipt.update({
        where: { id: receiptId },
        data: {
          voidedAt: new Date(),
          voidedBy: actorId,
          voidReason: reason,
        },
      });
  });
}
