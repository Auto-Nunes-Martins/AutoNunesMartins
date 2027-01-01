import {
  progressFields,
  saleProgress,
  balanceGroup,
  collectionsFor,
  type BalanceFilter,
} from './saleProgress.js';
import type { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { deliveryDateError } from '@anm/types/sale';
import { pendingSaleDocuments, saleOriginLabels, receiptBalance, openingBalanceError, type SaleAttribution, type SaleOrigin, type SaleDocumentTaskDates } from '@anm/types';
import { insertTask, TaskValidationError } from './taskService.js';
import { lockTaskBoard } from './taskBoardOrder.js';
import type { SaleCreate, DeliveryStatus } from '@anm/types';
import { prisma } from '../../db.js';
import { emitActivity } from '../data/activity.js';
import { sumVehicleExpenses, sumVehicleExpenseVat } from '../data/vehicle.js';
import { computeSaleFigures } from '../domain/sale.js';
import { SaleCancellationError } from './saleCancellationService.js';
import { lockVehicle, recomputeSaleIfExists, saleMutation } from './saleFinancials.js';
import { OpportunityError, recordOpportunitySale } from './opportunityService.js';
import { receiptEntry } from './saleAccounts.js';
import { userLifecycleAvailable } from './userLifecycleSchema.js';

export interface ListSalesParams {
  followUp?: '1';
  balance?: BalanceFilter;
  origin?: SaleOrigin;
  websiteContact?: '1';
  state?: 'ACTIVE' | 'CANCELLED';
  q?: string;
  deliveryStatus?: DeliveryStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'saleDate' | 'salePrice' | 'realProfit' | 'marginPct';
  sortDir?: 'asc' | 'desc';
}

export interface SaleListRow {
  taxReview?: boolean;
  progress?: ReturnType<typeof saleProgress>;
  id: string;
  origin: SaleOrigin;
  saleDate: string;
  salePrice: string;
  purchasePrice: string;
  expensesTotal: string;
  vatAmount: string;
  commission: string;
  realProfit: string;
  marginPct: number;
  deliveryStatus: DeliveryStatus;
  deliveryDate: string | null;
  /** True when this sale captured a trade-in. Drives the `↔` chip on /vendas. */
  hasTradeIn: boolean;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    year: number;
    vin: string | null;
    licensePlate: string | null;
  };
  customer: {
    id: string;
    name: string;
    nif: string;
  };
}

export interface SaleListTotals {
  taxReview?: number;
  count: number;
  revenue: string;
  vat: string;
  expenses: string;
  commission: string;
  profit: string;
  avgMarginPct: number;
}

export interface ListSalesResult {
  /** All active results matching the ordinary filters, before the balance filter and pagination. */
  collections?: ReturnType<typeof collectionsFor>;
  items: SaleListRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  totals: SaleListTotals;
}

