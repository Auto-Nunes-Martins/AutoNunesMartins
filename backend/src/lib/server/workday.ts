import { progressFields, saleProgress } from './saleProgress.js';
import type { Prisma, PrismaClient } from '@prisma/client';
import { listOpportunities } from './opportunityService.js';

async function upcomingDeliveries(db: PrismaClient) {
  const where = {
    cancelledAt: null,
    deliveryStatus: { not: 'DELIVERED' },
    vehicleId: { not: null },
  } satisfies Prisma.SaleWhereInput;
  // Counts and the four handovers must describe the same point in time.
  const [sales, deliveryCount] = await db.$transaction(
    [
      db.sale.findMany({
        where,
        select: {
          ...progressFields,
          deliveryStatus: true,
          customer: { select: { name: true } },
          vehicle: { select: { ...progressFields.vehicle.select, brand: true, model: true } },
        },
        orderBy: [
          { deliveryDate: { sort: 'asc', nulls: 'last' } },
          { saleDate: 'desc' },
          { id: 'asc' },
        ],
        take: 4,
      }),
      db.sale.count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  const deliveries = sales.map((row) => {
    const progress = saleProgress(row);
    return {
      id: row.id,
      customer: row.customer.name,
      vehicle: row.vehicle.brand + ' ' + row.vehicle.model,
      deliveryDate: row.deliveryDate,
      deliveryStatus: row.deliveryStatus,
      documents: progress.documents,
      remaining: progress.remaining,
      lender: progress.lender,
    };
  });
  return { deliveries, deliveryCount };
}

// This payload is intentionally kept out of the cached financial overview.
export async function workday(db: PrismaClient, actor: { id: string; role: 'ADMIN' | 'MANAGER' }) {
  const admin = actor.role === 'ADMIN';
  const [queue, handovers] = await Promise.all([
    listOpportunities(db, actor.id, admin ? 'abertas' : 'minhas', 1, '', 'priority', undefined, 4),
    admin ? upcomingDeliveries(db) : Promise.resolve(undefined),
  ]);
  return { requests: queue.items, open: queue.total, ...handovers };
}
