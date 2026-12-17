import { userLifecycleAvailable } from './userLifecycleSchema.js';

// Only enrich people already visible through the event's permission scope.
// Older installations may still lack the account deactivation column.
export async function eventAuthorRelation() {
  const ready = await userLifecycleAvailable();
  return {
    select: { id: true, name: true, imageUrl: true, ...(ready && { deactivatedAt: true }) },
  } as const;
}

export function eventAuthor(
  person: {
    id: string;
    name: string;
    imageUrl: string | null;
    deactivatedAt?: Date | null;
  } | null,
) {
  if (!person) return null;
  const { id, name, imageUrl, deactivatedAt } = person;
  return { id, name, imageUrl: deactivatedAt ? null : imageUrl };
}
