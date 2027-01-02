import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prismaForPglite } from '../../test/prismaForPglite.js';
const mocks = vi.hoisted(() => ({ db: {} as any }));
vi.mock('../../db.js', () => ({ prisma: mocks.db }));
vi.mock('../../env.js', () => ({
  getEnv: () => ({ CLERK_SECRET_KEY: 'isolated-integration-secret' }),
}));
vi.mock('../../logger.js', () => ({ logger: { warn: vi.fn() } }));
import {
  createSale,
  listSales,
  updateSaleDelivery,
  updateSaleCommission,
  getSaleById,
} from './saleService.js';
import { updateVehicle } from './vehicleService.js';
import {
  createVehicleExpense,
  updateVehicleExpense,
  deleteVehicleExpense,
} from './vehicleExpenseService.js';
import { cancelSale, previewSaleCancellation } from './saleCancellationService.js';
import { loadDashboard } from './dashboardService.js';
import { cache } from '../data/cache.js';
import { publicVehicleWhere, publicVehicleDto } from '../data/publicVehicle.js';
import { readCampaignEditor } from './vehicleCampaigns.js';
import {
  createOperationalExpense,
  updateOperationalExpense,
  deleteOperationalExpense,
} from './operationalExpenseService.js';
import type { SaleCancellationDecision } from '@anm/types';
import { receiptBalance, saleCreateSchema } from '@anm/types';
import { recordReceipt } from './saleAccounts.js';
let db: PGlite;
const actor = { actorId: 'admin', actorName: 'Admin' };
const now = new Date('2026-01-25T12:00:00Z');
const chart = () => loadDashboard('admin', now);
const resolveSale = async (id: string, decision: SaleCancellationDecision) =>
  cancelSale(
    id,
    {
      decision,
      confirmed: true,
      reviewToken: (await previewSaleCancellation(id, decision)).reviewToken,
      ...(decision.operation === 'DELETE' ? { deletionConfirmation: 'ELIMINAR' as const } : {}),
    },
    actor,
  );
beforeEach(async () => {
  cache.clearAll();
  db = await PGlite.create();
  for (const m of readdirSync(resolve('prisma/migrations'))
    .filter((n) => /^\d/.test(n))
    .sort())
    await db.exec(readFileSync(resolve('prisma/migrations', m, 'migration.sql'), 'utf8'));
  Object.assign(mocks.db, prismaForPglite(db));
  await db.exec(`INSERT INTO "User" ("id","clerkId","email","name") VALUES ('admin','test-admin','local@example.test','Admin');
    INSERT INTO "Customer" ("id","name","phone","nif","updatedAt") VALUES ('customerA','Cliente A','900000000','123456789',NOW()),('customerB','Cliente B','900000001','123456788',NOW());
    INSERT INTO "Vehicle" ("id","brand","model","year","fuel","mileage","purchasePrice","salePrice","status","acquisitionDate","updatedAt","webPublished","publicSlug") VALUES
    ('A','BMW','A',2020,'DIESEL',10000,10000,16000,'AVAILABLE','2025-10-01',NOW(),true,'bmw-a'),
    ('X','Ford','X',2019,'GASOLINE',20000,2000,5000,'AVAILABLE','2025-09-01',NOW(),false,NULL);
    INSERT INTO "OperationalExpense" ("id","category","description","amount","date") VALUES ('overhead','OTHER','Renda',200,'2026-01-05');`);
}, 30000);
afterEach(async () => {
  await db?.close();
  cache.clearAll();
});
const saleA = async () =>
  createSale(
    {
      vehicleId: 'A',
      customerId: 'customerA',
      salePrice: '16000',
      saleDate: new Date('2025-12-15'),
      vatDate: new Date('2025-12-15'),
      commission: '100',
      buyerType: 'PARTICULAR',
      deliveryStatus: 'PENDING',
      tradeIn: {
        brand: 'Ford',
        model: 'B',
        year: 2019,
        fuel: 'DIESEL',
        mileage: 50000,
        licensePlate: 'BB-00-AA',
        allowanceValue: '3000',
        disposition: 'STOCK',
      },
    },
    actor,
  );