export async function listSales(params: ListSalesParams): Promise<ListSalesResult> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const sortBy = params.sortBy ?? 'saleDate';
  const sortDir = params.sortDir ?? 'desc';

  const where: Prisma.SaleWhereInput = {
    cancelledAt: params.state === 'CANCELLED' ? { not: null } : null,
    origin: params.origin,
  };

  if (params.deliveryStatus) where.deliveryStatus = params.deliveryStatus;
  if (params.websiteContact) where.opportunity = { events: { some: { kind: 'WEB' } } };

  if (params.dateFrom || params.dateTo) {
    where.saleDate = {};
    if (params.dateFrom) {
      const d = new Date(params.dateFrom);
      if (!Number.isNaN(d.getTime())) where.saleDate.gte = d;
    }
    if (params.dateTo) {
      const d = new Date(params.dateTo);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        where.saleDate.lte = d;
      }
    }
  }

  if (params.q && params.q.trim().length > 0) {
    const q = params.q.trim();
    // Search across the most useful fields of the joined vehicle + customer:
    // brand, model, VIN, plate (both compact and dashed forms), and the
    // customer's name + NIF. Plate normalisation matches the vehicle list.
    const compact = q.replace(/[\s-]/g, '').toUpperCase();
    const dashed =
      compact.length >= 3 && compact.length <= 6
        ? compact.replace(/(.{2})/g, '$1-').replace(/-$/, '')
        : null;
    where.OR = [
      { invoice: { numberKey: { contains: q.toUpperCase().replace(/\s+/g, ' ') } } },
      { vehicle: { brand: { contains: q, mode: 'insensitive' } } },
      { vehicle: { model: { contains: q, mode: 'insensitive' } } },
      { vehicle: { vin: { contains: q, mode: 'insensitive' } } },
      { vehicle: { licensePlate: { contains: q, mode: 'insensitive' } } },
      ...(dashed
        ? [{ vehicle: { licensePlate: { contains: dashed, mode: 'insensitive' as const } } }]
        : []),
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { customer: { nif: { contains: q, mode: 'insensitive' } } },
    ];
  }

  // Fetch the entire filtered set so totals (returned alongside `items`)
  // reflect ALL matching sales — not just the current page — and so that
  // sortBy='marginPct' can order rows before slicing. marginPct isn't a
  // stored column, so it can only be sorted after the per-row calculation.
  const select = {
    id: true,
    origin: true,
    saleDate: true,
    salePrice: true,
    vatAmount: true,
    commission: true,
    commissionGross: true,
    realProfit: true,
    deliveryStatus: true,
    deliveryDate: true,
    cancelledAt: true,
    cancellationDecision: true,
    // Just need to know IF a trade-in exists — no fields needed. Prisma
    // returns `null` when absent, so the row's hasTradeIn is `!!row.tradeIn`.
    tradeIn: { select: { id: true } },
    vehicle: {
      select: {
        id: true,
        brand: true,
        model: true,
        year: true,
        vin: true,
        licensePlate: true,
        purchasePrice: true,
        expenses: { select: { amount: true, vatAmount: true } },
      },
    },
    customer: { select: { id: true, name: true, nif: true } },
  } as const satisfies Prisma.SaleSelect;

  // Read sale amounts and active receipts in one snapshot. Ordering and
  // filtering the complete result before paging also covers delivered cars.
  const review = params.state !== 'CANCELLED' && (params.followUp === '1' || !!params.balance);
  const allRows = review
    ? (
        await prisma.$transaction(
          (tx) =>
            tx.sale.findMany({
              where,
              select: {
                ...select,
                financeExpected: true,
                receiptsReviewed: true,
                receipts: progressFields.receipts,
                tradeIn: { select: { ...select.tradeIn.select, ...progressFields.tradeIn.select } },
                vehicle: { select: { ...select.vehicle.select, ...progressFields.vehicle.select } },
              },
            }),
          { isolationLevel: 'RepeatableRead' },
        )
      ).map((row) => ({ ...row, progress: saleProgress(row) }))
    : (await prisma.sale.findMany({ where, select })).map((row) => ({
        ...row,
        progress: undefined,
      }));
  const collections = review ? collectionsFor(allRows) : undefined;
  const matching = params.balance
    ? allRows.filter((row) => balanceGroup(row.progress?.remaining) === params.balance)
    : allRows;

  const enriched: SaleListRow[] = matching.map((r) => {
    const archive = r.cancellationDecision as {
      snapshot?: {
        vehicle?: {
          purchasePrice?: string;
          expenses?: Array<{ amount: string; vatAmount?: string | null }>;
        };
      };
    } | null;
    const recordedExpenses = r.cancelledAt
      ? (archive?.snapshot?.vehicle?.expenses ?? r.vehicle.expenses)
      : r.vehicle.expenses;
    const expensesTotal = recordedExpenses.reduce(
      (acc, e) => acc.plus(e.amount.toString()).minus(e.vatAmount?.toString() ?? 0),
      new Decimal(0),
    );
    const salePriceNum = Number(r.salePrice.toString());
    const realProfitNum = Number(r.realProfit.toString());
    const marginPct = salePriceNum > 0 ? (realProfitNum / salePriceNum) * 100 : 0;
    return {
      ...(r.progress && { progress: r.progress }),
      // Use the same evidence as the receipt detail. Keep the recorded
      // figures intact and flag missing tax inputs separately.
      ...((recordedExpenses.some((expense) => expense.vatAmount == null) ||
        (r.commissionGross == null && !r.commission.isZero())) && { taxReview: true }),
      id: r.id,
      origin: r.origin,
      saleDate: r.saleDate.toISOString(),
      salePrice: r.salePrice.toString(),
      purchasePrice: r.cancelledAt
        ? (archive?.snapshot?.vehicle?.purchasePrice ?? r.vehicle.purchasePrice.toString())
        : r.vehicle.purchasePrice.toString(),
      expensesTotal: expensesTotal.toFixed(2),
      vatAmount: r.vatAmount.toString(),
      commission: r.commission.toString(),
      realProfit: r.realProfit.toString(),
      marginPct,
      deliveryStatus: r.deliveryStatus as DeliveryStatus,
      deliveryDate: r.deliveryDate ? r.deliveryDate.toISOString() : null,
      hasTradeIn: r.tradeIn !== null,
      vehicle: {
        id: r.vehicle.id,
        brand: r.vehicle.brand,
        model: r.vehicle.model,
        year: r.vehicle.year,
        vin: r.vehicle.vin,
        licensePlate: r.vehicle.licensePlate,
      },
      customer: r.customer,
    };
  });

  // Totals are computed before sort/paginate — order doesn't affect sums.
  let totalRevenue = new Decimal(0);
  let totalVat = new Decimal(0);
  let totalExpenses = new Decimal(0);
  let totalCommission = new Decimal(0);
  let totalProfit = new Decimal(0);
  let taxReview = 0;
  for (const r of enriched) {
    totalRevenue = totalRevenue.plus(r.salePrice);
    totalVat = totalVat.plus(r.vatAmount);
    totalExpenses = totalExpenses.plus(r.expensesTotal);
    totalCommission = totalCommission.plus(r.commission);
    totalProfit = totalProfit.plus(r.realProfit);
    if (r.taxReview) taxReview++;
  }
  const totalRevenueNum = Number(totalRevenue.toString());
  const totalProfitNum = Number(totalProfit.toString());
  const avgMarginPct = totalRevenueNum > 0 ? (totalProfitNum / totalRevenueNum) * 100 : 0;

  enriched.sort((a, b) => {
    if (params.followUp === '1') {
      // Group the whole result before pagination. Scheduled handovers come first.
      const rank = { SCHEDULED: 0, PENDING: 1, DELIVERED: 2 };
      const delta = rank[a.deliveryStatus] - rank[b.deliveryStatus];
      if (delta) return delta;
      if (a.deliveryStatus === 'SCHEDULED') {
        const date = (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999');
        if (date) return date;
      }
    }
    let av: number;
    let bv: number;
    switch (sortBy) {
      case 'saleDate':
        av = new Date(a.saleDate).getTime();
        bv = new Date(b.saleDate).getTime();
        break;
      case 'salePrice':
        av = Number(a.salePrice);
        bv = Number(b.salePrice);
        break;
      case 'realProfit':
        av = Number(a.realProfit);
        bv = Number(b.realProfit);
        break;
      case 'marginPct':
        av = a.marginPct;
        bv = b.marginPct;
        break;
    }
    return (sortDir === 'asc' ? av - bv : bv - av) || a.id.localeCompare(b.id);
  });

  const total = enriched.length;
  const items = enriched.slice((page - 1) * pageSize, page * pageSize);
  return {
    ...(collections && { collections }),
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    totals: {
      count: total,
      ...(taxReview && { taxReview }),
      revenue: totalRevenue.toFixed(2),
      vat: totalVat.toFixed(2),
      expenses: totalExpenses.toFixed(2),
      commission: totalCommission.toFixed(2),
      profit: totalProfit.toFixed(2),
      avgMarginPct,
    },
  };
}

