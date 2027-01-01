import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { receiptBalance, type SaleReceiptInput } from '@anm/types';
import { recordReceipt, setExpectedFinance, voidReceipt, receiptEntry } from './saleAccounts.js';
import { saveOfficialInvoice, processSaleInvoice } from './saleInvoice.js';
import { createSale, listSales } from './saleService.js';
import { reserveVehicle, cancelReservation } from './vehicleReservation.js';
import { prisma } from '../../db.js';

const { url } = vi.hoisted(() => {
  const url = process.env.ANM_SALE_ACCOUNTS_TEST_DATABASE_URL;
  if (url) {
    const target = new URL(url);
    if (
      target.protocol !== 'postgresql:' ||
      target.hostname !== '127.0.0.1' ||
      !/^\/anm_sale_accounts_test(?:_\d+)?$/.test(target.pathname)
    )
      throw Error('A dedicated local sale accounts database is required.');
  }
  return { url };
});
vi.mock('../../db.js', async () => {
  const { PrismaClient } = await import('@prisma/client');
  return { prisma: url ? new PrismaClient({ datasourceUrl: url }) : {} };
});
vi.mock('../../env.js', () => ({ getEnv: () => ({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }) }));

describe.skipIf(!url)('sale accounts with PostgreSQL', () => {
  let buyer: string;
  const actor = { id: 'staff', name: 'Equipa de teste' };
  beforeAll(async () => {
    await prisma.user.create({ data: { id: actor.id, clerkId: 'fixture-staff', email: 'equipa@example.test', name: actor.name } });
    buyer = (
      await prisma.customer.create({
        data: { name: 'Cliente fictício', phone: '900000000', nif: String(Date.now()).slice(-9) },
      })
    ).id;
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  async function sale() {
    const vehicle = await prisma.vehicle.create({
      data: {
        brand: 'BMW',
        model: 'Teste',
        year: 2020,
        fuel: 'DIESEL',
        purchasePrice: 11000,
        acquisitionDate: new Date(),
      },
    });
    return (
      await prisma.sale.create({
        data: {
          customerId: buyer,
          originalVehicleId: vehicle.id,
          vehicleId: vehicle.id,
          salePrice: 20000,
          vatAmount: 0,
          realProfit: 9000,
          saleDate: new Date(),
          tradeIn: {
            create: {
              brand: 'BMW',
              model: 'Retoma',
              year: 2010,
              fuel: 'DIESEL',
              mileage: 80000,
              allowanceValue: 5000,
              disposition: 'SCRAP',
            },
          },
        },
      })
    ).id;
  }
  const payment = (
    amount: string,
    payer: SaleReceiptInput['payer'] = 'CUSTOMER',
  ): SaleReceiptInput => ({
    id: randomUUID(),
    amount,
    payer,
    method: 'TRANSFER',
    kind: 'DEPOSIT',
    receivedOn: '2026-01-03',
    reference: '',
  });
  const document = () => ({
    number: 'FT TEST/' + randomUUID(),
    pdf: Buffer.from('%PDF-1.7\nfixture\n%%EOF'),
  });
  it('carries the reserved buyer and deposit exactly once under concurrent submissions', async () => {
    const vehicle = await prisma.vehicle.create({ data: {
      brand: 'BMW', model: 'Reserva', year: 2020, fuel: 'DIESEL', purchasePrice: 11000,
      acquisitionDate: new Date('2025-01-01'), status: 'AVAILABLE',
    } });
    const reservation = { id: randomUUID(), customerId: buyer, signal: payment('1000') };
    const vendor = { actorId: actor.id, actorName: actor.name };
    await Promise.all([reserveVehicle(vehicle.id, reservation, actor), reserveVehicle(vehicle.id, reservation, actor)]);
    await expect(reserveVehicle(vehicle.id, { ...reservation, id: randomUUID() }, actor)).rejects.toThrow('disponível');
    const saleData = {
      vehicleId: vehicle.id, customerId: buyer, salePrice: '20000', saleDate: new Date('2026-02-01'),
      deliveryStatus: 'PENDING' as const, buyerType: 'PARTICULAR' as const, commission: '0',
    };
    await expect(createSale(saleData, vendor)).rejects.toThrow('reserva mudou');
    const input = { ...saleData, reservationId: reservation.id };
    await expect(createSale({ ...input, customerId: 'other' }, vendor)).rejects.toThrow('comprador');
    await expect(createSale({ ...input, salePrice: '500' }, vendor)).rejects.toThrow('excede');
    const attempts = await Promise.allSettled([createSale(input, vendor), createSale(input, vendor)]);
    expect(attempts.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const converted = await prisma.vehicleReservation.findUniqueOrThrow({ where: { id: reservation.id } });
    expect(converted.saleId).toBeTruthy();
    const receipts = await prisma.saleReceipt.findMany({ where: { saleId: converted.saleId! } });
    expect(receipts.map(receiptEntry)).toMatchObject([{ id: reservation.id, amount: '1000.00', kind: 'DEPOSIT', recordedByName: actor.name }]);
    expect(receiptBalance('20000', '0', null, receipts.map(receiptEntry)).remaining).toBe(1900000);
  });
  it('releases a reservation and converts a subsequent reservation without recording a payment', async () => {
    const vehicle = await prisma.vehicle.create({ data: {
      brand: 'BMW', model: 'Sem sinal', year: 2020, fuel: 'DIESEL', purchasePrice: 10000,
      acquisitionDate: new Date('2025-01-01'), status: 'DOCS_PENDING',
    } });
    const first = { id: randomUUID(), customerId: buyer };
    await reserveVehicle(vehicle.id, first, actor);
    await cancelReservation(vehicle.id, first.id, 'Cliente desistiu', actor);
    expect((await prisma.vehicle.findUniqueOrThrow({ where: { id: vehicle.id } })).status).toBe('DOCS_PENDING');
    const next = { ...first, id: randomUUID() };
    await reserveVehicle(vehicle.id, next, actor);
    const sale = await createSale({
      reservationId: next.id, vehicleId: vehicle.id, customerId: buyer, salePrice: '15000',
      saleDate: new Date(), commission: '0', buyerType: 'PARTICULAR', deliveryStatus: 'PENDING',
    }, { actorId: actor.id, actorName: actor.name });
    expect(await prisma.saleReceipt.count({ where: { saleId: sale.id } })).toBe(0);
  });
  it('handles deposits, trade-ins, finance, concurrent retries and corrections', async () => {
    const id = await sale();
    const first = payment('1000');
    await Promise.all([recordReceipt(id, first, actor), recordReceipt(id, first, actor)]);
    await setExpectedFinance(id, '10000', null);
    let rows = await prisma.saleReceipt.findMany({ where: { saleId: id } });
    expect(receiptBalance('20000', '5000', '10000', rows.map(receiptEntry))).toMatchObject({
      paid: 100000,
      remaining: 1400000,
      customerRemaining: 400000,
      lenderRemaining: 1000000,
    });
    const results = await Promise.allSettled(
      [1, 2].map(() => recordReceipt(id, payment('4000'), actor)),
    );
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await recordReceipt(id, payment('10000', 'LENDER'), actor);
    await voidReceipt(id, first.id, 'Valor por corrigir', actor.id);
    rows = await prisma.saleReceipt.findMany({ where: { saleId: id } });
    expect(receiptBalance('20000', '5000', '10000', rows.map(receiptEntry)).remaining).toBe(100000);
    expect(rows).toHaveLength(3);
  });
  it('uses the operation id, not the amount, to distinguish a retry from two payments', async () => {
    const id = await sale();
    const first = payment('875.55');
    const second = { ...first, id: randomUUID() };
    await Promise.all([
      recordReceipt(id, first, actor),
      recordReceipt(id, first, actor),
      recordReceipt(id, second, actor),
    ]);
    await expect(recordReceipt(id, { ...first, amount: '875.56' }, actor)).rejects.toMatchObject({
      status: 409,
    });
    const rows = await prisma.saleReceipt.findMany({ where: { saleId: id } });
    expect(rows.map((row) => row.id).sort()).toEqual([first.id, second.id].sort());
    expect(receiptBalance('20000', '5000', null, rows.map(receiptEntry)).paid).toBe(175110);
  });
  it('makes a single claim and reconciles ambiguous results without issuing again', async () => {
    const id = await sale();
    const doc = document();
    const provider = {
      issue: vi.fn(async () => {
        throw Error('Resposta perdida');
      }),
      lookup: vi.fn(async () => null as typeof doc | null),
    };
    expect(await processSaleInvoice(id)).toBe('UNCONFIGURED');
    await Promise.allSettled([processSaleInvoice(id, provider), processSaleInvoice(id, provider)]);
    expect(provider.issue).toHaveBeenCalledTimes(1);
    expect(await processSaleInvoice(id, provider)).toBe('VERIFY');
    await expect(saveOfficialInvoice(id, doc, 'manual', actor.id)).rejects.toMatchObject({
      status: 409,
    });
    provider.lookup.mockResolvedValue(doc);
    expect(await processSaleInvoice(id, provider)).toBe('LINKED');
    expect(provider.lookup).toHaveBeenCalledWith('sale-invoice/' + id);
    expect(await processSaleInvoice(id, provider)).toBe('SKIPPED');
  });
  it('links one manual invoice, finds its sale and vehicle, rejects reuse', async () => {
    const [a, b] = await Promise.all([sale(), sale()]);
    const doc = document();
    await Promise.all([
      saveOfficialInvoice(a, doc, 'manual', actor.id),
      saveOfficialInvoice(a, doc, 'manual', actor.id),
    ]);
    await expect(saveOfficialInvoice(b, doc, 'manual', actor.id)).rejects.toMatchObject({
      status: 409,
    });
    const provider = { issue: vi.fn(), lookup: vi.fn() };
    expect(await processSaleInvoice(a, provider)).toBe('SKIPPED');
    expect(provider.issue).not.toHaveBeenCalled();
    const result = await listSales({ q: doc.number.toLowerCase() });
    expect(result.items.map((x) => [x.id, x.vehicle.model])).toEqual([[a, 'Teste']]);
    // A linked document is not a review of receipts. Keep the invoice filter
    // when computing the cash summary and do not infer payment from the PDF.
    const options = { q: doc.number.toLowerCase(), followUp: '1' } as const;
    const unverified = await listSales({ ...options, balance: 'UNVERIFIED' });
    expect(unverified.items.map((row) => row.id)).toEqual([a]);
    expect(unverified.collections).toEqual({
      count: { DUE: 0, UNVERIFIED: 1, CREDIT: 0, SETTLED: 0 },
      amountDue: null,
    });
    expect((await listSales({ ...options, balance: 'DUE' })).total).toBe(0);
    await recordReceipt(a, payment('100'), actor);
    expect((await listSales(options)).collections?.amountDue).toBeNull();
    expect((await prisma.saleInvoice.findUniqueOrThrow({ where: { saleId: a } })).pdf).toEqual(
      doc.pdf,
    );
  });
});