it('opens and recovers the sale balance atomically with the reservation, trade-in and partial payments', async () => {
  const reservationId = '93b1aabc-1122-4398-a242-37f78e03d67f';
  await db.exec(`UPDATE "User" SET "imageUrl"='/admin.png', "name"='Novo nome' WHERE "id"='admin';
    INSERT INTO "User" ("id","clerkId","email","name","imageUrl")
    VALUES ('other','test-other','other@example.test','Admin','/other.png')`);
  await db.query(`INSERT INTO "VehicleReservation" ("id","vehicleId","customerId","priorStatus","deposit","receivedOn","method","recordedBy","recordedByName")
    VALUES ($1,'A','customerA','AVAILABLE',1000,'2025-12-10','CARD','admin','Admin')`, [reservationId]);
  const data = saleCreateSchema.parse({
    vehicleId:'A', customerId:'customerA', reservationId, salePrice:'20000', saleDate:'2025-12-15',
    tradeIn:{brand:'Ford',model:'Retoma',year:2013,fuel:'DIESEL',mileage:80000,allowanceValue:'4000',disposition:'SCRAP'},
    receivables:{payments:[],financeExpected:'12000'},
  });
  const payment = {id:'cf0eca09-4084-4d05-b5f1-bc49fdd464e2', amount:'3000.01', payer:'CUSTOMER' as const,
    method:'CARD' as const,kind:'PAYMENT' as const, receivedOn:'2025-12-15',reference:'Teste'};
  await expect(createSale({...data,receivables:{...data.receivables!,payments:[payment]}},actor)).rejects.toThrow('excede');
  await expect(createSale({...data,receivables:{...data.receivables!,payments:[{...payment,receivedOn:'2025-12-16'}]}},actor)).rejects.toThrow('data');
  expect((await db.query('SELECT id FROM "Sale"')).rows).toHaveLength(0);
  expect((await db.query('SELECT "closedAt" FROM "VehicleReservation"')).rows[0]).toMatchObject({closedAt:null});
  const {id} = await createSale(data,actor);
  await expect(createSale(data,actor)).rejects.toThrow();
  const saved = (await getSaleById(id))!;
  expect(saved.receipts[0]).toMatchObject({
    recordedByName: 'Admin',
    recordedByImageUrl: '/admin.png',
  });
  expect(saved).toMatchObject({
    receiptsReviewed: true,
    financeExpected: '12000.00',
    receipts: [{ id: reservationId, kind: 'DEPOSIT', amount: '1000.00' }],
  });
  expect(
    (await listSales({ followUp: '1' })).items.find((item) => item.id === id)?.progress,
  ).toMatchObject({ remaining: 1500000, customer: 300000, lender: 1200000 });
  expect(
    receiptBalance(
      saved.salePrice,
      saved.tradeIn!.allowanceValue,
      saved.financeExpected,
      saved.receipts,
    ),
  ).toMatchObject({
    paid: 100000,
    remaining: 1500000,
    customerRemaining: 300000,
    lenderRemaining: 1200000,
  });
  await expect(updateVehicle('A', { salePrice: '16000' }, actor)).rejects.toMatchObject({
    status: 409,
    field: 'salePrice',
  });
  const partial = { ...payment, amount: '29.99' };
  const next = saleCreateSchema.parse({
    ...data,
    vehicleId: 'X',
    reservationId: undefined,
    tradeIn: undefined,
    receivables: { financeExpected: '2000.01', payments: [partial] },
  });
  const second = await createSale(next, actor);
  await recordReceipt(second.id, partial, { id: 'admin', name: 'Admin' });
  const other = (await getSaleById(second.id))!;
  expect(other.receipts).toHaveLength(1);
  expect(other.receipts[0]).toMatchObject({amount:'29.99',recordedByName:'Admin',reference:'Teste'});
  expect(receiptBalance(other.salePrice,'0',other.financeExpected,other.receipts).remaining).toBe(1997001);
  // Collection totals cover the entire matching result, even on a one-row
  // page. The deposit, trade-in and lender amounts count exactly once.
  const secondPage = await listSales({ followUp: '1', pageSize: 1, page: 2 });
  expect(secondPage.items).toHaveLength(1);
  expect(secondPage.collections).toEqual({
    count: { DUE: 2, SETTLED: 0, CREDIT: 0, UNVERIFIED: 0 },
    amountDue: '34970.01',
  });
  const pending = await chart();
  expect(pending.analytics?.days.find((d) => d.key === '2025-12-15')).toMatchObject({
    count: 2, revenue: 40000, received: 1029.99, due: 34970.01, unreviewed: 0,
  });
  expect(pending.salesChart.received?.[10]).toBe(1029.99);
  expect(pending.salesChart.due?.[10]).toBe(34970.01);
  expect(pending.salesChart.tradeIns?.[10]).toBe(4000);
  expect(pending.salesChart.credits?.[10]).toBe(0);
  expect(pending.salesChart.unreviewedValue?.[10]).toBe(0);
  await recordReceipt(second.id,{...partial,id:'108dfbc3-c2ab-4e9e-9fd8-2139be035847',payer:'LENDER',amount:'2000.01'},{id:'admin',name:'Admin'});
  await recordReceipt(second.id,{...partial,id:'298df56d-b4f5-46e7-9c7d-fd00294d6077',amount:'17970.00'},{id:'admin',name:'Admin'});
  const settled = (await getSaleById(second.id))!;
  expect(receiptBalance(settled.salePrice,'0',settled.financeExpected,settled.receipts))
    .toMatchObject({paid:2000000,remaining:0,customerRemaining:0,lenderRemaining:0});
  const settledOnly = await listSales({ balance: 'SETTLED' });
  expect(settledOnly.items.map((row) => row.id)).toEqual([second.id]);
  expect(settledOnly.totals).toMatchObject({ count: 1, revenue: '20000.00' });
  expect(settledOnly.collections).toEqual({
    count: { DUE: 1, SETTLED: 1, CREDIT: 0, UNVERIFIED: 0 },
    amountDue: '15000.00',
  });
  const updated = await chart();
  expect(updated.salesChart.received?.[10]).toBe(21000);
  expect(updated.salesChart.due?.[10]).toBe(15000);
  await db.query('UPDATE "SaleReceipt" SET "voidedAt" = NOW() WHERE id = $1', [partial.id]);
  expect((await chart()).salesChart.due?.[10]).toBe(15029.99);
  expect((await listSales({ balance: 'SETTLED' })).items).toHaveLength(0);
  expect((await listSales({ balance: 'DUE' })).collections?.amountDue).toBe('15029.99');

  // A legacy overpayment must not reduce the balance of a different sale.
  await db.query('UPDATE "SaleReceipt" SET amount = amount + 40 WHERE id = $1', [
    '298df56d-b4f5-46e7-9c7d-fd00294d6077',
  ]);
  const credit = (await chart()).salesChart;
  expect(credit.credits?.[10]).toBe(10.01);
  expect(credit.due?.[10]).toBe(15000);
  expect((await listSales({ balance: 'CREDIT' })).items.map((row) => row.id)).toEqual([second.id]);
});

