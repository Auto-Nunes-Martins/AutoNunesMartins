import type { Prisma } from '@prisma/client';
import type { VehicleCreate, VehicleUpdate } from '@anm/types';
import { receiptBalance, openingBalanceError } from '@anm/types';
import { prisma } from '../../db.js';
import { emitActivity } from '../data/activity.js';
import { getVehicleById } from '../data/vehicle.js';
import { computeSaleFigures } from '../domain/sale.js';
import Decimal from 'decimal.js';
import { lockVehicle, recomputeSaleIfExists, saleMutation } from './saleFinancials.js';
import { cleanupVehiclePhotos, vehicleCleanupPhotos } from './vehiclePhotoCleanup.js';
import { assertCampaignBasePrice, WebPublicationError } from './campaignBasePrice.js';
import { createWithReceipt } from './vehicleCreationReceipt.js';

const SOLD_STATUSES = new Set(['SOLD', 'DELIVERED']);

export class VehicleStateConflict extends Error {
  constructor(
    message: string,
    public readonly status = 409,
    public readonly field?: string,
  ) {
    super(message);
    this.name = 'VehicleStateConflict';
  }
}

function validatePrices(data: { purchasePrice?: string; salePrice?: string | null }): void {
  for (const value of [data.purchasePrice, data.salePrice]) {
    if (value == null) continue;
    let valid = false;
    try {
      const price = new Decimal(value);
      valid =
        price.isFinite() &&
        price.gte(0) &&
        price.lte('9999999999.99') &&
        price.decimalPlaces() <= 2;
    } catch {
      /* invalid decimal */
    }
    if (!valid)
      throw new VehicleStateConflict(
        'O preço deve ser um valor não negativo, com até duas casas decimais.',
        400,
      );
  }
}

export interface ActorContext {
  actorId: string;
  actorName: string;
}

function vehicleLabel(brand: string, model: string, year: number): string {
  return `${brand} ${model} (${year})`;
}

export async function createVehicle(
  data: VehicleCreate,
  actor: ActorContext,
  requestKey?: string,
): Promise<{ id: string; status?: string }> {
  validatePrices(data);
  if (data.status && SOLD_STATUSES.has(data.status)) {
    throw new VehicleStateConflict(
      'Registe uma venda para marcar a viatura como vendida ou entregue.',
    );
  }
  const create = async (tx: Prisma.TransactionClient) => {
    const created = await tx.vehicle.create({
      data: {
        brand: data.brand,
        model: data.model,
        year: data.year,
        fuel: data.fuel,
        mileage: data.mileage ?? null,
        vin: data.vin ?? null,
        // The license plate has already been normalized by licensePlatePtSchema to
        // "XX-XX-XX" form; null when the user didn't enter one.
        licensePlate: data.licensePlate ?? null,
        purchasePrice: data.purchasePrice,
        salePrice: data.salePrice ?? null,
        status: data.status ?? 'AVAILABLE',
        acquisitionDate: data.acquisitionDate,
        description: data.description ?? null,
        publicTransmission: data.publicTransmission ?? null,
        publicSpecifications: data.publicSpecifications as Prisma.InputJsonValue | undefined,
        pendingDocFlags: data.pendingDocFlags as unknown as Prisma.InputJsonValue,
      },
    });

    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'VEHICLE_ADDED',
      entityType: 'vehicle',
      entityId: created.id,
      message: `Viatura adicionada: ${vehicleLabel(created.brand, created.model, created.year)}`,
    });

    return created;
  };

  if (requestKey) return createWithReceipt(actor.actorId, requestKey, data, create);
  const vehicle = await prisma.$transaction(create);

  return { id: vehicle.id };
}

export async function updateVehicle(
  id: string,
  data: Omit<VehicleUpdate, 'id'>,
  actor: ActorContext,
): Promise<void> {
  await saleMutation((tx) => updateVehicleInTransaction(tx, id, data, actor));
}