export class VehicleNotSellable extends Error {
  constructor(
    public readonly id: string,
    public readonly status: string,
  ) {
    super(`Vehicle ${id} is in status ${status} and cannot be sold`);
    this.name = 'VehicleNotSellable';
  }
}

export class VehicleAlreadySold extends Error {
  constructor(public readonly id: string) {
    super(`Vehicle ${id} already has a sale`);
    this.name = 'VehicleAlreadySold';
  }
}

export class SaleNotFound extends Error {
  constructor(public readonly id: string) {
    super(`Sale ${id} not found`);
    this.name = 'SaleNotFound';
  }
}

/**
 * Raised when the trade-in's STOCK vehicle creation collides with an
 * existing Vehicle on a unique field (vin or licensePlate). The route
 * handler turns this into a 409 with `{ field }` so the form can paint
 * the offending input red without losing the dealer's typed data.
 */
export class TradeInVehicleConflict extends Error {
  constructor(
    public readonly field: 'vin' | 'licensePlate',
    public readonly value: string,
  ) {
    super(`Trade-in vehicle conflict on ${field} (${value})`);
    this.name = 'TradeInVehicleConflict';
  }
}

const SELLABLE_STATUSES = new Set(['AVAILABLE', 'RESERVED', 'DOCS_PENDING']);

interface ActorContext {
  actorId: string;
  actorName: string;
}

async function resolveSaleOrigin(
  tx: Prisma.TransactionClient,
  origin?: SaleOrigin,
  opportunityId?: string,
): Promise<SaleOrigin> {
  if (origin) return origin;
  if (!opportunityId) return 'UNKNOWN';
  const enquiry = await tx.opportunityEvent.findFirst({
    where: { opportunityId, kind: 'WEB' }, select: { id: true },
  });
  return enquiry ? 'WEBSITE' : 'UNKNOWN';
}

import { saveSaleFiles, type decodeSaleFiles } from "./saleFiles.js";