it('keeps scheduled dates separate from confirmed handovers and never creates a receipt on delivery', async () => {
  const future = new Date('2999-06-05T00:00:00Z');
  const input = saleCreateSchema.parse({
    vehicleId: 'A',
    customerId: 'customerA',
    salePrice: '20000',
    saleDate: '2025-12-15',
    deliveryStatus: 'SCHEDULED',
    deliveryDate: future,
    receivables: { payments: [], financeExpected: '7000' },
  });
  await expect(createSale({ ...input, deliveryStatus: 'DELIVERED' }, actor)).rejects.toMatchObject({
    status: 400,
  });
  const { id } = await createSale(input, actor);
  await expect(
    updateSaleDelivery(id, { deliveryStatus: 'DELIVERED', deliveryDate: future }, actor),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    updateSaleDelivery(id, { deliveryStatus: 'DELIVERED' }, actor),
  ).rejects.toMatchObject({ status: 400 });
  expect(await getSaleById(id)).toMatchObject({ deliveryStatus: 'SCHEDULED', receipts: [] });
  await updateSaleDelivery(id, { deliveryStatus: 'DELIVERED', deliveryDate: now }, actor);
  expect(await getSaleById(id)).toMatchObject({ deliveryStatus: 'DELIVERED', receipts: [] });
  const list = await listSales({ followUp: '1', deliveryStatus: 'DELIVERED' });
  expect(list.items[0]?.progress).toMatchObject({
    remaining: 2000000,
    customer: 1300000,
    lender: 700000,
  });
});

