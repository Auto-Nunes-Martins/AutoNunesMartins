import type { PrismaClient } from '@prisma/client';
import { licensePlatePtSchema } from '@anm/types';
import { campaignKey } from '../data/campaignPricing.js';
type Event = {
  type: string;
  entityType: string;
  entityId: string;
  message: string;
  metadata?: unknown;
};
type Vehicle = { brand: string; model: string; year?: number; licensePlate?: string | null };
export type ActivityContext = {
  semanticAction?: string;
  entityAvailable?: boolean;
  relatedVehicleId?: string;
  opportunityId?: string;
  entityContext?: { label: string | null; source: 'recorded' | 'current' | 'unavailable' };
};
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
export function activityVehicleLabel(vehicle: Vehicle) {
  const plate = vehicle.licensePlate ? licensePlatePtSchema.safeParse(vehicle.licensePlate) : null;
  return `${vehicle.brand} ${vehicle.model}${vehicle.licensePlate ? ' · ' + (plate?.success ? plate.data : vehicle.licensePlate) : vehicle.year ? ' · ' + vehicle.year : ''}`;
}
export function activityAction(row: Event): string | undefined {
  const meta = object(row.metadata);
  if (row.type !== 'VEHICLE_UPDATED') return;
  if (typeof meta.webPublished === 'boolean')
    return meta.webPublished ? 'website-enabled' : 'website-disabled';
  if (row.entityId === campaignKey || meta.setting === campaignKey) return 'vehicle-campaign';
  if (row.entityId === 'homepageHighlights' || meta.setting === 'homepageHighlights')
    return 'homepage-highlights';
  if (meta.setting === 'featuredVehicleId')
    return meta.value === null ? 'dashboard-highlight-removed' : 'dashboard-highlight-set';
}
export async function contextualActivity(
  db: Pick<PrismaClient, 'vehicle' | 'vehicleExpense'>,
  rows: Event[],
): Promise<ActivityContext[]> {
  const expenses = rows.map((row) => {
    if (row.entityType !== 'expense' || !row.entityId) return null;
    const meta = object(row.metadata);
    if (meta.operational === true) return null;
    return {
      id: row.entityId,
      vehicleId: typeof meta.vehicleId === 'string' ? meta.vehicleId : undefined,
    };
  });
  // Older audit records stored only the expense ID. Resolve those in one query.
  const expenseIds = [
    ...new Set(expenses.flatMap((expense) => (expense && !expense.vehicleId ? [expense.id] : []))),
  ];
  const oldExpenses = expenseIds.length
    ? await db.vehicleExpense.findMany({
        where: { id: { in: expenseIds } },
        select: { id: true, vehicleId: true },
      })
    : [];
  const expenseVehicles = new Map(oldExpenses.map((expense) => [expense.id, expense.vehicleId]));
  const targets = rows.map((row, index) => {
    const expense = expenses[index];
    if (expense) return expense.vehicleId || expenseVehicles.get(expense.id);
    if (
      row.entityType === 'vehicle' &&
      !['homepageHighlights', campaignKey, '-'].includes(row.entityId)
    ) {
      return row.entityId;
    }
  });
  const ids = [...new Set(targets.filter((id): id is string => Boolean(id)))];
  const vehicles = ids.length
    ? await db.vehicle.findMany({
        where: { id: { in: ids } },
        select: { id: true, brand: true, model: true, year: true, licensePlate: true },
      })
    : [];
  const byId = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  return rows.map((row, index) => {
    const semanticAction = activityAction(row);
    const target = targets[index];
    // The intake service sets this UUID on web contact notices. Keep the
    // contact payload, mail identifiers and deduplication data server-side.
    if (row.type === 'CONTACT_REQUEST_RECEIVED' && row.entityType === 'contact') {
      const id = object(row.metadata).opportunityId;
      if (typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
        return { opportunityId: id };
    }
    if (!target) return { semanticAction };
    const current = byId.get(target);
    if (row.entityType === 'expense') {
      return { relatedVehicleId: current?.id, entityAvailable: !!current };
    }
    const snapshot = object(object(row.metadata).vehicle);
    const recorded =
      typeof snapshot.brand === 'string' && typeof snapshot.model === 'string'
        ? {
            brand: snapshot.brand,
            model: snapshot.model,
            year: typeof snapshot.year === 'number' ? snapshot.year : undefined,
            licensePlate: typeof snapshot.licensePlate === 'string' ? snapshot.licensePlate : null,
          }
        : null;
    const label = recorded
      ? activityVehicleLabel(recorded)
      : current
        ? activityVehicleLabel(current)
        : null;
    return {
      semanticAction,
      entityAvailable: !!current,
      entityContext:
        label && row.message.includes(label)
          ? undefined
          : {
              label,
              source: recorded
                ? ('recorded' as const)
                : current
                  ? ('current' as const)
                  : ('unavailable' as const),
            },
    };
  });
}