export async function createSale(
  data: SaleCreate,
  actor: ActorContext,
  files: ReturnType<typeof decodeSaleFiles> = [],
): Promise<{
  id: string;
  figures: { margin: string; vatAmount: string; commission: string; realProfit: string };
}> {
  const deliveryProblem = deliveryDateError(data.deliveryStatus, data.deliveryDate);
  if (deliveryProblem) throw new SaleCancellationError(400, deliveryProblem);
  return saleMutation(async (tx) => {
    await lockVehicle(tx, data.vehicleId);
    const vehicle = await tx.vehicle.findUnique({
      where: { id: data.vehicleId },
      include: { sale: { select: { id: true } }, reservations: { where: { closedAt: null }, take: 1 } },
    });
    if (!vehicle) throw new Error(`Vehicle ${data.vehicleId} not found`);
    if (vehicle.sale) throw new VehicleAlreadySold(vehicle.id);
    const reservation = vehicle.reservations?.[0];
    if (reservation?.id !== data.reservationId || (reservation && reservation.customerId !== data.customerId))
      throw new SaleCancellationError(409, 'A reserva mudou. Atualize a ficha e confirme o comprador.');
    if (reservation?.deposit.gt(0)) {
      if (reservation.deposit.gt(new Decimal(data.salePrice).minus(data.tradeIn?.allowanceValue ?? 0)))
        throw new SaleCancellationError(409, 'O sinal excede o preço de venda após a retoma.');
      if (reservation.receivedOn && reservation.receivedOn > data.saleDate)
        throw new SaleCancellationError(409, 'A data da venda é anterior ao sinal da reserva.');
    }
    if (!SELLABLE_STATUSES.has(vehicle.status)) {
      throw new VehicleNotSellable(vehicle.id, vehicle.status);
    }

    const opening = data.receivables;
    if (opening) {
      if (new Decimal(data.salePrice).lte(0) || new Decimal(data.salePrice).gt('9999999999.99'))
        throw new SaleCancellationError(400, 'Indique um preço entre 0,01 € e 9 999 999 999,99 €.');
      if (new Decimal(data.tradeIn?.allowanceValue ?? 0).gt('9999999999.99'))
        throw new SaleCancellationError(400, 'O valor da retoma excede o máximo permitido.');
      const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Lisbon'}).format(new Date());
      const saleDay = data.saleDate.toISOString().slice(0, 10);
      if (opening.payments.some(row => row.receivedOn > today || row.receivedOn > saleDay))
        throw new SaleCancellationError(400, 'A data do recebimento não pode ser posterior à venda nem a hoje.');
      if (reservation && opening.payments.some(row => row.id === reservation.id))
        throw new SaleCancellationError(409, 'O sinal desta reserva já está incluído.');
      const balance = receiptBalance(data.salePrice, data.tradeIn?.allowanceValue ?? '0', opening.financeExpected, [
        {amount: reservation?.deposit.toString() ?? '0', payer: 'CUSTOMER'}, ...opening.payments,
      ]);
      const error = openingBalanceError(balance);
      if (error) throw new SaleCancellationError(400, error);
    }

    await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${data.customerId} FOR UPDATE`;
    const customer = await tx.customer.findUnique({ where: { id: data.customerId } });
    if (!customer) throw new Error(`Customer ${data.customerId} not found`);

    const expensesTotal = await sumVehicleExpenses(tx, vehicle.id);
    // Zod default ensures `commission` is always a string here; if a caller
    // bypasses the schema we fall back to "0" defensively.
    const commission = (data.commission as string | undefined) ?? '0';
    const buyerType = data.buyerType ?? 'PARTICULAR';
    // Trade-in (if any) is a SEPARATE transaction — the dealer "buys" the
    // customer's car at the allowance. It does NOT abate this sale's margin
    // or VAT (PT margin scheme taxes the sale margin regardless of payment
    // form). The allowance only becomes a P&L line when the trade-in car
    // itself is later resold and its own margin is computed there.
    const figures = computeSaleFigures({
      salePrice: data.salePrice,
      purchasePrice: vehicle.purchasePrice.toString(),
      expensesTotal,
      expensesVat: await sumVehicleExpenseVat(tx, vehicle.id),
      commissionGross: data.commissionGross,
      commission,
      buyerType,
    });

    const sale = await tx.sale.create({
      data: {
        origin: await resolveSaleOrigin(tx, data.origin, data.opportunityId),
        vehicleId: vehicle.id,
        originalVehicleId: vehicle.id,
        customerId: customer.id,
        ...(opening && {financeExpected: opening.financeExpected, receiptsReviewed: true}),
        salePrice: new Decimal(data.salePrice as string),
        vatAmount: new Decimal(figures.vatAmount.toString()),
        commission: new Decimal(figures.commission.toString()),
        commissionGross: data.commissionGross,
        commissionVat: data.commissionGross != null ? figures.commissionVat : null,
        commissionDate: data.commissionDate ?? (Number(data.commissionGross) > 0 ? data.saleDate : undefined),
        vatDate: data.vatDate,
        buyerType,
        realProfit: new Decimal(figures.realProfit.toString()),
        saleDate: data.saleDate,
        deliveryDate: data.deliveryDate ?? null,
        deliveryStatus: data.deliveryStatus ?? 'PENDING',
      },
    });

    if (reservation) {
      if (reservation.deposit.gt(0)) {
        await tx.saleReceipt.create({ data: {
          id: reservation.id, saleId: sale.id, kind: 'DEPOSIT', payer: 'CUSTOMER',
          amount: reservation.deposit, method: reservation.method!, receivedOn: reservation.receivedOn!,
          reference: reservation.reference, recordedBy: reservation.recordedBy, recordedByName: reservation.recordedByName,
        } });
      }
      await tx.vehicleReservation.update({ where: { id: reservation.id }, data: {
        closedAt: new Date(), closedBy: actor.actorId, saleId: sale.id,
      } });
    }
    for (const payment of opening?.payments ?? []) {
      await tx.saleReceipt.create({data: {
        ...payment, saleId: sale.id, receivedOn: new Date(payment.receivedOn),
        reference: payment.reference || null, recordedBy: actor.actorId, recordedByName: actor.actorName,
      }});
    }
    await saveSaleFiles(tx,sale.id,vehicle.id,files);
    if (data.opportunityId)
      await recordOpportunitySale(tx, data.opportunityId, vehicle.id, sale.id, actor.actorId, customer.id, customer.email);

    // Flip vehicle to SOLD (or DELIVERED if delivery already done at creation time)
    const nextVehicleStatus = data.deliveryStatus === 'DELIVERED' ? 'DELIVERED' : 'SOLD';
    await tx.vehicle.update({
      where: { id: vehicle.id },
      data: {
        status: nextVehicleStatus,
        // Preserve an unspecified documents-pending status in the editable checklist after the sale.
        ...((vehicle.status === 'DOCS_PENDING' || reservation?.priorStatus === 'DOCS_PENDING') && !pendingSaleDocuments(vehicle.pendingDocFlags).length
          ? { pendingDocFlags: { ...((vehicle.pendingDocFlags as Record<string, boolean> | null) ?? {}), docs: true } }
          : {}),
        soldDate: data.saleDate,
        salePrice: new Decimal(data.salePrice as string),
      },
    });

    // Touch customer's lastContactDate
    await tx.customer.updateMany({
      where: {
        id: customer.id,
        OR: [{ lastContactDate: null }, { lastContactDate: { lt: data.saleDate } }],
      },
      data: { lastContactDate: data.saleDate },
    });

    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'SALE_CREATED',
      entityType: 'sale',
      entityId: sale.id,
      message: `Venda registada: ${vehicle.brand} ${vehicle.model} → ${customer.name}`,
      metadata: {
        origin: sale.origin,
        opportunityId: data.opportunityId ?? null,
        vehicleId: vehicle.id,
        customerId: customer.id,
        salePrice: data.salePrice,
        realProfit: figures.realProfit.toString(),
        previousLastContactDate: customer.lastContactDate?.toISOString() ?? null,
      },
    });

    // Trade-in: when present, persist a TradeIn row tied to the sale, and
    // (STOCK disposition only) create a new Vehicle in inventory whose
    // purchasePrice equals the allowance. Both happen inside this same
    // transaction so the sale is either fully recorded or not at all.
    if (data.tradeIn) {
      const ti = data.tradeIn;
      let resultingVehicleId: string | null = null;
      let newVehicle: { id: string; brand: string; model: string; year: number } | null = null;

      if (ti.disposition === 'STOCK') {
        // Identification follows the main form: plate required, VIN optional.
        // Enters as DRAFT — the dealer hasn't decided the resale price yet.
        // Stays out of "Marcar como Vendida" and the public listing until
        // explicitly published via publishVehicle().
        // We catch P2002 inline here so the route handler can surface a
        // FIELD-LEVEL error in the UI ("VIN duplicado" on the VIN input)
        // rather than a generic 409. The whole transaction rolls back, so
        // the original sale is NOT recorded — the dealer fixes the input
        // (form state preserved) and resubmits.
        try {
          newVehicle = await tx.vehicle.create({
            data: {
              brand: ti.brand,
              model: ti.model,
              year: ti.year,
              fuel: ti.fuel,
              mileage: ti.mileage,
              vin: ti.vin ?? null,
              licensePlate: ti.licensePlate ?? null,
              purchasePrice: new Decimal(ti.allowanceValue as string),
              status: 'DRAFT',
              acquisitionDate: data.saleDate,
              description: ti.notes ?? `Retoma da venda ${sale.id}`,
              pendingDocFlags: ti.pendingDocFlags,
            },
          });
        } catch (err) {
          const e = err as { code?: string; meta?: { target?: string[] | string } };
          if (e.code === 'P2002') {
            const targets = Array.isArray(e.meta?.target)
              ? e.meta!.target!
              : typeof e.meta?.target === 'string'
                ? [e.meta!.target!]
                : [];
            if (targets.includes('vin')) {
              throw new TradeInVehicleConflict('vin', ti.vin as string);
            }
            if (targets.includes('licensePlate')) {
              throw new TradeInVehicleConflict('licensePlate', ti.licensePlate as string);
            }
          }
          throw err;
        }
        resultingVehicleId = newVehicle.id;
      }

      await tx.tradeIn.create({
        data: {
          saleId: sale.id,
          brand: ti.brand,
          model: ti.model,
          year: ti.year,
          fuel: ti.fuel,
          mileage: ti.mileage,
          licensePlate: ti.licensePlate ?? null,
          vin: ti.vin ?? null,
          allowanceValue: new Decimal(ti.allowanceValue as string),
          disposition: ti.disposition,
          resultingVehicleId,
          notes: ti.notes ?? null,
        },
      });

      // Emit TRADE_IN_RECEIVED before VEHICLE_ADDED so the feed reads
      // "venda → retoma recebida → viatura adicionada", matching the
      // dealer's mental model (the retoma is the *cause*, the new stock
      // vehicle is the *consequence*). All three rows share the same
      // transaction timestamp, so emission order is what the feed uses.
      const dispositionLabel = ti.disposition === 'STOCK' ? 'entrou no stock' : 'para abate';
      await emitActivity(tx, {
        actorId: actor.actorId,
        type: 'TRADE_IN_RECEIVED',
        entityType: 'sale',
        entityId: sale.id,
        message: `Retoma recebida (${dispositionLabel}): ${ti.brand} ${ti.model} (${ti.year})`,
        metadata: {
          saleId: sale.id,
          allowanceValue: ti.allowanceValue,
          disposition: ti.disposition,
          resultingVehicleId,
        },
      });

      if (newVehicle) {
        await emitActivity(tx, {
          actorId: actor.actorId,
          type: 'VEHICLE_ADDED',
          entityType: 'vehicle',
          entityId: newVehicle.id,
          message: `Viatura adicionada por retoma (rascunho): ${newVehicle.brand} ${newVehicle.model} (${newVehicle.year})`,
          metadata: { source: 'TRADE_IN', saleId: sale.id, status: 'DRAFT' },
        });
      }
    }

    return {
      id: sale.id,
      figures: {
        margin: figures.margin.toString(),
        vatAmount: figures.vatAmount.toString(),
        commission: figures.commission.toString(),
        realProfit: figures.realProfit.toString(),
      },
    };
  });
}

export async function updateSaleAttribution(
  id: string,
  input: SaleAttribution,
  actor: ActorContext,
) {
  await saleMutation(async (tx) => {
    const ref = await tx.sale.findUnique({ where: { id }, select: { originalVehicleId: true } });
    if (!ref) throw new SaleNotFound(id);
    await lockVehicle(tx, ref.originalVehicleId);
    const sale = await tx.sale.findUnique({
      where: { id },
      select: {
        origin: true,
        cancelledAt: true,
        customerId: true,
        opportunity: { select: { id: true } },
      },
    });
    if (!sale) throw new SaleNotFound(id);
    if (sale.cancelledAt) throw new OpportunityError(409, 'Esta venda foi anulada.');
    const linked = sale.opportunity?.id ?? null;
    if (sale.origin !== input.expectedOrigin || linked !== input.expectedOpportunityId)
      throw new OpportunityError(
        409,
        'A origem ou a conversa mudou. Atualize a ficha antes de guardar.',
      );
    if (linked && input.opportunityId && linked !== input.opportunityId)
      throw new OpportunityError(409, 'Esta venda já tem uma conversa associada.');
    const newLink = linked ? undefined : input.opportunityId;
    if (newLink) {
      await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${sale.customerId} FOR UPDATE`;
      const customer = await tx.customer.findUniqueOrThrow({
        where: { id: sale.customerId },
        select: { email: true },
      });
      await recordOpportunitySale(
        tx,
        newLink,
        ref.originalVehicleId,
        id,
        actor.actorId,
        sale.customerId,
        customer.email,
      );
    }
    const origin = await resolveSaleOrigin(
      tx,
      input.origin,
      input.opportunityId ?? linked ?? undefined,
    );
    if (origin === sale.origin && !newLink) return;
    await tx.sale.update({ where: { id }, data: { origin } });
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'SALE_UPDATED',
      entityType: 'sale',
      entityId: id,
      message: newLink
        ? 'Conversa associada à venda · ' + saleOriginLabels[origin]
        : 'Origem do negócio · ' + saleOriginLabels[origin],
      metadata: {
        origin,
        previousOrigin: sale.origin,
        opportunityId: input.opportunityId ?? linked,
      },
    });
  });
}