it('distinguishes an empty opening account from sales created without receipt information', async () => {
  const baseline = saleCreateSchema.parse({
    vehicleId: 'A',
    customerId: 'customerA',
    salePrice: '3210.09',
    saleDate: '2025-12-15',
  });
  const old = await createSale(baseline, actor);
  expect((await listSales({ followUp: '1' })).collections?.amountDue).toBeNull();
  const fresh = await createSale(
    { ...baseline, vehicleId: 'X', receivables: { payments: [], financeExpected: null } },
    actor,
  );
  expect(
    (await listSales({ followUp: '1' })).items.find((item) => item.id === old.id)?.progress,
  ).toMatchObject({ remaining: null, lender: null, customer: null });
  const review = await listSales({ followUp: '1', balance: 'UNVERIFIED' });
  expect(review.items.map((row) => row.id)).toEqual([old.id]);
  expect(review.collections).toEqual({
    count: { DUE: 1, SETTLED: 0, CREDIT: 0, UNVERIFIED: 1 },
    amountDue: '3210.09',
  });
  expect((await listSales({ balance: 'DUE' })).items.map((row) => row.id)).toEqual([fresh.id]);
  expect((await listSales({ followUp: '1', deliveryStatus: 'DELIVERED' })).total).toBe(0);
  expect((await listSales({})).collections).toBeUndefined();
  expect(await getSaleById(old.id)).toMatchObject({
    receiptsReviewed: false,
    receipts: [],
    financeExpected: null,
  });
  const saved = (await getSaleById(fresh.id))!;
  expect(saved).toMatchObject({receiptsReviewed:true,receipts:[],financeExpected:null});
  expect(receiptBalance(saved.salePrice,'0',saved.financeExpected,saved.receipts))
    .toMatchObject({remaining:321009,paid:0,lenderRemaining:null});
  const data = await chart();
  expect(data.salesChart.unreviewed?.[10]).toBe(1);
  expect(data.salesChart.unreviewedValue?.[10]).toBe(3210.09);
  expect(data.salesChart.tradeIns?.[10]).toBe(0);
  expect(data.salesChart.due?.[10]).toBe(3210.09);
});

