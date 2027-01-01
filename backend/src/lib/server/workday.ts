import { progressFields, saleProgress } from './saleProgress.js';
import type { PrismaClient } from '@prisma/client';
import { listOpportunities } from './opportunityService.js';

async function upcomingDeliveries(db: PrismaClient) {
  const sales = await db.sale.findMany({
    where: { cancelledAt: null, deliveryStatus: { not: 'DELIVERED' }, vehicleId: { not: null } },
    select: {
      ...progressFields,
      customer: { select: { name: true } },
      vehicle: { select: { ...progressFields.vehicle.select, brand: true, model: true } },
    },
    orderBy: [
      { deliveryDate: { sort: 'asc', nulls: 'last' } },
      { saleDate: 'desc' },
      { id: 'asc' },
    ],
    take: 4,
  });
  return sales.map((row) => {
    const progress = saleProgress(row);
    return {
      id: row.id,
      customer: row.customer.name,
      vehicle: row.vehicle.brand + ' ' + row.vehicle.model,
      deliveryDate: row.deliveryDate,
      documents: progress.documents,
      remaining: progress.remaining,
      lender: progress.lender,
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