export async function updateSaleCommission(
  saleId: string,
  commission: string,
  actor: ActorContext,
  document?: { commissionDate?: Date; vatDate?: Date; gross?: boolean },
): Promise<void> {
  await saleMutation(async (tx) => {
    const target = await tx.sale.findUnique({
      where: { id: saleId },
      select: { vehicleId: true, originalVehicleId: true },
    });
    if (!target) throw new SaleNotFound(saleId);
    await lockVehicle(tx, target.originalVehicleId ?? target.vehicleId!);
    const sale = await tx.sale.findUnique({ where: { id: saleId } });
    if (!sale) throw new SaleNotFound(saleId);
    if (sale.cancelledAt)
      throw new SaleCancellationError(
        409,
        'A comissão de uma venda anulada não pode ser alterada.',
      );
    if (!document?.gross && !document?.vatDate && sale.commission.eq(commission)) return;
    if (document?.gross) {
      const f = computeSaleFigures({
        salePrice: 0,
        purchasePrice: 0,
        expensesTotal: 0,
        commissionGross: commission,
      });
      await tx.sale.update({
        where: { id: saleId },
        data: {
          commissionGross: new Decimal(commission),
          commissionVat: f.commissionVat,
          commission: f.commission,
          commissionDate: document.commissionDate ?? (Number(commission) > 0 ? sale.commissionDate ?? sale.saleDate : null),
          ...(document.vatDate ? { vatDate: document.vatDate } : {}),
        },
      });
      await recomputeSaleIfExists(tx, sale.vehicleId!);
    } else {
      if (sale.commissionGross != null)
        throw new SaleCancellationError(
          400,
          'Esta comissão tem documento bruto. Edite o bruto e a data fiscal.',
        );
      if (document?.vatDate)
        await tx.sale.update({ where: { id: saleId }, data: { vatDate: document.vatDate } });
      await recomputeSaleIfExists(tx, sale.vehicleId!, undefined, commission);
    }
    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'SALE_UPDATED',
      entityType: 'sale',
      entityId: saleId,
      message: 'Comissão de financiamento actualizada',
      metadata: {
        commission: {
          previousNet: sale.commission.toString(),
          input: commission,
          inputIsGross: document?.gross ?? false,
          previousGross: sale.commissionGross?.toString() ?? null,
        },
        fiscalDates: {
          previousSale: sale.vatDate?.toISOString() ?? null,
          sale: document?.vatDate?.toISOString(),
          previousCommission: sale.commissionDate?.toISOString() ?? null,
          commission: document?.commissionDate?.toISOString(),
        },
      },
    });
  });
}