describe('real financial services → isolated PostgreSQL → dashboard, lists, customers and public stock', () => {
  it('totals all priced available vehicles past the stock alert, beyond the six preview rows', async () => {
    await db.exec(`INSERT INTO "Vehicle"
      ("id","brand","model","year","fuel","mileage","purchasePrice","salePrice","status","acquisitionDate","updatedAt")
      SELECT 'aged-' || i, 'Renault', 'Clio', 2020, 'DIESEL', 12000, 8000, 10000.25, 'AVAILABLE', '2025-10-10', NOW()
      FROM generate_series(1, 5) AS i;
      INSERT INTO "Vehicle"
      ("id","brand","model","year","fuel","mileage","purchasePrice","salePrice","status","acquisitionDate","updatedAt") VALUES
      ('recent','Ford','Fiesta',2022,'DIESEL',15000,6000,9500,'AVAILABLE','2026-01-21',NOW()),
      ('unpriced','Ford','Focus',2020,'DIESEL',15000,6000,NULL,'AVAILABLE','2025-08-21',NOW()),
      ('reserved','Ford','Focus',2020,'DIESEL',15000,6000,8500,'RESERVED','2025-08-21',NOW());`);
    const data = await chart();
    expect(data.stockAged).toHaveLength(6);
    expect(data.alerts.stockAged).toBe(8);
    expect(data.analytics?.stock.find((row) => row.status === 'AVAILABLE')).toMatchObject({
      count: 9,
      ages: [1, 0, 0, 8],
      priced: 8,
      value: '80501.25',
      agedPriced: 7,
      agedValue: '71001.25',
    });
    expect(data.analytics?.stock.find((row) => row.status === 'RESERVED')?.ages).toEqual([0, 0, 0, 1]);
  });

  it('uses the same open, assigned and overdue criteria as the opportunity list', async () => {
    await db.exec(`INSERT INTO "User" ("id","clerkId","email","name","deactivatedAt")
      VALUES ('old','old','old@example.test','Old',NOW());
      INSERT INTO "Task" (id, title, "dueDate", status, "updatedAt") VALUES
      ('late','A','2026-01-24','TODO',NOW()), ('done','B','2026-01-01','DONE',NOW()),
      ('today','C','2026-01-25','IN_PROGRESS',NOW());
      INSERT INTO "OpportunityStage" (id, name, position) VALUES ('s','Novo',5);
      INSERT INTO "Opportunity" (id, "buyerName", subject, "ownerId", "stageId", "taskId", state) VALUES
      ('a','A','A','admin','s','late','OPEN'), ('b','B','B','old','s','done','OPEN'),
      ('c','C','C',NULL,'s','today','OPEN'), ('d','D','D','admin','s',NULL,'LOST');`);
    expect((await chart()).opportunities).toEqual({ open: 3, mine: 1, unassigned: 2, overdue: 1 });
    expect((await loadDashboard('another', now)).opportunities?.mine).toBe(0);
  });

  it('uses the sale price for the website and campaign catalogue and protects an active discount', async () => {
    await updateVehicle('A', { salePrice: '18000' }, actor);
    expect((await readCampaignEditor(mocks.db)).candidates.find((v) => v.id === 'A')?.price).toBe(
      '18000.00',
    );
    const row = await mocks.db.vehicle.findUnique({ where: { id: 'A' } });
    expect(publicVehicleDto(row).price).toBe('18000.00');
    const setting = {
      revision: 'a27087e8-bfce-4ff2-a8c5-92f139686225',
      items: [
        {
          vehicleId: 'A',
          price: '17000.00',
          durationDays: 7,
          applied: true,
          referencePrice: null,
          startsAt: new Date(Date.now() - 1000).toISOString(),
          endsAt: new Date(Date.now() + 86400000).toISOString(),
        },
      ],
    };
    await db.query('INSERT INTO "AppSetting" (key,value,"updatedAt") VALUES ($1,$2,NOW())', [
      'publicVehicleCampaigns',
      JSON.stringify(setting),
    ]);
    await expect(updateVehicle('A', { salePrice: '16000' }, actor)).rejects.toMatchObject({
      status: 409,
      field: 'salePrice',
    });
    expect((await mocks.db.vehicle.findUnique({ where: { id: 'A' } })).salePrice.toFixed(2)).toBe(
      '18000.00',
    );
    await expect(updateVehicle('A', { salePrice: '0' }, actor)).rejects.toMatchObject({
      field: 'salePrice',
    });
    await expect(updateVehicle('A', { salePrice: null }, actor)).rejects.toMatchObject({
      field: 'salePrice',
    });
  });

  it('clears a public sale price and preserves previous visibility until the price changes', async () => {
    await db.query('UPDATE "Vehicle" SET "publicPriceOnRequest" = TRUE WHERE id = $1', ['A']);
    const row = () => mocks.db.vehicle.findUnique({ where: { id: 'A' } });
    await updateVehicle('A', { salePrice: (await row()).salePrice.toFixed(2) }, actor);
    expect(publicVehicleDto(await row()).price).toBeNull();
    await updateVehicle('A', { salePrice: '20500' }, actor);
    expect(publicVehicleDto(await row()).price).toBe('20500.00');
    await updateVehicle('A', { salePrice: null }, actor);
    const cleared = await row();
    expect(cleared.salePrice).toBeNull();
    expect(cleared.webPublished).toBe(true);
    expect(publicVehicleDto(cleared).price).toBeNull();
  });
  it('restores the recorded older customer contact after deleting an erroneous sale', async () => {
    const previous = new Date('2025-11-01');
    await mocks.db.customer.update({
      where: { id: 'customerA' },
      data: { lastContactDate: previous },
    });
    const a = await saleA();
    await resolveSale(a.id, {
      reason: 'Erro',
      operation: 'DELETE',
      tradeInAction: 'KEEP',
      independentPurchasePrice: '3000',
      independentAcquisitionDate: '2025-12-15',
    });
    expect(
      (await mocks.db.customer.findUnique({ where: { id: 'customerA' } })).lastContactDate,
    ).toEqual(previous);
  });
  it('propagates operational expense create/edit/date move/delete after a primed dashboard cache', async () => {
    await cache.wrap('dashboard:admin', 90000, chart);
    const expense = await createOperationalExpense(
      { category: 'OTHER', description: 'Custo', amount: '25', date: now },
      actor,
    );
    expect(cache.get('dashboard:admin')).toBeUndefined();
    expect((await chart()).kpis.resultadoAposDespesasMes.current).toBe('-225.00');
    await cache.wrap('dashboard:admin', 90000, chart);
    await updateOperationalExpense(
      expense.id,
      { amount: '50', date: new Date('2025-12-20') },
      actor,
    );
    expect(cache.get('dashboard:admin')).toBeUndefined();
    const moved = await chart();
    expect(moved.salesChart.operatingExpenses[10]).toBe(50);
    expect(moved.kpis.despesasOperacionaisMes.current).toBe('200.00');
    await cache.wrap('dashboard:admin', 90000, chart);
    await deleteOperationalExpense(expense.id, actor);
    expect(cache.get('dashboard:admin')).toBeUndefined();
    expect((await chart()).salesChart.operatingExpenses[10]).toBe(0);
  });
  it('preserves newer customer contacts and rejects acquisition dates after sale or in the future', async () => {
    await mocks.db.customer.update({ where: { id: 'customerA' }, data: { lastContactDate: now } });
    const a = await saleA();
    expect(
      (await mocks.db.customer.findUnique({ where: { id: 'customerA' } })).lastContactDate,
    ).toEqual(now);
    await expect(
      updateVehicle('A', { acquisitionDate: new Date('2026-01-01') }, actor),
    ).rejects.toThrow('posterior');
    await expect(
      updateVehicle('X', { acquisitionDate: new Date('2099-01-01') }, actor),
    ).rejects.toThrow('futuro');
    await resolveSale(a.id, {
      reason: 'Erro',
      operation: 'DELETE',
      tradeInAction: 'KEEP',
      independentPurchasePrice: '3000',
      independentAcquisitionDate: '2025-12-15',
    });
    expect(
      (await mocks.db.customer.findUnique({ where: { id: 'customerA' } })).lastContactDate,
    ).toEqual(now);
  });
  it('propagates create, price and expense changes, preserves delivery and recalculates the original sale month', async () => {
    const a = await saleA();
    let data = await chart();
    expect(data.salesChart.sold[10]).toBe(1);
    expect(data.salesChart.ytdSold).toBe(0);
    expect(data.kpis.resultadoAposDespesasMes.current).toBe('-200.00');
    await cache.wrap('dashboard:admin', 90000, chart);
    expect(cache.get('dashboard:admin')).toBeDefined();
    await updateVehicle('A', { purchasePrice: '11000' }, actor);
    expect(cache.get('dashboard:admin')).toBeUndefined();
    const added = await createVehicleExpense(
      {
        vehicleId: 'A',
        category: 'REPAIR',
        description: 'Reparação',
        amount: '250',
        date: now,
        confirmedOnSold: true,
      },
      actor,
    );
    await updateVehicleExpense(added.id, { amount: '500', confirmedOnSold: true }, actor);
    data = await chart();
    const stored = await mocks.db.sale.findUnique({ where: { id: a.id } });
    expect(data.salesChart.profit[10]).toBe(Number(stored.realProfit));
    expect(data.salesChart.vat[10]).toBe(Number(stored.vatAmount));
    await deleteVehicleExpense(added.id, true, actor);
    await updateSaleDelivery(a.id, { deliveryStatus: 'DELIVERED', deliveryDate: now }, actor);
    const list = await listSales({});
    data = await chart();
    expect(list.totals.profit).toBe(data.salesChart.profit[10]!.toFixed(2));
    expect(list.items[0]?.deliveryStatus).toBe('DELIVERED');
    expect((await mocks.db.vehicle.findUnique({ where: { id: 'A' } })).status).toBe('DELIVERED');
    expect(await mocks.db.vehicle.findMany({ where: publicVehicleWhere() })).toEqual([]);
    expect(data.salesChart.ytdSold).toBe(0);
    expect(data.salesChart.totals12m.sold).toBe(1);
  });
  it.each(['CANCEL', 'DELETE'] as const)(
    'propagates %s A+KEEP through B January metrics, preserving C and client B',
    async (operation) => {
      const a = await saleA();
      const intake = await mocks.db.tradeIn.findUnique({ where: { saleId: a.id } });
      const b = intake.resultingVehicleId;
      await updateVehicle(b, { salePrice: '8000', status: 'AVAILABLE' }, actor);
      const bSale = await createSale(
        {
          vehicleId: b,
          customerId: 'customerB',
          salePrice: '8000',
          saleDate: new Date('2026-01-10'),
          vatDate: new Date('2026-01-10'),
          commission: '100',
          buyerType: 'PARTICULAR',
          deliveryStatus: 'DELIVERED',
          tradeIn: {
            brand: 'Renault',
            model: 'C',
            year: 2018,
            fuel: 'GASOLINE',
            mileage: 70000,
            licensePlate: 'CC-00-AA',
            allowanceValue: '2100',
            disposition: 'STOCK',
          },
        },
        actor,
      );
      await createVehicleExpense(
        {
          vehicleId: b,
          category: 'REPAIR',
          description: 'Revisão',
          amount: '250',
          date: now,
          confirmedOnSold: true,
        },
        actor,
      );
      const c = await mocks.db.tradeIn.findUnique({ where: { saleId: bSale.id } });
      const cBefore = await mocks.db.vehicle.findUnique({ where: { id: c.resultingVehicleId } });
      await cache.wrap('dashboard:admin', 90000, chart);
      await resolveSale(a.id, {
        reason: 'Negócio corrigido',
        operation,
        tradeInAction: 'KEEP',
        independentPurchasePrice: '4500',
        independentAcquisitionDate: '2025-12-15',
      });
      expect(cache.get('dashboard:admin')).toBeUndefined();
      const data = await chart();
      expect(data.salesChart.sold[10]).toBe(0);
      expect(data.salesChart.ytdSold).toBe(1);
      expect(data.kpis.lucroMes.current).toBe('2695.53');
      expect(data.salesChart.vat[11]).toBe(654.47);
      expect(data.kpis.resultadoAposDespesasMes.current).toBe('2495.53');
      expect((await listSales({})).totals).toMatchObject({
        count: 1,
        revenue: '8000.00',
        profit: '2695.53',
        vat: '654.47',
        commission: '100.00',
      });
      expect(await mocks.db.tradeIn.findUnique({ where: { resultingVehicleId: b } })).toBeNull();
      expect(await mocks.db.vehicle.findUnique({ where: { id: c.resultingVehicleId } })).toEqual(
        cBefore,
      );
      const valid = await mocks.db.sale.findUnique({ where: { id: bSale.id } });
      expect(valid.customerId).toBe('customerB');
      expect(valid.deliveryStatus).toBe('DELIVERED');
      expect(valid.saleDate.toISOString()).toBe('2026-01-10T00:00:00.000Z');
      expect((await mocks.db.vehicle.findUnique({ where: { id: 'A' } })).webPublished).toBe(false);
      expect(await mocks.db.vehicle.findMany({ where: publicVehicleWhere() })).toEqual([]);
      if (operation === 'DELETE')
        expect(
          (await mocks.db.customer.findUnique({ where: { id: 'customerA' } })).lastContactDate,
        ).toBeNull();
    },
  );
  it('RETURN removes B from inventory while preserving its expenses and excludes A from every active period', async () => {
    const a = await saleA();
    const b = (await mocks.db.tradeIn.findUnique({ where: { saleId: a.id } })).resultingVehicleId;
    await createVehicleExpense(
      { vehicleId: b, category: 'REPAIR', description: 'Diagnóstico', amount: '75', date: now },
      actor,
    );
    await resolveSale(a.id, { reason: 'Negócio desfeito', tradeInAction: 'RETURN' });
    expect((await chart()).salesChart.totals12m.sold).toBe(0);
    expect((await listSales({})).totals.count).toBe(0);
    expect((await mocks.db.vehicle.findUnique({ where: { id: b } })).status).toBe('RETURNED');
    expect(await mocks.db.vehicleExpense.findMany({ where: { vehicleId: b } })).toHaveLength(1);
    expect(
      (
        await mocks.db.vehicle.findMany({
          where: { status: { in: ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'] } },
        })
      )
        .map((v: any) => v.id)
        .sort(),
    ).toEqual(['A', 'X']);
  });
  it('uses calendar YTD and complete twelve-month financial series including expense-only months', async () => {
    await saleA();
    await createSale(
      {
        vehicleId: 'X',
        customerId: 'customerB',
        salePrice: '5000',
        saleDate: new Date('2026-01-01'),
        commission: '0',
        buyerType: 'COMERCIANTE',
        deliveryStatus: 'PENDING',
      },
      actor,
    );
    let data = await chart();
    expect(data.salesChart.ytdRevenue).toBe('5000.00');
    expect(data.analytics?.days).toMatchObject([
      { key: '2025-12-15', count: 1, revenue: 16000 },
      { key: '2026-01-01', count: 1, revenue: 5000 },
      { key: '2026-01-05', count: 0, operatingExpenses: 200 },
    ]);
    expect(data.analytics?.rankings.last[0]?.brand).toBe('BMW');
    expect(data.analytics?.rankings.year.map(row => row.brand)).toEqual(['Ford']);
    expect(data.analytics?.rankings.six).toHaveLength(2);
    expect(data.analytics?.stock).toEqual([]);
    expect(data.analytics?.previous[11]?.key).toBe('2025-01');
    expect(data.salesChart.totals12m.revenue).toBe('21000.00');
    expect(data.salesChart.profit).toHaveLength(12);
    expect(data.salesChart.ytdProfit).toBe('3000.00');
    expect(data.salesChart.ytdResultAfterExpenses).toBe('2800.00');
    data = await loadDashboard('admin', new Date('2025-12-31T23:59:59Z'));
    expect(data.salesChart.ytdRevenue).toBe('16000.00');
    expect(data.salesChart.monthKeys[11]).toBe('2025-12');
  });
});

describe('document VAT periods and propagation', () => {
  it('groups commission VAT with the sale and moves expenses when invoice dates change', async () => {
    const expense = await createVehicleExpense(
      {
        vehicleId: 'X',
        category: 'REPAIR',
        description: 'Fatura stock',
        amount: '1230',
        vatAmount: '230',
        vatDate: new Date('2026-01-03'),
        date: new Date('2025-12-20'),
      },
      actor,
    );
    const a = await saleA();
    await updateSaleCommission(a.id, '123', actor, {
      gross: true,
      commissionDate: new Date('2026-01-08'),
      vatDate: new Date('2025-12-15'),
    });
    let data = await chart();
    expect(data.fiscalVat?.months.find((r) => r.month === '2026-01')).toMatchObject({
      payable: '0.00',
      deductible: '230.00',
      balance: '-230.00',
    });
    expect(data.fiscalVat?.months.find((r) => r.month === '2025-12')?.payable).toBe('1144.95');
    expect(data.salesChart.profit[10]).toBe(4978.05);
    expect((await getSaleById(a.id))?.commission).toBe('100');
    await updateVehicleExpense(expense.id, { vatDate: new Date('2025-12-25') }, actor);
    data = await chart();
    expect(data.fiscalVat?.months.find((r) => r.month === '2026-01')?.deductible ?? '0.00').toBe('0.00');
    expect(data.fiscalVat?.months.find((r) => r.month === '2025-12')?.deductible).toBe('230.00');
    await updateSaleCommission(a.id, '246', actor, {
      gross: true,
    });
    expect((await chart()).fiscalVat?.months.find((r) => r.month === '2025-12')?.payable).toBe(
      '1167.95',
    );
    await createVehicleExpense(
      {
        vehicleId: 'A',
        category: 'OTHER',
        description: 'Sem IVA',
        amount: '100',
        vatAmount: '0',
        vatDate: now,
        date: now,
        confirmedOnSold: true,
      },
      actor,
    );
    const doc = await createVehicleExpense(
      {
        vehicleId: 'A',
        category: 'REPAIR',
        description: 'Reparação',
        amount: '123',
        vatAmount: '23',
        vatDate: now,
        date: now,
        confirmedOnSold: true,
      },
      actor,
    );
    expect((await getSaleById(a.id))?.realProfit).toBe('4878.05');
    expect((await listSales({})).totals.expenses).toBe('200.00');
    await updateVehicleExpense(
      doc.id,
      { amount: '246', vatAmount: '46', confirmedOnSold: true },
      actor,
    );
    expect((await getSaleById(a.id))?.realProfit).toBe('4778.05');
    await deleteVehicleExpense(doc.id, true, actor);
    expect((await getSaleById(a.id))?.realProfit).toBe('4978.05');
  });
  it('never invents historical VAT and validates partial invoice updates atomically', async () => {
    const a = await saleA();
    const legacy = await createVehicleExpense(
      {
        vehicleId: 'A',
        category: 'OTHER',
        description: 'Histórico',
        amount: '50',
        date: now,
        confirmedOnSold: true,
      },
      actor,
    );
    expect((await getSaleById(a.id))?.commissionGross).toBeNull();
    expect((await getSaleById(a.id))?.expensesVatUnknown).toBe(1);
    const pending = await listSales({});
    expect(pending.items.find((row) => row.id === a.id)?.taxReview).toBe(true);
    expect(pending.totals.taxReview).toBe(1);
    expect((await chart()).salesChart.taxReview?.[10]).toBe(1);
    expect((await chart()).fiscalVat?.pendingDocuments).toBe(2);
    await expect(
      updateVehicleExpense(
        legacy.id,
        { vatAmount: '51', vatDate: now, confirmedOnSold: true },
        actor,
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      updateVehicleExpense(legacy.id, { vatAmount: '10', confirmedOnSold: true }, actor),
    ).rejects.toMatchObject({ status: 400 });
    await updateVehicleExpense(
      legacy.id,
      { vatAmount: '10', vatDate: now, confirmedOnSold: true },
      actor,
    );
    await expect(
      updateVehicleExpense(legacy.id, { amount: '5', confirmedOnSold: true }, actor),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      (await mocks.db.vehicleExpense.findUnique({ where: { id: legacy.id } })).amount.toString(),
    ).toBe('50');
    await updateSaleCommission(a.id, '123', actor, { gross: true });
    expect((await getSaleById(a.id))?.commissionVat).toBe('23');
    const complete = await listSales({});
    expect(complete.items.find((row) => row.id === a.id)?.taxReview).toBeUndefined();
    expect(complete.totals.taxReview).toBeUndefined();
    expect((await chart()).salesChart.taxReview?.[10]).toBe(0);
    expect((await chart()).fiscalVat?.pendingDocuments).toBe(0);
  });
});