/** Shared by the single-save editor; financial corrections stay in the same transaction. */
export async function updateVehicleInTransaction(
  tx: Prisma.TransactionClient,
  id: string,
  data: Omit<VehicleUpdate, 'id' | 'licensePlate'> & { licensePlate?: string | null },
  actor: ActorContext,
): Promise<void> {
  validatePrices(data);
  await lockVehicle(tx, id);
  const existing = await tx.vehicle.findUnique({ where: { id }, include: { sale: true, reservations: { where: { closedAt: null }, select: { id: true }, take: 1 } } });
  if (!existing) throw new VehicleNotFound(id);

  if (
    data.acquisitionDate &&
    (data.acquisitionDate > new Date() ||
      (existing.sale && data.acquisitionDate > existing.sale.saleDate))
  ) {
    throw new VehicleStateConflict(
      'A data de aquisição não pode estar no futuro nem ser posterior à venda da viatura.',
    );
  }

  const statusChanged = data.status !== undefined && data.status !== existing.status;
  if (statusChanged && existing.reservations?.length)
    throw new VehicleStateConflict('Conclua ou cancele a reserva na ficha da viatura.', 409, 'status');
  if (statusChanged && existing.status === 'RETURNED') {
    throw new VehicleStateConflict(
      'A retoma devolvida está fora do stock. Regularize uma nova aquisição separadamente antes de a disponibilizar.',
    );
  }
  if (statusChanged && (existing.sale || SOLD_STATUSES.has(existing.status))) {
    throw new VehicleStateConflict(
      'Use a entrega na venda para alterar o estado, ou «Anular venda» para devolver a viatura ao stock.',
    );
  }
  if (
    data.status &&
    SOLD_STATUSES.has(data.status) &&
    !existing.sale &&
    !SOLD_STATUSES.has(existing.status)
  ) {
    throw new VehicleStateConflict(
      'Registe uma venda para marcar a viatura como vendida ou entregue.',
    );
  }
  const currentSalePrice = existing.sale?.salePrice ?? existing.salePrice;
  const salePriceChanged =
    data.salePrice === null
      ? currentSalePrice !== null
      : data.salePrice !== undefined &&
        (currentSalePrice === null || !new Decimal(data.salePrice).eq(currentSalePrice.toString()));
  const pricesChanged =
    salePriceChanged ||
    (data.purchasePrice !== undefined &&
      !new Decimal(data.purchasePrice).eq(existing.purchasePrice.toString()));
  if (data.salePrice === null && existing.sale) {
    throw new VehicleStateConflict('Indique o preço da venda registada.', 409, 'salePrice');
  }
  if (salePriceChanged && data.salePrice && existing.sale) {
    const account = await tx.sale.findUniqueOrThrow({where:{id:existing.sale.id},select:{
      tradeIn:{select:{allowanceValue:true}}, receipts:{where:{voidedAt:null},select:{amount:true,payer:true}},
    }});
    const balance = receiptBalance(data.salePrice, account.tradeIn?.allowanceValue.toString() ?? '0',
      existing.sale.financeExpected?.toString() ?? null, account.receipts.map(row => ({
        amount:row.amount.toString(), payer:row.payer === 'LENDER' ? 'LENDER' : 'CUSTOMER',
      })));
    const error = openingBalanceError(balance);
    if (error) throw new VehicleStateConflict(error,409,'salePrice');
  }
  if (pricesChanged && SOLD_STATUSES.has(existing.status) && !existing.sale) {
    throw new VehicleStateConflict(
      'Esta viatura está vendida mas não tem venda registada. Regularize a venda antes de corrigir preços.',
    );
  }

  const updateData: Prisma.VehicleUncheckedUpdateInput = {};
  if (data.salePrice !== undefined && !existing.sale) {
    if (existing.webPublished && data.salePrice !== null && !new Decimal(data.salePrice).gt(0))
      throw new VehicleStateConflict(
        'Indique um preço de venda superior a zero para uma viatura publicada.',
        409,
        'salePrice',
      );
    try {
      await assertCampaignBasePrice(tx, id, data.salePrice, data.salePrice === null);
    } catch (error) {
      if (error instanceof WebPublicationError)
        throw new VehicleStateConflict(error.message, error.status, 'salePrice');
      throw error;
    }
  }
  if (data.brand !== undefined) updateData.brand = data.brand;
  if (data.model !== undefined) updateData.model = data.model;
  if (data.year !== undefined) updateData.year = data.year;
  if (data.fuel !== undefined) updateData.fuel = data.fuel;
  if (data.mileage !== undefined) updateData.mileage = data.mileage;
  if (data.vin !== undefined) updateData.vin = data.vin;
  // Pass null through explicitly to allow clearing the license plate, but
  // only when the caller submits an explicit empty string. The schema's
  // preprocess maps "" → undefined, so this branch is reached only with
  // an actual value (already canonicalized by Zod).
  if (data.licensePlate !== undefined) updateData.licensePlate = data.licensePlate ?? null;
  if (data.purchasePrice !== undefined) updateData.purchasePrice = data.purchasePrice;
  if (data.salePrice !== undefined) updateData.salePrice = data.salePrice;
  // Keep previously hidden prices private until the price is deliberately changed.
  if (salePriceChanged && !existing.sale && existing.publicPriceOnRequest) {
    updateData.publicPriceOnRequest = false;
  }
  // After sale creation this field mirrors the recorded transaction price.
  if (pricesChanged && existing.sale)
    updateData.salePrice = data.salePrice ?? existing.sale.salePrice;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.acquisitionDate !== undefined) updateData.acquisitionDate = data.acquisitionDate;
  if (data.description !== undefined) updateData.description = data.description ?? null;
  if (data.pendingDocFlags !== undefined) {
    updateData.pendingDocFlags = data.pendingDocFlags as unknown as Prisma.InputJsonValue;
  }

  const updated = await tx.vehicle.update({ where: { id }, data: updateData });
  if (pricesChanged && existing.sale) {
    await recomputeSaleIfExists(tx, id, data.salePrice ?? undefined);
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'SALE_UPDATED',
      entityType: 'sale',
      entityId: existing.sale.id,
      message: `Preços corrigidos e venda recalculada: ${vehicleLabel(updated.brand, updated.model, updated.year)}`,
      metadata: {
        vehicleId: id,
        action: 'SALE_PRICES_CORRECTED',
        buyerType: existing.sale.buyerType,
        purchasePrice: {
          from: existing.purchasePrice.toString(),
          to: updated.purchasePrice.toString(),
        },
        salePrice: {
          from: existing.sale.salePrice.toString(),
          to: data.salePrice ?? existing.sale.salePrice.toString(),
        },
      },
    });
  }

  if (statusChanged) {
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'VEHICLE_STATUS_CHANGED',
      entityType: 'vehicle',
      entityId: id,
      message: `Estado alterado: ${existing.status} → ${updated.status} (${vehicleLabel(updated.brand, updated.model, updated.year)})`,
      metadata: { from: existing.status, to: updated.status },
    });
  } else {
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'VEHICLE_UPDATED',
      entityType: 'vehicle',
      entityId: id,
      message: `Viatura editada: ${vehicleLabel(updated.brand, updated.model, updated.year)}`,
    });
  }
}