export async function updateSaleDelivery(
  saleId: string,
  payload: { deliveryStatus: DeliveryStatus; deliveryDate?: Date | null },
  actor: ActorContext,
): Promise<void> {
  await saleMutation(async (tx) => {
    const target = await tx.sale.findUnique({
      where: { id: saleId },
      select: { vehicleId: true, originalVehicleId: true },
    });
    if (!target) throw new SaleNotFound(saleId);
    await lockVehicle(tx, target.originalVehicleId ?? target.vehicleId!);
    const existing = await tx.sale.findUnique({
      where: { id: saleId },
      include: { vehicle: { select: { id: true, brand: true, model: true, status: true } } },
    });
    if (!existing) throw new SaleNotFound(saleId);
    if (existing.cancelledAt)
      throw new SaleCancellationError(
        409,
        'Não é possível actualizar a entrega de uma venda anulada.',
      );

    const deliveryProblem = deliveryDateError(
      payload.deliveryStatus,
      payload.deliveryDate === undefined ? existing.deliveryDate : payload.deliveryDate,
    );
    if (deliveryProblem) throw new SaleCancellationError(400, deliveryProblem);
    const updateData: Prisma.SaleUpdateInput = {
      deliveryStatus: payload.deliveryStatus,
    };
    if (payload.deliveryDate !== undefined) {
      updateData.deliveryDate = payload.deliveryDate;
    }

    await tx.sale.update({ where: { id: saleId }, data: updateData });

    const nextStatus = payload.deliveryStatus === 'DELIVERED' ? 'DELIVERED' : 'SOLD';
    if (existing.vehicle.status !== nextStatus) {
      await tx.vehicle.update({
        where: { id: existing.vehicle.id },
        data: { status: nextStatus },
      });
    }

    await emitActivity(tx, {
      actorId: actor.actorId,
      type: 'SALE_UPDATED',
      entityType: 'sale',
      entityId: saleId,
      message: `Entrega atualizada · ${existing.vehicle.brand} ${existing.vehicle.model} → ${{ PENDING: 'Por marcar', SCHEDULED: 'Agendada', DELIVERED: 'Entregue' }[payload.deliveryStatus]}`,
      metadata: { from: existing.deliveryStatus, to: payload.deliveryStatus },
    });
  });
}

