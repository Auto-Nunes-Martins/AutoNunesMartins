import { createHash } from 'node:crypto';
import type { VehicleCreate } from '@anm/types';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';

export class CreationRequestConflict extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

function canonical(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]),
  );
  return value;
}

export function creationRequestHash(data: VehicleCreate) {
  return createHash('sha256').update(JSON.stringify(canonical(data))).digest('hex');
}

export async function creationReceipt(actorId: string, key: string, expectedHash?: string | null) {
  const receipt = await prisma.vehicleCreationRequest.findUnique({ where: { actorId_key: { actorId, key } } });
  if (!receipt) return { state: 'not-found' as const };
  const vehicle = receipt.vehicleId
    ? await prisma.vehicle.findUnique({ where: { id: receipt.vehicleId }, select: { id: true, status: true } }) : null;
  return vehicle ? { state: 'applied' as const, id: vehicle.id, status: vehicle.status,
    ...(expectedHash !== undefined ? { matches: expectedHash === receipt.requestHash } : {}) }
    : { state: 'unavailable' as const };
}

/** Claim, vehicle and activity commit together; the primary key serializes concurrent retries. */
export async function createWithReceipt(
  actorId: string,
  key: string,
  data: VehicleCreate,
  create: (tx: Prisma.TransactionClient) => Promise<{ id: string }>,
) {
  const requestHash = creationRequestHash(data);
  async function replay() {
    const receipt = await prisma.vehicleCreationRequest.findUnique({ where: { actorId_key: { actorId, key } } });
    if (!receipt) return null;
    if (receipt.requestHash !== requestHash)
      throw new CreationRequestConflict(409, 'Este pedido já foi utilizado. Verifique a criação anterior antes de alterar os dados.');
    const vehicle = receipt.vehicleId ? await prisma.vehicle.findUnique({ where: { id: receipt.vehicleId }, select: { id: true, status: true } }) : null;
    if (!vehicle) throw new CreationRequestConflict(410, 'A criação foi registada, mas a viatura já não está disponível. O pedido não será repetido.');
    return { id: vehicle.id, status: vehicle.status };
  }
  const previous = await replay();
  if (previous) return previous;
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.vehicleCreationRequest.create({ data: { actorId, key, requestHash } });
      const vehicle = await create(tx);
      await tx.vehicleCreationRequest.update({ where: { actorId_key: { actorId, key } }, data: { vehicleId: vehicle.id } });
      return { id: vehicle.id, status: data.status };
    });
  } catch (error) {
    // A competing request may have committed while this claim waited on its key.
    if ((error as { code?: string }).code === 'P2002') {
      const committed = await replay();
      if (committed) return committed;
    }
    throw error;
  }
}