/**
 * Promote a DRAFT vehicle to AVAILABLE. Set its sale price and
 * required description in one transaction, which also emits
 * VEHICLE_STATUS_CHANGED for the timeline. Fail early if the
 * vehicle is not DRAFT; no other transition to AVAILABLE needs
 * this endpoint because the generic /editar flow covers the rest.
 */
export class VehicleNotDraft extends Error {
  constructor(
    public readonly id: string,
    public readonly currentStatus: string,
  ) {
    super(`Vehicle ${id} cannot be published from status ${currentStatus}`);
    this.name = 'VehicleNotDraft';
  }
}

export async function publishVehicle(
  id: string,
  payload: { salePrice: string; description: string },
  actor: ActorContext,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.vehicle.findUnique({ where: { id } });
    if (!existing) throw new VehicleNotFound(id);
    if (existing.status !== 'DRAFT') {
      throw new VehicleNotDraft(id, existing.status);
    }

    const updated = await tx.vehicle.update({
      where: { id },
      data: {
        salePrice: payload.salePrice,
        description: payload.description,
        status: 'AVAILABLE',
      },
    });

    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'VEHICLE_STATUS_CHANGED',
      entityType: 'vehicle',
      entityId: id,
      message: `Viatura publicada: ${vehicleLabel(updated.brand, updated.model, updated.year)} (DRAFT → AVAILABLE)`,
      metadata: { from: 'DRAFT', to: 'AVAILABLE', salePrice: payload.salePrice },
    });
  });
}