export async function createSaleDocumentTask(id: string, dates: SaleDocumentTaskDates, actor: ActorContext) {
  return saleMutation(async (tx) => {
    const ref = await tx.sale.findUnique({ where: { id }, select: { originalVehicleId: true } });
    if (!ref) throw new SaleNotFound(id);
    await lockVehicle(tx, ref.originalVehicleId);
    await lockTaskBoard(tx);
    const sale = await tx.sale.findUnique({ where: { id }, select: {
      cancelledAt: true, documentTaskId: true, vehicleId: true,
      vehicle: { select: { brand: true, model: true, pendingDocFlags: true } },
    }});
    if (!sale || sale.cancelledAt || !sale.vehicleId) throw new TaskValidationError('A venda já não está ativa.');
    if (sale.documentTaskId) return { ok: true };
    const docs = pendingSaleDocuments(sale.vehicle.pendingDocFlags);
    if (!docs.length) throw new TaskValidationError('A viatura já tem os documentos em dia.');
    const task = await insertTask(tx, {
      title: ('Tratar documentos · ' + sale.vehicle.brand + ' ' + sale.vehicle.model).slice(0, 160),
      description: 'Documentos em falta: ' + docs.join(', ') + '.',
      priority: 'MEDIUM', status: 'TODO', recurrence: 'NONE',
      dueDate: new Date(dates.dueDate), reminderDate: dates.reminderDate ? new Date(dates.reminderDate) : undefined,
    }, actor, sale.vehicleId);
    await tx.sale.update({ where: { id }, data: { documentTaskId: task.id } });
    return { ok: true };
  });
}

