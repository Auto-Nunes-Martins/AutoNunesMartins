import type { Prisma } from '@prisma/client';
import type { OpportunityCustomer } from '@anm/types';

// A CONTACT event records how the stand was reached. Only the initial signed-in
// intake uses a tel: URI. Never derive a phone from notes or an untrusted message.
export const phoneSelection = {
  where: { kind: 'CONTACT', requestKey: { startsWith: 'intake:' }, source: { startsWith: 'tel:' } },
  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  take: 1,
  select: { source: true },
} satisfies Prisma.OpportunityEventFindManyArgs;

export function intakeOrigin(origin: string) {
  return origin === 'PHONE' || origin === 'VISIT' ? origin : undefined;
}

export function intakePhone(origin: string, events: { source: string | null }[]) {
  const value = events[0]?.source?.slice(4);
  return intakeOrigin(origin) && value && /^\+?\d{7,15}$/.test(value) ? value : undefined;
}

export function phoneKey(value: string) {
  return value
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '+')
    .replace(/^\+351(?=\d{9}$)/, '');
}

export async function phoneCustomers(db: Prisma.TransactionClient, phone: string) {
  return db.$queryRaw<OpportunityCustomer[]>`
    SELECT id, name, phone FROM "Customer"
    WHERE regexp_replace(regexp_replace(regexp_replace(phone, '[^0-9+]', '', 'g'), '^00', '+'), '^[+]351([0-9]{9})$', '\\1')=${phoneKey(phone)}
    ORDER BY name,id LIMIT 25`;
}
export async function storedPhone(
  db: Prisma.TransactionClient,
  request: { id: string; origin: string },
) {
  if (!intakeOrigin(request.origin)) return;
  const events = await db.opportunityEvent.findMany({
    ...phoneSelection,
    where: { ...phoneSelection.where, opportunityId: request.id },
  });
  return intakePhone(request.origin, events);
}
