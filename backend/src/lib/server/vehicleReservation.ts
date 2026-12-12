import { z } from 'zod';
import { saleReceiptSchema } from '@anm/types';
import { emitActivity } from '../data/activity.js';
import { SaleAccountError } from './saleAccounts.js';
import { lockVehicle, saleMutation } from './saleFinancials.js';

export const reservationSchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().min(1),
  signal: saleReceiptSchema.pick({ amount: true, receivedOn: true, method: true, reference: true }).optional(),
});
type Actor = { id: string; name: string };

export function reserveVehicle(vehicleId: string, input: z.infer<typeof reservationSchema>, actor: Actor) {
  return saleMutation(async (tx) => {
    await lockVehicle(tx, vehicleId);
    const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId }, include: { sale: { select: { id: true } } } });
    if (!vehicle) throw new SaleAccountError(404, 'Viatura não encontrada.');
    const { signal } = input;
    const previous = await tx.vehicleReservation.findUnique({ where: { id: input.id } });
    if (previous) {
      if (!previous.closedAt && previous.vehicleId === vehicleId && previous.customerId === input.customerId &&
          previous.deposit.eq(signal?.amount ?? 0) && previous.method === (signal?.method ?? null) &&
          previous.receivedOn?.toISOString().slice(0, 10) === signal?.receivedOn &&
          previous.reference === (signal?.reference || null)) return { id: previous.id };
      throw new SaleAccountError(409, 'A reserva foi alterada. Atualize a ficha.');
    }
    if (vehicle.sale || !['AVAILABLE', 'DOCS_PENDING', 'RESERVED'].includes(vehicle.status) ||
        await tx.vehicleReservation.findFirst({ where: { vehicleId, closedAt: null } }))
      throw new SaleAccountError(409, 'Esta viatura já não está disponível para reserva.');
    if (!await tx.customer.findUnique({ where: { id: input.customerId }, select: { id: true } }))
      throw new SaleAccountError(400, 'Selecione um cliente existente.');
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
    if (signal && signal.receivedOn > today)
      throw new SaleAccountError(400, 'A data do sinal não pode estar no futuro.');
    await tx.vehicleReservation.create({ data: {
      id: input.id, vehicleId, customerId: input.customerId, deposit: signal?.amount ?? 0,
      method: signal?.method, receivedOn: signal ? new Date(signal.receivedOn) : null,
      reference: signal?.reference || null, priorStatus: vehicle.status, recordedBy: actor.id, recordedByName: actor.name,
    } });
    await tx.vehicle.update({ where: { id: vehicleId }, data: { status: 'RESERVED' } });
    await emitActivity(tx, { actorId: actor.id, type: 'VEHICLE_STATUS_CHANGED', entityType: 'vehicle', entityId: vehicleId,
      message: `Reserva registada · ${vehicle.brand} ${vehicle.model}`, metadata: { reservationId: input.id } });
    return { id: input.id };
  });
}

export function cancelReservation(vehicleId: string, id: string, reason: string, actor: Actor) {
  return saleMutation(async (tx) => {
    await lockVehicle(tx, vehicleId);
    const reservation = await tx.vehicleReservation.findUnique({ where: { id } });
    if (!reservation || reservation.vehicleId !== vehicleId) throw new SaleAccountError(404, 'Reserva não encontrada.');
    if (reservation.closedAt) {
      if (reservation.closureReason === reason && reservation.closedBy === actor.id) return;
      throw new SaleAccountError(409, 'A reserva já foi concluída.');
    }
    await tx.vehicleReservation.update({ where: { id }, data: { closedAt: new Date(), closedBy: actor.id, closureReason: reason } });
    await tx.vehicle.update({ where: { id: vehicleId }, data: { status: reservation.priorStatus === 'RESERVED' ? 'AVAILABLE' : reservation.priorStatus } });
    await emitActivity(tx, { actorId: actor.id, type: 'VEHICLE_STATUS_CHANGED', entityType: 'vehicle', entityId: vehicleId,
      message: 'Reserva cancelada', metadata: { reservationId: id, reason } });
  });
}