export async function getSaleById(id: string, actorId?: string) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      documentTask: { select: { id: true, assigneeId: true } },
      receipts: { orderBy: [{ receivedOn: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }] },
      invoice: { select: { status: true, officialNumber: true } },
      opportunity: { select: { id: true, subject: true } },
      vehicle: {
        select: {
          id: true,
          brand: true,
          model: true,
          year: true,
          vin: true,
          licensePlate: true,
          pendingDocFlags: true,
          mileage: true,
          fuel: true,
          purchasePrice: true,
          photos: true,
          status: true,
          expenses: true,
          // When the sold vehicle came into stock as a trade-in itself,
          // expose the originating sale's realProfit so the UI can render
          // the consolidated profit of this deal and the original sale.
          sourceTradeIn: {
            select: {
              id: true,
              allowanceValue: true,
              sale: {
                select: {
                  id: true,
                  saleDate: true,
                  realProfit: true,
                  cancelledAt: true,
                  customer: { select: { id: true, name: true } },
                  vehicle: {
                    select: { id: true, brand: true, model: true, year: true },
                  },
                },
              },
            },
          },
        },
      },
      customer: {
        select: { id: true, name: true, nif: true, phone: true, email: true },
      },
      // Include the trade-in (if any) so the detail page can render the
      // "Retoma" section and link to the resulting stock vehicle.
      tradeIn: true,
    },
  });
  if (!sale) return null;
  const archive = sale.cancellationDecision as {
    snapshot?: {
      vehicle?: {
        purchasePrice?: string;
        expenses?: Array<{ amount: string; vatAmount?: string | null }>;
      };
    };
  } | null;
  const expenses = sale.cancelledAt
    ? (archive?.snapshot?.vehicle?.expenses ?? [])
    : sale.vehicle.expenses;
  const expensesTotal = expenses.reduce((n, e) => n.plus(e.amount.toString()), new Decimal(0));
  const expensesVat = expenses.reduce(
    (n, e) => n.plus(e.vatAmount?.toString() ?? 0),
    new Decimal(0),
  );
  const { documentTask, documentTaskId, ...detail } = sale;
  // Receipt authors are historical snapshots, without a Prisma relation.
  // Look up only the photos, once per sale, preserving the recorded names.
  const authorIds = [...new Set(sale.receipts.map((row) => row.recordedBy))];
  const authors = authorIds.length ? await prisma.user.findMany({
    where: { id: { in: authorIds }, ...((await userLifecycleAvailable()) && { deactivatedAt: null }) },
    select: { id: true, imageUrl: true },
  }) : [];
  const photos = new Map(authors.map(({ id, imageUrl }) => [id, imageUrl]));
  return {
    ...detail,
    receipts: sale.receipts.map((row) => ({
      ...receiptEntry(row),
      recordedByImageUrl: photos.get(row.recordedBy) ?? null,
    })),
    financeExpected: sale.financeExpected?.toFixed(2) ?? null,
    documents: pendingSaleDocuments(sale.vehicle.pendingDocFlags),
    documentTaskCreated: Boolean(documentTaskId),
    documentTaskId: documentTask && (!documentTask.assigneeId || documentTask.assigneeId === actorId) ? documentTask.id : null,
    expensesTotal: expensesTotal.toFixed(2),
    expensesVat: expensesVat.toFixed(2),
    expensesCost: expensesTotal.minus(expensesVat).toFixed(2),
    expensesVatUnknown: expenses.filter((e) => e.vatAmount == null).length,
    commissionGross: sale.commissionGross?.toString() ?? null,
    commissionVat: sale.commissionVat?.toString() ?? null,
    vatBalance: new Decimal(sale.vatAmount.toString())
      .plus(sale.commissionVat?.toString() ?? 0)
      .minus(expensesVat)
      .toFixed(2),
    salePrice: sale.salePrice.toString(),
    vatAmount: sale.vatAmount.toString(),
    commission: sale.commission.toString(),
    realProfit: sale.realProfit.toString(),
    vehicle: {
      ...sale.vehicle,
      purchasePrice: sale.cancelledAt
        ? (archive?.snapshot?.vehicle?.purchasePrice ?? sale.vehicle.purchasePrice.toString())
        : sale.vehicle.purchasePrice.toString(),
      sourceTradeIn: sale.vehicle.sourceTradeIn
        ? {
            id: sale.vehicle.sourceTradeIn.id,
            allowanceValue: sale.vehicle.sourceTradeIn.allowanceValue.toString(),
            sale: {
              id: sale.vehicle.sourceTradeIn.sale.id,
              saleDate: sale.vehicle.sourceTradeIn.sale.saleDate,
              realProfit: sale.vehicle.sourceTradeIn.sale.realProfit.toString(),
              cancelledAt: sale.vehicle.sourceTradeIn.sale.cancelledAt,
              customer: sale.vehicle.sourceTradeIn.sale.customer,
              vehicle: sale.vehicle.sourceTradeIn.sale.vehicle,
            },
          }
        : null,
    },
    tradeIn: sale.tradeIn
      ? {
          ...sale.tradeIn,
          allowanceValue: sale.tradeIn.allowanceValue.toString(),
        }
      : null,
  };
}