export async function deleteVehicle(
  id: string,
  actor: ActorContext,
  options: { draftOnly?: boolean; expectedUpdatedAt?: string } = {},
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockVehicle(tx, id);
    const existing = await tx.vehicle.findUnique({
      where: { id },
      include: { sale: true, _count: { select: { reservations: true } } },
    });
    if (!existing) throw new VehicleNotFound(id);
    if (options.draftOnly && (existing.status !== 'DRAFT' || existing.webPublished)) {
      throw new VehicleNotDraft(id, existing.status);
    }
    if (options.expectedUpdatedAt && existing.updatedAt.toISOString() !== options.expectedUpdatedAt)
      throw new VehicleStateConflict(
        'O rascunho foi alterado entretanto. Atualize a ficha antes de decidir eliminá-lo.',
      );
    if (existing.sale) {
      throw new VehicleHasSale(id);
    }
    if (existing._count?.reservations) throw new VehicleStateConflict('Esta viatura tem um histórico de reservas.');

    const photos = vehicleCleanupPhotos(id, [...existing.photos, ...existing.publicPhotoPaths]);
    await tx.vehicle.delete({ where: { id } });
    await tx.vehiclePhotoCleanup.create({ data: { vehicleId: id, photos } });
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'VEHICLE_DELETED',
      entityType: 'vehicle',
      entityId: id,
      message: `Viatura eliminada: ${vehicleLabel(existing.brand, existing.model, existing.year)}`,
    });
  });
  // Only remove Storage objects after the database transaction has committed.
  await cleanupVehiclePhotos(id);
}

export async function getVehicleWithProfit(id: string) {
  const vehicle = await getVehicleById(prisma, id);
  if (!vehicle) return null;

  // The detail query already includes every expense. Sum those exact rows
  // with decimal arithmetic instead of issuing a second aggregate query.
  const expensesTotal = vehicle.expenses
    .reduce((total, expense) => total.plus(expense.amount.toString()), new Decimal(0))
    .toString();
  // If a Sale row exists, project figures using its persisted commission
  // so the projection view matches the actual sale proceeds. If
  // there's no sale yet, commission is unknown — projection uses 0.
  const recordedPrice = vehicle.sale?.salePrice ?? vehicle.salePrice;
  const figures =
    recordedPrice !== null
      ? computeSaleFigures({
          salePrice: recordedPrice.toString(),
          purchasePrice: vehicle.purchasePrice.toString(),
          expensesTotal,
          expensesVat: vehicle.expenses.reduce(
            (n, e) => n.plus(e.vatAmount?.toString() ?? 0),
            new Decimal(0),
          ),
          commission: vehicle.sale?.commission.toString() ?? '0',
          buyerType: vehicle.sale?.buyerType ?? 'PARTICULAR',
        })
      : null;

  return {
    ...vehicle,
    purchasePrice: vehicle.purchasePrice.toString(),
    salePrice: vehicle.salePrice?.toString() ?? null,
    expenses: vehicle.expenses.map((e) => ({
      ...e,
      amount: e.amount.toString(),
      vatAmount: e.vatAmount?.toString() ?? null,
    })),
    sale: vehicle.sale
      ? {
          ...vehicle.sale,
          salePrice: vehicle.sale.salePrice.toString(),
          vatAmount: vehicle.sale.vatAmount.toString(),
          commission: vehicle.sale.commission.toString(),
          realProfit: vehicle.sale.realProfit.toString(),
        }
      : null,
    // Provenance for vehicles that entered stock as a customer trade-in.
    // Surfaces a banner on the detail page linking back to the originating
    // sale; null for vehicles purchased the regular way.
    sourceTradeIn: vehicle.sourceTradeIn
      ? {
          id: vehicle.sourceTradeIn.id,
          allowanceValue: vehicle.sourceTradeIn.allowanceValue.toString(),
          sale: {
            id: vehicle.sourceTradeIn.sale.id,
            saleDate: vehicle.sourceTradeIn.sale.saleDate,
            cancelledAt: vehicle.sourceTradeIn.sale.cancelledAt,
            cancellationDecision: vehicle.sourceTradeIn.sale.cancellationDecision,
            customer: vehicle.sourceTradeIn.sale.customer,
            vehicle: vehicle.sourceTradeIn.sale.vehicle,
          },
        }
      : null,
    expensesTotal,
    expensesVat: vehicle.expenses
      .reduce((n, e) => n.plus(e.vatAmount?.toString() ?? 0), new Decimal(0))
      .toFixed(2),
    figures: figures
      ? {
          margin: figures.margin.toString(),
          vatAmount: figures.vatAmount.toString(),
          commission: figures.commission.toString(),
          realProfit: figures.realProfit.toString(),
        }
      : null,
  };
}

export class VehicleNotFound extends Error {
  constructor(public readonly id: string) {
    super(`Vehicle ${id} not found`);
    this.name = 'VehicleNotFound';
  }
}

export class VehicleHasSale extends Error {
  constructor(public readonly id: string) {
    super(`Vehicle ${id} has a Sale record and cannot be deleted`);
    this.name = 'VehicleHasSale';
  }
}
