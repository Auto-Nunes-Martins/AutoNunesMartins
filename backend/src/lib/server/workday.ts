import { receiptBalance, pendingDocFlagsSchema } from '@anm/types';
import type { PrismaClient } from '@prisma/client';
import { listOpportunities } from './opportunityService.js';

async function upcomingDeliveries(db: PrismaClient) {
  const sales = await db.sale.findMany({
    where: { cancelledAt: null, deliveryStatus: { not: 'DELIVERED' }, vehicleId: { not: null } },
    select: {
      id: true,
      deliveryDate: true,
      salePrice: true,
      financeExpected: true,
      receiptsReviewed: true,
      customer: { select: { name: true } },
      vehicle: { select: { brand: true, model: true, pendingDocFlags: true } },
      tradeIn: { select: { allowanceValue: true } },
      receipts: { where: { voidedAt: null }, select: { amount: true, payer: true } },
    },
    orderBy: [
      { deliveryDate: { sort: 'asc', nulls: 'last' } },
      { saleDate: 'desc' },
      { id: 'asc' },
    ],
    take: 4,
  });
  return sales.map((row) => {
    const flags = pendingDocFlagsSchema.safeParse(row.vehicle.pendingDocFlags);
    const documents = flags.success
      ? Object.entries(flags.data)
          .filter(([, v]) => v)
          .map(([k]) => k)
      : null;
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
      id: row.id,
      customer: row.customer.name,
      vehicle: row.vehicle.brand + ' ' + row.vehicle.model,
      deliveryDate: row.deliveryDate,
      documents,
      remaining: balance?.remaining ?? null,
      lender: balance?.lenderRemaining ?? null,
    };
  });
}

// This payload is intentionally kept out of the cached financial overview.
export async function workday(db: PrismaClient, actor: { id: string; role: 'ADMIN' | 'MANAGER' }) {
  const admin = actor.role === 'ADMIN';
  const [queue, deliveries] = await Promise.all([
    listOpportunities(db, actor.id, admin ? 'abertas' : 'minhas', 1, '', 'priority', undefined, 4),
    admin ? upcomingDeliveries(db) : Promise.resolve(undefined),
  ]);
  return { requests: queue.items, open: queue.total, deliveries };
}
