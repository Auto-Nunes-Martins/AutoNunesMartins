import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer as createVite } from 'vite';

const crm = fileURLToPath(new URL('../', import.meta.url));
const useWebKit = process.argv.includes('--webkit') || process.env.CRM_TEST_BROWSER === 'webkit';
const vehicleId = 'c000000000000000000000001';
const campaignCars = [
  [vehicleId, 'BMW', 'Série 3 Touring', '23900.00'],
  ['c000000000000000000000011', 'MINI', 'Countryman Cooper D', '21400.00'],
  ['c000000000000000000000012', 'Audi', 'A3 Sportback', '22900.00'],
  ['c000000000000000000000013', 'Peugeot', '308 SW', '19500.00'],
  ['c000000000000000000000014', 'Volvo', 'XC40', '29500.00'],
  ['c000000000000000000000015', 'Renault', 'Clio', '12500.00'],
  ['c000000000000000000000016', 'SEAT', 'Ibiza', '13400.00'],
  ['c000000000000000000000017', 'Toyota', 'Yaris', '18900.00'],
  ['c000000000000000000000018', 'Volkswagen', 'Golf', '21900.00'],
];
const draftId = 'c000000000000000000000002';
const openingSaleId = 'c000000000000000000000094';
const openingBuyer = {
  id: 'buyer-receipts',
  name: 'Cliente de exemplo',
  nif: '123456789',
  phone: '',
  _count: { sales: 0 },
};
let reviewSaleLayout = false;
let openingSalePayload;
const galleryId = 'c000000000000000000000097';
const singlePhotoId = 'c000000000000000000000098';
const fullStripId = 'c000000000000000000000099';
const photoCounts = new Map([
  [openingSaleId, 2],
  [galleryId, 3],
  [singlePhotoId, 1],
  [fullStripId, 16],
]);
const photosFor = (id) =>
  Array.from({ length: photoCounts.get(id) ?? 0 }, (_, index) => ({
    path: `${id}/00000000-0000-4000-8000-00000000000${index}.webp`,
    url: '/fixture-vehicle.svg?photo=' + index,
    width: 96,
    height: 72,
  }));
const fixtureToken = 'local-crm-fixture-token';

let dashboardExample = '';
function dashboardFixture() {
  const monthKeys = Array.from({ length: 12 }, (_, i) => '2026-' + String(i + 1).padStart(2, '0'));
  const sold = [5, 8, 6, 12, 7, 9, 14, 8, 6, 10, 12, 8];
  const revenue = sold.map((n) => n * 18000);
  const profit = sold.map((n) => n * 2100);
  const operatingExpenses = sold.map((_, i) => (i === 8 ? 15600 : 5400));
  const commission = sold.map((n) => n * 90);
  const resultAfterExpenses = profit.map((n, i) => n - operatingExpenses[i]);
  const amount = { current: '144000', previous: '216000', deltaPct: -33 };
  const bestSellers = ['BMW', 'Audi', 'Renault', 'Volvo'].map((brand, i) => ({
    rank: i + 1,
    brand,
    model: ['Série 3', 'A3 Sportback', 'Clio', 'XC40'][i],
    count: [3, 2, 1, 1][i],
  }));
  const days = [1, 4, 6, 7, 8, 10, 12, 13].map((day) => ({
    key: '2026-12-' + String(day).padStart(2, '0'),
    count: 1,
    revenue: 18000,
    profit: 2100,
    commission: 90,
    operatingExpenses: day === 7 ? 4000 : 200,
  }));
  return {
    kpis: {
      vendasMes: { count: 8, previousCount: 12 },
      faturacaoMes: amount,
      lucroMes: amount,
      comissoesMes: amount,
      margemMedia: { current: 11.67 },
      resultadoAposDespesasMes: amount,
      despesasOperacionaisMes: amount,
      sparklines: {
        vendas: sold,
        faturacao: revenue,
        lucro: profit,
        comissoes: commission,
        margem: sold,
      },
    },
    opportunities: { open: 24, mine: 8, unassigned: 3, overdue: 4 },
    salesChart: {
      monthKeys,
      months: 'Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez'.split(' '),
      sold,
      received: revenue.map((n) => n * 0.8),
      due: revenue.map((n) => n * 0.15),
      unreviewed: sold.map((_, i) => (i === 1 ? 1 : 0)),
      profit,
      revenue,
      commission,
      operatingExpenses,
      resultAfterExpenses,
      vat: sold,
      ytdRevenue: '1890000',
      ytdSold: 105,
      ytdAvgMarginPct: 11.67,
      totals12m: { sold: 105 },
    },
    fiscalVat: {
      months: monthKeys.map((month) => ({
        month,
        payable: '3820',
        deductible: '1460',
        balance: '2360',
      })),
      pendingDocuments: 2,
    },
    analytics: {
      asOf: '2026-12-13',
      days,
      previous: [],
      rankings: { month: bestSellers, last: [], six: bestSellers, year: bestSellers },
      stock: [
        {
          status: 'AVAILABLE',
          count: 19,
          ages: [10, 7, 1, 1],
          priced: 19,
          value: '428700',
          agedValue: '47000',
          agedPriced: 2,
        },
        { status: 'RESERVED', count: 4, ages: [2, 2, 0, 0], priced: 4, value: '92000' },
        { status: 'DOCS_PENDING', count: 2, ages: [0, 1, 1, 0], priced: 2, value: '37000' },
      ],
    },
    alerts: {
      stockAged: 2,
      stockAgingDays: 60,
      draftVehicles: 1,
      tasksDueOrOverdue: 0,
      remindersToday: 0,
    },
    stockAged: [
      { ...vehicle, daysInStock: 72, thumbnailUrl: null },
      {
        ...vehicle,
        id: 'stock-2',
        brand: 'Audi',
        model: 'A3 Sportback',
        licensePlate: 'AA-02-AA',
        daysInStock: 68,
        thumbnailUrl: null,
      },
    ],
    bestSellers,
    todayTasks: [
      'Confirmar entrega do BMW Série 3',
      'Pedir segunda chave ao fornecedor',
      'Preparar proposta de financiamento',
      'Atualizar fotografias do Audi A3',
    ].map((title, i) => ({
      id: 'task-' + i,
      title,
      priority: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'][i],
      status: i === 1 ? 'IN_PROGRESS' : 'TODO',
      isOverdue: i === 0,
      assignee: i % 2 ? null : { id: 'fixture', name: 'Operador' },
      dueDate: i === 0 ? '2026-12-10' : i === 1 ? new Date().toISOString() : null,
    })),
    recentActivity: [
      'Venda registada · Renault Clio',
      'Preço atualizado · Audi A3 Sportback',
      'Ficha de cliente criada',
      'Inspeção do BMW Série 3 concluída',
      'Viatura adicionada · Volvo XC40',
      'Despesa de preparação registada',
    ].map((message, i) => ({
      id: 'event-' + i,
      type: [
        'SALE_CREATED',
        'VEHICLE_UPDATED',
        'CUSTOMER_ADDED',
        'TASK_COMPLETED',
        'VEHICLE_ADDED',
        'EXPENSE_ADDED',
      ][i],
      entityType: ['sale', 'vehicle', 'customer', 'task', 'vehicle', 'expense'][i],
      entityId: 'record-' + i,
      actor: { id: 'fixture', name: i % 2 ? 'Oficina' : 'Operador' },
      message,
      createdAt: new Date(Date.now() - (i + 1) ** 2 * 300000).toISOString(),
    })),
  };
}
let stockAgingDays = 30;
const vehicle = {
  id: vehicleId,
  brand: 'BMW',
  model: 'Série 3 Touring xDrive M Sport Performance Edition Longa',
  year: 2022,
  fuel: 'DIESEL',
  mileage: 84250,
  vin: 'WBA12345678901234',
  licensePlate: 'AA-01-AA',
  purchasePrice: '18000.00',
  salePrice: '23500.00',
  status: 'AVAILABLE',
  acquisitionDate: '2025-04-02',
  webPublished: true,
  publicSlug: 'bmw-touring-aaaaaaaaaaaa',
  publicDescription: 'Descrição pública de teste.',
  description: 'Notas internas de teste.',
  publicPrice: null,
  publicTransmission: null,
  publicSpecifications: { powerHp: 190, engineCc: 1995, doors: 5, seats: 5, equipment: [] },
  pendingDocFlags: { docs: false, financing: false, imt: false, registration: false },
  updatedAt: '2026-02-01T00:00:00.000Z',
  createdAt: '2025-04-02T00:00:00.000Z',
  photos: [],
  sale: null,
  expenses: [],
  expensesTotal: '0',
  figures: { margin: '5500', vatAmount: '1028.46', realProfit: '4471.54', commission: '0' },
};
let vite, backend, browser, origin, created;
let campaignFixture = { revision: null, items: [] };
let campaignReplaceBlocked = false;
let profileUnavailable = false;
const campaignAdditions = [];
const writes = [];
let mobileEditVehicle;
let delayVehicleHeader = false;
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const close = async (server) => {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};
const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
};

before(async () => {
  let firstTaskState = 'TODO';
  backend = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const reply = (value, status = 200) =>
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    if (req.headers.authorization !== 'Bearer ' + fixtureToken)
      return reply({ error: 'Fixture auth required' }, 401);
    if (url.pathname === '/api/dashboard/workday')
      return reply({
        requests: [],
        open: 0,
        ...(dashboardExample === 'personal' ? {} : { deliveries: [] }),
      });
    if (url.pathname === '/api/dashboard/personal' && dashboardExample === 'personal')
      return reply({ salesCount: 2, todayTasks: [], recentActivity: [] });
    if (url.pathname === '/api/dashboard') {
      const state = dashboardFixture();
      state.todayTasks[0].status = firstTaskState;
      if (dashboardExample === 'designs') {
        state.todayTasks[0].vehicle = { brand: 'BMW', model: 'Série 3' };
        state.todayTasks[3].vehicle = { brand: 'Audi', model: 'A3' };
        state.recentActivity[1].entityId = vehicleId;
      }
      return reply(state);
    }
    if (url.pathname === '/api/tasks' && dashboardExample === 'designs') {
      const dueDate = url.searchParams.get('dueAfter');
      return reply({
        items: [
          { id: 'upcoming', title: 'Visita de amanhã', assigneeId: null, status: 'TODO', dueDate },
          { id: 'finished', title: 'Visita concluída', assigneeId: null, status: 'DONE', dueDate },
        ],
      });
    }
    if (
      url.pathname === '/api/sales' &&
      url.searchParams.get('pageSize') === '6' &&
      dashboardExample === 'designs'
    ) {
      const { searchParams: q } = url;
      if (q.get('state') !== 'ACTIVE' || q.get('thumbnails') !== '1') return reply({}, 400);
      const month = q.get('dateFrom').slice(0, 7);
      const total =
        q.get('dateFrom') === q.get('dateTo')
          ? 1
          : dashboardFixture().salesChart.sold[Number(month.slice(5)) - 1];
      const page = Number(q.get('page'));
      const items = Array.from({ length: total }, (_, i) => ({
        id: 'sale-' + i,
        salePrice: '18000',
        purchasePrice: '15000',
        expensesTotal: '670',
        vatAmount: '320',
        commission: '90',
        realProfit: '2100',
        marginPct: 11.67,
        saleDate:
          total === 1
            ? q.get('dateFrom')
            : month + '-' + String([1, 4, 6, 7, 8, 10, 12, 13][i] ?? i + 10).padStart(2, '0'),
        vehicle: {
          id: 'car-' + i,
          brand: ['BMW', 'Audi', 'Renault'][i % 3],
          model: ['320d', 'A3', 'Clio'][i % 3],
          year: 2021,
          vin: 'not-for-overview',
          licensePlate: 'not-for-overview',
        },
        customer: { name: 'not-for-overview', nif: 'not-for-overview' },
      }));
      if (q.get('sortBy') === 'saleDate') items.reverse();
      return reply({
        items: items.slice((page - 1) * 6, page * 6),
        total,
        page,
        totalPages: Math.ceil(total / 6),
      });
    }
    if (url.pathname === '/api/tasks/task-0/status' && req.method === 'PATCH') {
      const { status } = await readBody(req);
      if (!['IN_PROGRESS', 'TODO'].includes(status)) return reply({}, 400);
      firstTaskState = status;
      return reply({ status });
    }
    if (url.pathname === '/api/me' && profileUnavailable)
      return reply({ error: 'PRIVATE service error' }, 503);
    if (url.pathname === '/api/me')
      return reply({
        access: {
          createVehicle: true,
          editCatalog: true,
          socialPublishing: true,
          dashboard: dashboardExample === 'personal' ? 'personal' : 'full',
        },
        user: {
          id: 'fixture',
          clerkId: 'fixture',
          email: 'test@example.test',
          name: 'Operador',
          role: 'ADMIN',
        },
      });
    if (url.pathname === '/api/vehicles/stats') return reply({ total: 25, active: 25 });
    if (url.pathname === '/api/settings')
      return reply({
        items: [
          {
            key: 'stockAgingDays',
            label: 'Limite de stock antigo (dias)',
            description: 'Prazo de teste',
            value: stockAgingDays,
          },
        ],
      });
    if (url.pathname === '/api/settings/stockAgingDays' && req.method === 'PUT') {
      stockAgingDays = (await readBody(req)).value;
      return reply({ ok: true, value: stockAgingDays });
    }
    if (url.pathname === '/api/tasks/stats') return reply({ mineActive: 0 });
    const photoIndex = campaignCars.findIndex(
      ([id]) => url.pathname === '/api/homepage-highlights/photos/' + id,
    );
    if (photoIndex >= 0)
      return reply({
        photos: [
          {
            url: '/fixture-campaign.webp?photo=' + (photoIndex % 2),
            width: 960,
            height: 540,
            ...(photoIndex === 0
              ? {
                  coverFraming: { desktop: { x: 22, y: 75 }, mobile: { x: 64, y: 16 } },
                }
              : {}),
          },
        ],
      });
    if (url.pathname === '/api/vehicle-campaigns/add' && req.method === 'POST') {
      const input = await readBody(req);
      campaignAdditions.push(input);
      if (input.revision !== campaignFixture.revision || !input.item || input.items) {
        return reply({ error: 'Adição inválida' }, 400);
      }
      const now = Date.now();
      campaignFixture = {
        revision: String(now),
        items: [
          ...campaignFixture.items,
          {
            ...input.item,
            referencePrice: null,
            applied: true,
            startsAt: new Date(now).toISOString(),
            endsAt: new Date(now + input.item.durationDays * 86_400_000).toISOString(),
          },
        ],
      };
      return reply({ revision: campaignFixture.revision }, 201);
    }
    if (url.pathname === '/api/vehicle-campaigns') {
      if (req.method === 'PUT') {
        if (campaignReplaceBlocked) {
          await readBody(req);
          return reply({ error: 'Pré-visualização só de leitura.' }, 405);
        }
        const input = await readBody(req);
        if (input.revision !== campaignFixture.revision)
          return reply({ error: 'Revisão desatualizada' }, 409);
        const now = Date.now();
        campaignFixture = {
          revision: String(now),
          items: input.items.map((item) => ({
            ...item,
            referencePrice: null,
            applied: true,
            startsAt: new Date(now).toISOString(),
            endsAt: new Date(now + item.durationDays * 86_400_000).toISOString(),
          })),
        };
        return reply({ revision: campaignFixture.revision });
      }
      return reply({
        ...campaignFixture,
        candidates: campaignCars.map(([id, brand, model, price], index) => ({
          id,
          brand,
          model,
          price,
          year: 2021,
          licensePlate: 'AA-0' + index + '-AA',
        })),
      });
    }
    if (url.pathname === '/api/notifications')
      return reply({
        total: 1,
        alerts: { stockAged: 1, tasksDueOrOverdue: 0, remindersToday: 0, draftVehicles: 0 },
        contacts: { unread: 0, items: [] },
        recent: [],
      });
    if (url.pathname === '/api/search' && url.searchParams.get('thumbnails') === '1')
      return reply({ thumbnails: [{ id: vehicleId, thumbnailUrl: '/fixture-vehicle.svg' }] });
    if (url.pathname === '/api/search')
      return reply({
        vehicles: [
          {
            id: vehicleId,
            primary: vehicle.brand + ' ' + vehicle.model,
            secondary: '2022 · Matrícula ' + vehicle.licensePlate + ' · AVAILABLE',
            brand: vehicle.brand,
            hasPhoto: true,
            href: '/viaturas/' + vehicleId,
          },
          {
            id: 'alternate',
            primary: 'BMW X1',
            secondary: '2020 · VIN WBA12345678901234 · RESERVED',
            brand: 'BMW',
            hasPhoto: false,
            href: '/viaturas/alternate',
          },
        ],
        customers: [],
        tasks: [],
        total: 2,
      });
    if (url.pathname === '/api/homepage-highlights/showcase') {
      if (delayVehicleHeader) await new Promise((resolve) => setTimeout(resolve, 270));
      if (dashboardExample === 'personal') return reply({ items: [] });
      if (dashboardExample === 'designs')
        return reply({
          items: campaignCars.slice(0, 6).map(([id, brand, model, price], index) => ({
            id,
            vehicle: { ...vehicle, brand, model, price, slug: 'demo-' + index, photos: [] },
            licensePlate: 'AA-0' + index + '-BB',
            photoIndex: 0,
          })),
        });
      return reply({
        items: [
          {
            id: vehicleId,
            vehicle: { ...vehicle, model: 'Série 3 Touring', price: vehicle.salePrice, photos: [] },
            photoIndex: 0,
            licensePlate: vehicle.licensePlate,
          },
        ],
      });
    }
    if (url.pathname === '/api/vehicles/' + openingSaleId + '/photos/signed') {
      const photos = photosFor(openingSaleId);
      photos[1] = {
        path: photos[1].path,
        url: '/fixture-sale-cover.webp',
        width: 960,
        height: 640,
        variants: [{ width: 480, height: 320, url: '/fixture-sale-thumb.webp' }],
      };
      return reply({ photos });
    }
    if (url.pathname.endsWith('/photos/signed')) {
      return reply({ photos: photosFor(url.pathname.split('/')[3]) });
    }
    if (url.pathname === '/api/vehicles/' + vehicleId)
      return reply(
        mobileEditVehicle ?? {
          ...vehicle,
          photos: photosFor(vehicleId).map((photo) => photo.path),
        },
      );
    if (url.pathname === '/api/vehicles/' + openingSaleId)
      return reply({
        ...vehicle,
        id: openingSaleId,
        model: 'Série 3 Touring',
        description: 'Confirmar a entrega da segunda chave antes de concluir a venda.',
        salePrice: '20000',
        purchasePrice: '15000',
        status: 'RESERVED',
        photos: photosFor(openingSaleId)
          .map((photo) => photo.path)
          .reverse(),
        reservation: {
          id: '93b1aabc-1122-4398-a242-37f78e03d67f',
          deposit: '1000.00',
          customer: openingBuyer,
        },
      });
    if (reviewSaleLayout && url.pathname === '/api/customers')
      return reply({ items: [openingBuyer], total: 1 });
    if (reviewSaleLayout && url.pathname === '/api/sales' && req.method === 'POST') {
      openingSalePayload = await readBody(req);
      return reply({ id: 's-receipts' }, 201);
    }
    if (url.pathname === '/api/vehicles/' + vehicleId + '/facebook') {
      if (delayVehicleHeader) {
        await new Promise((resolve) => setTimeout(resolve, 470));
        return reply({ page: null, posts: [{ kind: 'arrival', state: 'published' }] });
      }
      return reply({ page: null, posts: [] });
    }
    if (
      url.pathname === '/api/vehicles/' + galleryId ||
      url.pathname === '/api/vehicles/' + singlePhotoId ||
      url.pathname === '/api/vehicles/' + fullStripId
    ) {
      const id = url.pathname.split('/').at(-1);
      const photos = photosFor(id).map(({ path }) => path);
      if (id === galleryId) {
        return reply({
          ...vehicle,
          id,
          photos,
          createdAt: '2026-07-05T23:15:00.000Z',
          updatedAt: '2026-07-06T08:45:00.000Z',
        });
      }
      const times =
        id === fullStripId
          ? { updatedAt: vehicle.createdAt }
          : { createdAt: null, updatedAt: '2026-07-05' };
      return reply({ ...vehicle, id, photos, ...times });
    }
    if (url.pathname === '/api/vehicles/' + draftId)
      return reply(created ?? { ...vehicle, id: draftId, status: 'DRAFT' });
    if (url.pathname === '/api/vehicles/' + vehicleId + '/edit' && req.method === 'PUT') {
      const body = await readBody(req);
      writes.push(body);
      if (mobileEditVehicle)
        mobileEditVehicle = {
          ...mobileEditVehicle,
          ...body.data,
          mileage: Number(body.data.mileage),
          updatedAt: '2026-07-06T08:45:00.000Z',
        };
      return reply({ ok: true });
    }
    if (url.pathname === '/api/vehicles' && req.method === 'POST') {
      const body = await readBody(req);
      created = { ...vehicle, ...body, id: draftId, webPublished: false, publicSlug: null };
      return reply({ id: draftId }, 201);
    }
    if (url.pathname === '/api/vehicles') {
      const items =
        url.searchParams.get('status') === 'DRAFT'
          ? [
              {
                ...vehicle,
                id: draftId,
                status: 'DRAFT',
                webPublished: false,
                publicSlug: null,
                isTradeIn: true,
              },
            ]
          : Array.from({ length: 25 }, (_, i) => ({
              ...vehicle,
              id: 'c' + String(i + 1).padStart(24, '0'),
              licensePlate: i === 2 || i === 3 ? null : vehicle.licensePlate,
              vin: i === 1 || i === 3 ? null : vehicle.vin,
              thumbnailUrl: i % 2 ? null : '/fixture-vehicle.svg',
              isTradeIn: i === 0,
              status: i === 2 ? 'RESERVED' : i === 3 ? 'DOCS_PENDING' : 'AVAILABLE',
            }));
      return reply({ items, page: 1, total: items.length, pageSize: 25, totalPages: 1 });
    }
    return reply({ items: [], total: 0 });
  });
  await listen(backend);
  const reserve = createServer();
  await listen(reserve);
  const port = reserve.address().port;
  await close(reserve);
  origin = 'http://127.0.0.1:' + port;
  process.env.PUBLIC_BACKEND_URL = process.env.INTERNAL_BACKEND_URL =
    'http://127.0.0.1:' + backend.address().port;
  process.env.PUBLIC_WEBSITE_URL = 'https://website.fixture';
  process.env.CRM_BASE_PATH = process.env.CRM_FIXTURE_BASE === '/crm' ? '/crm' : '';

  const root = path.join(crm, '.svelte-kit');
  await mkdir(root, { recursive: true });
  const mock = await mkdtemp(path.join(root, 'route-auth-fixture-'));
  const write = (name, content) => writeFile(path.join(mock, name), content);
  await Promise.all([
    write(
      'server.js',
      `
      export const withClerkHandler = () => ({ event, resolve }) => {
        event.locals.auth = () => ({
          userId: event.cookies.get('crm-fixture') === 'signed-in' ? 'fixture' : null,
          getToken: async () => '${fixtureToken}',
        });
        return resolve(event);
      };
      export const buildClerkProps = () => ({});
    `,
    ),
    write(
      'client.js',
      `
      export { default as ClerkProvider, default as ClerkLoading, default as SignOutButton, default as SignIn } from './Pass.svelte';
      export const useClerkContext = () => ({
        isLoaded: true,
        user: { id: 'fixture', firstName: 'Operador', emailAddresses: [], externalAccounts: [], getSessions: async () => [] },
        session: { id: 'fixture-session', getToken: async () => {
          if (window.crmFixtureDelayedToken) await new Promise((resolve) => setTimeout(resolve, 400));
          return '${fixtureToken}';
        } },
      });
    `,
    ),
    write('Pass.svelte', '<script>let { children } = $props();</script>{@render children?.()}'),
  ]);
  vite = await createVite({
    root: crm,
    cacheDir: path.join(mock, 'vite-cache'),
    optimizeDeps: {
      // Keep the Svelte runtime URL stable when the first client route is loaded.
      noDiscovery: true,
      include: [
        '@clerk/themes',
        'lucide-svelte',
        'svelte-sonner',
        'svelte/internal/client',
        'htmlparser2',
        'zod',
      ],
    },
    resolve: {
      dedupe: ['svelte'],
      alias: [
        { find: /^svelte-clerk\/server$/, replacement: path.join(mock, 'server.js') },
        { find: /^svelte-clerk$/, replacement: path.join(mock, 'client.js') },
      ],
    },
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
    logLevel: 'error',
  });
  await vite.listen();
  browser = useWebKit ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  console.log(`CRM browser fixture: ${browser.browserType().name()}`);
});

after(async () => {
  await browser?.close();
  await vite?.close();
  await close(backend);
});

async function openSession(width, reducedMotion = 'no-preference') {
  const context = await browser.newContext({
    viewport: { width, height: 740 },
    isMobile: width < 768,
    hasTouch: width < 768,
    reducedMotion,
  });
  await context.addCookies([{ name: 'crm-fixture', value: 'signed-in', url: origin }]);
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await context.route('**/fixture-vehicle.svg*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72"><rect width="96" height="72" fill="#486c7b"/></svg>',
    }),
  );
  context.on('page', (page) => {
    page.on('pageerror', (error) => console.error(error));
  });
  return context;
}

async function scrollGesture(page, direction) {
  if (useWebKit) {
    // Playwright cannot inject scrolling touch gestures in mobile WebKit.
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'instant' }), direction * 380);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const type = (name, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: name,
      touchPoints: name === 'touchEnd' ? [] : [{ x: 190, y }],
    });
  const start = direction > 0 ? 615 : 280;
  await type('touchStart', start);
  for (let step = 1; step <= 8; step++) {
    await type('touchMove', start - direction * step * 41);
    await new Promise((resolve) => setTimeout(resolve, 28));
  }
  await new Promise((resolve) => setTimeout(resolve, 80));
  await type('touchEnd');
  await cdp.detach();
}

test('real CRM profile retry works without a second sign-in', { timeout: 90000 }, async () => {
  const context = await openSession(390);
  try {
    const page = await context.newPage();
    const base = process.env.CRM_BASE_PATH;
    const target = base + '/site/campanhas';
    profileUnavailable = true;
    if (base) {
      // The public root is served by a separate app on Vercel.
      await page.route(origin + '/', (route) =>
        route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><meta charset="utf-8"><h1>Site p&uacute;blico</h1>',
        }),
      );
      const dashboard = await page.goto(origin + base + '/dashboard', {
        timeout: 60000,
        waitUntil: 'domcontentloaded',
      });
      assert.equal(dashboard.status(), 503);
      await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
      await expect(page.getByText(/CRM-API-503/)).toBeVisible();
      await page.getByRole('link', { name: 'Voltar ao site' }).click();
      await expect(page.getByRole('heading', { name: 'Site público' })).toBeVisible();
    }
    const response = await page.goto(origin + target, {
      timeout: 60000,
      waitUntil: 'domcontentloaded',
    });
    assert.equal(response.status(), 503);
    await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
    await expect(page.getByText(/CRM-API-503/)).toBeVisible();
    await expect(page.locator('body')).not.toContainText('PRIVATE');
    const retry = page.getByRole('link', { name: 'Tentar novamente' });
    await expect(retry).toHaveAttribute('href', target);
    if (base)
      await expect(page.getByRole('link', { name: 'Voltar ao site' })).toHaveAttribute('href', '/');
    profileUnavailable = false;
    await retry.click();
    await expect(page.getByRole('region', { name: 'Catálogo de viaturas' })).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByRole('searchbox', { name: 'Pesquisar no catálogo' })).toBeEnabled();
    await expect(page).toHaveURL(origin + target);
  } finally {
    profileUnavailable = false;
    await context.close();
  }
});

for (const width of [1366, 390]) {
  test(
    `real CRM campaign editor saves and ends a promotion at ${width}px`,
    { timeout: 90000 },
    async () => {
      campaignFixture = { revision: null, items: [] };
      const context = await openSession(width, width < 860 ? 'reduce' : 'no-preference');
      try {
        const page = await context.newPage();
        await page.route('**/fixture-campaign.webp*', (route) => {
          const index = new URL(route.request().url()).searchParams.get('photo');
          const photo =
            index === '1' ? 'preparation-demo-v1-960.webp' : 'showroom-demo-v1-960.webp';
          return route.fulfill({
            path: path.resolve(crm, '../website/static/images/about', photo),
          });
        });
        await page.goto(origin + '/site/campanhas', {
          waitUntil: 'domcontentloaded',
          timeout: 60000,
        });
        await expect(page.getByRole('link', { name: 'Campanhas' })).toHaveAttribute(
          'aria-current',
          'page',
        );
        const tabs = page.getByRole('navigation', { name: 'Secções do site público' });
        await expect(tabs.getByRole('link')).toHaveText(['Destaques', 'Campanhas', 'Avaliações']);
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        const catalog = page.getByRole('region', { name: 'Catálogo de viaturas' });
        const campaigns = page.getByRole('region', { name: 'Em campanha' });
        const search = catalog.getByRole('searchbox');
        const add = catalog.getByRole('button', { name: 'Adicionar BMW Série 3 Touring' });
        const save = page.locator('.showcase-commit button[type=submit]');
        const refusal = page.locator('.showcase-commit [role=alert]');
        const success = campaigns.locator('p[role=status]');
        await expect(campaigns.locator('.absence')).toBeVisible();
        await expect(save).toHaveCount(0);
        await expect(catalog.getByRole('listitem')).toHaveCount(campaignCars.length);
        await expect(catalog).toBeInViewport();
        const catalogueList = catalog.getByRole('list');
        async function assertFixedCatalogue(count) {
          await expect(campaigns.getByRole('article')).toHaveCount(count);
          const [left, right] = await Promise.all([campaigns.boundingBox(), catalog.boundingBox()]);
          if (width < 860) {
            assert.ok(left.y < right.y && left.y + left.height <= right.y + 1);
          } else {
            assert.ok(left.x + left.width <= right.x + 1);
            const size = await catalogueList.evaluate((el) => [
              el.clientHeight,
              el.scrollHeight,
              innerHeight,
            ]);
            assert.ok(size[0] <= size[2] - 285, JSON.stringify(size));
            if (!(await search.inputValue())) assert.ok(size[0] < size[1]);
          }
        }
        await assertFixedCatalogue(0);
        await expect(catalog.getByRole('heading', { name: 'Adicionar viaturas' })).toBeVisible();
        if (width < 860) {
          await page.setViewportSize({ width: 320, height: 740 });
          const navLayout = await tabs.evaluate((nav) => ({
            sameRow:
              new Set([...nav.children].map((link) => link.getBoundingClientRect().top)).size === 1,
            scrollable: nav.scrollWidth > nav.clientWidth,
            noPageOverflow: document.documentElement.scrollWidth <= innerWidth,
          }));
          assert.deepEqual(navLayout, { sameRow: true, scrollable: false, noPageOverflow: true });
          const reviews = tabs.getByRole('link', { name: 'Avaliações' });
          await reviews.focus();
          await expect(reviews).toBeFocused();
          await expect(reviews).toBeInViewport({ ratio: 1 });
          await page.setViewportSize({ width, height: 740 });
          await expect(catalog).toBeInViewport();
          await expect(campaigns.locator('.catalog-link')).toHaveAccessibleName('Adicionar');
        }
        await catalogueList.focus();
        await page.keyboard.press('End');
        await expect
          .poll(() =>
            catalogueList.evaluate((list) =>
              getComputedStyle(list).overflowY === 'visible' ? window.scrollY : list.scrollTop,
            ),
          )
          .toBeGreaterThan(0);
        await search.fill('AA-00-AA');
        await expect(catalog.getByRole('listitem')).toHaveCount(1);
        await search.fill('serie');
        await expect(catalog.getByRole('listitem')).toHaveCount(1);
        await expect
          .poll(async () =>
            catalog
              .locator('img')
              .evaluateAll((images) =>
                images.some((image) => image.complete && image.naturalWidth > 0),
              ),
          )
          .toBe(true);
        const position = width < 860 ? '64% 16%' : '22% 75%';
        await expect(catalog.locator('img')).toHaveCSS('object-position', position);
        const assertPhotoFrame = async (image) => {
          const dimensions = await image.evaluate((img) => {
            const image = img.getBoundingClientRect(),
              frame = img.parentElement.getBoundingClientRect();
            return {
              imageWidth: image.width,
              imageHeight: image.height,
              frameWidth: frame.width,
              frameHeight: frame.height,
            };
          });
          assert.ok(Math.abs(dimensions.imageWidth - dimensions.frameWidth) < 1);
          assert.ok(Math.abs(dimensions.imageHeight - dimensions.frameHeight) < 1);
          assert.ok(Math.abs(dimensions.frameWidth / dimensions.frameHeight - 4 / 3) < 0.01);
        };
        await assertPhotoFrame(catalog.locator('img'));
        await add.click();
        const card = campaigns.getByRole('article');
        await assertFixedCatalogue(1);
        const cardTitle = card.locator('button.identity');
        await expect(cardTitle).toBeFocused();
        await expect(cardTitle).toBeInViewport();
        await expect(cardTitle).toHaveAccessibleName(/BMW Série 3 Touring.*AA-00-AA/);
        await expect(cardTitle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(
          catalog.getByRole('button', { name: 'BMW Série 3 Touring adicionada' }),
        ).toBeDisabled();
        const cardPhoto = card.locator('.campaign-photo img');
        await expect(cardPhoto).toBeVisible();
        await expect(cardPhoto).toHaveCSS('object-position', position);
        await assertPhotoFrame(cardPhoto);
        const price = card.getByRole('textbox', { name: 'Preço de campanha', exact: true });
        await expect(price).toHaveValue('');
        await expect(card.locator('.price-summary')).toContainText('Por guardar');
        await expect(card.locator('.price-summary')).toContainText(/23\s?900,00/);
        await price.fill('128995,47');
        await expect(price).toHaveValue('128\u00a0995,47');
        assert.ok(
          await price.evaluate(
            (el) => el.scrollLeft === 0 && el.getBoundingClientRect().width >= 146,
          ),
        );
        const discount = card.getByRole('textbox', { name: 'Desconto', exact: true });
        await expect(price).toHaveAccessibleDescription(/inferior.*euros/);
        await price.fill('');
        await expect(price).toHaveAccessibleDescription('euros');
        await price.fill('ab21900,50xyz');
        await expect(price).toHaveValue('');
        await price.fill('21900,50');
        await expect(price).toHaveValue('21\u00a0900,50');
        await price.press('End');
        await price.pressSequentially('abc');
        await expect(price).toHaveValue('21\u00a0900,50');
        await price.fill('21900.50');
        await expect(price).toHaveValue('21\u00a0900,50');
        await discount.fill('2500,5');
        await expect(discount).toHaveValue('2\u00a0500,5');
        await expect(price).toHaveValue('21\u00a0399,50');
        await discount.fill('2500.5');
        await expect(price).toHaveValue('21\u00a0399,50');
        await card.getByRole('textbox', { name: 'Duração total', exact: true }).fill('9');
        await expect(card.getByRole('textbox', { name: 'Duração total', exact: true })).toHaveValue(
          '9',
        );
        await price.fill('24000,00');
        await expect(save).toBeDisabled();
        await expect(price).toHaveAttribute('aria-invalid', 'true');
        await expect(price).toHaveAccessibleDescription(/inferior/);
        await expect(card.locator('.proposed')).toHaveCount(0);
        await price.fill('23900,00');
        await expect(price).toHaveAccessibleDescription(/igual ao preço base/);
        await expect(save).toBeDisabled();
        if (width < 860) {
          await campaigns.locator('.catalog-link').click();
          await expect(catalog.getByRole('heading')).toBeFocused();
        }
        await price.fill('21900,00');
        await expect(discount).toHaveValue('2\u00a0000,00');
        await discount.fill('2390');
        await expect(price).toHaveValue('21\u00a0510,00');
        await card.getByRole('textbox', { name: 'Duração total', exact: true }).fill('9');
        const submission = page.waitForResponse(
          (response) =>
            response.request().method() === 'POST' && response.url().endsWith('/site/campanhas'),
        );
        await save.click();
        const result = await (await submission).json();
        assert.equal(result.type, 'success', JSON.stringify(result));
        assert.deepEqual(campaignAdditions.at(-1)?.item, {
          vehicleId,
          price: '21510.00',
          durationDays: 9,
        });
        await expect(campaigns.getByText('Campanhas guardadas.', { exact: true })).toBeVisible({
          timeout: 15000,
        });
        const savedToast = page.locator('[data-site-save="campaign"]').last();
        await expect(savedToast).toContainText('BMW Série 3 Touring');
        await expect(savedToast).toContainText('9 dias');
        await expect(savedToast).toHaveAttribute('data-tone', 'success');
        await expect(savedToast).toHaveCSS('background-image', /linear-gradient\(110deg/);
        await expect(savedToast).toContainText(/21\s*510,00/);
        await expect(savedToast).toContainText(/2390,00|2\s*390,00/);
        await savedToast.screenshot({
          path: path.join(crm, '.svelte-kit', 'campaign-saved-' + width + '.png'),
        });
        assert.equal(campaignFixture.items[0].price, '21510.00');
        assert.equal(campaignFixture.items[0].durationDays, 9);
        await expect(card.getByText('Por guardar')).toHaveCount(0);
        await expect(card.locator('.term')).toContainText(/\d{2}:\d{2}/);
        await expect(card.getByRole('textbox', { name: 'Duração total', exact: true })).toHaveValue(
          '9',
        );
        const removeButton = card.getByRole('button', { name: 'Retirar BMW Série 3 Touring' });
        if (process.env.CAMPAIGN_PREVIEW === '1') {
          await card.screenshot({
            path: path.join(crm, '.svelte-kit', 'campaign-identity-' + width + '.png'),
            animations: 'disabled',
            style: '.topbar,.bottom-nav,[data-sonner-toaster] { visibility: hidden !important; }',
          });
        }
        await cardTitle.click();
        await expect(cardTitle).toHaveAttribute('aria-expanded', 'false');
        await expect(card.locator('.proposed')).toContainText(/21\s?510,00/);
        await expect(price).toHaveCount(0);
        const elements = [
          cardTitle.locator('.name'),
          cardPhoto,
          removeButton,
          card.locator('.price-summary'),
        ];
        const boxes = await Promise.all(elements.map((locator) => locator.boundingBox()));
        for (const [index, a] of boxes.entries()) {
          for (const b of boxes.slice(index + 1)) {
            assert.ok(
              a.x + a.width <= b.x + 0.1 ||
                b.x + b.width <= a.x + 0.1 ||
                a.y + a.height <= b.y + 0.1 ||
                b.y + b.height <= a.y + 0.1,
              JSON.stringify({ a, b }),
            );
          }
        }
        await cardTitle.press('Enter');
        await expect(price).toHaveValue('21\u00a0510,00');
        await removeButton.focus();
        await expect(removeButton).toBeFocused();
        await search.clear();
        await expect(catalog.getByRole('listitem')).toHaveCount(campaignCars.length);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.CAMPAIGN_PREVIEW === '1') {
          await catalog.evaluate((node) => node.scrollIntoView({ block: 'center' }));
          await expect
            .poll(() =>
              catalog
                .locator('img')
                .evaluateAll(
                  (images) =>
                    images.filter((image) => image.complete && image.naturalWidth > 0).length,
                ),
            )
            .toBeGreaterThan(2);
          const screenshot = path.join(
            crm,
            '.svelte-kit',
            'campanhas-crm-inline-' + width + '.png',
          );
          await page.locator('.site-workspace').screenshot({
            path: screenshot,
            animations: 'disabled',
            style: '.topbar, .bottom-nav, .qt-bubble { visibility: hidden !important; }',
          });
          console.log(screenshot);
        }
        campaignReplaceBlocked = true;
        await price.fill('20000,00');
        await save.click();
        await expect(refusal).toContainText('adicionar uma viatura de cada vez');
        assert.equal(campaignFixture.items[0].price, '21510.00');
        await page.locator('.showcase-commit .revert').click();
        await expect(price).toHaveValue('21\u00a0510,00');
        await page.reload();
        await expect(price).toHaveValue('21\u00a0510,00');
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        for (const [, brand, model] of campaignCars.slice(1, 4)) {
          await catalog.getByRole('button', { name: 'Adicionar ' + brand + ' ' + model }).click();
          await expect(
            catalog.getByRole('button', { name: brand + ' ' + model + ' adicionada' }),
          ).toBeDisabled();
          if (brand === 'MINI') {
            await assertFixedCatalogue(2);
            await campaigns
              .getByRole('article')
              .last()
              .getByRole('textbox', { name: 'Preço de campanha', exact: true })
              .fill('19900,00');
            if (width > 860 && process.env.CAMPAIGN_PREVIEW === '1') {
              const screenshot = path.join(
                crm,
                '.svelte-kit',
                'campanhas-crm-dois-cartoes-1366.png',
              );
              await page.locator('.site-workspace').screenshot({
                path: screenshot,
                animations: 'disabled',
                style: '.topbar, .bottom-nav, .qt-bubble { visibility: hidden !important; }',
              });
              console.log(screenshot);
            }
          }
          if (brand === 'Audi') await assertFixedCatalogue(3);
        }
        await assertFixedCatalogue(4);
        await expect(catalog.locator('.limit')).toContainText('A seleção está cheia');
        await expect(catalog.getByRole('button', { name: 'Adicionar Volvo XC40' })).toBeDisabled();
        for (const [index, [, brand, model]] of campaignCars.slice(0, 4).entries()) {
          await campaigns.getByRole('button', { name: 'Retirar ' + brand + ' ' + model }).click();
          await assertFixedCatalogue(3 - index);
        }
        await expect(campaigns.locator('.retired').first()).toContainText(
          'O desconto termina quando guardar.',
        );
        await campaigns
          .locator('.retired')
          .first()
          .getByRole('button', { name: 'Desfazer' })
          .click();
        await assertFixedCatalogue(1);
        await expect(price).toHaveValue('21\u00a0510,00');
        await removeButton.click();
        await expect(add).toBeEnabled();
        assert.equal(campaignFixture.items.length, 1);
        await save.click();
        await expect(refusal).toContainText('adicionar uma viatura de cada vez');
        assert.equal(campaignFixture.items.length, 1);
        campaignReplaceBlocked = false;
        await save.click();
        await expect.poll(() => campaignFixture.items.length).toBe(0);
        await page.reload();
        await expect(campaigns.locator('.absence')).toBeVisible();
        await expect(catalog).toBeVisible();
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        campaignReplaceBlocked = true;
        await catalog.getByRole('button', { name: 'Adicionar MINI Countryman Cooper D' }).click();
        await price.fill('20000,00');
        await card.getByRole('textbox', { name: 'Duração total', exact: true }).fill('12');
        await save.click();
        await expect(success).toContainText('Campanhas guardadas.');
        await expect(price).toHaveValue('20\u00a0000,00');
        await expect(card.getByRole('textbox', { name: 'Duração total', exact: true })).toHaveValue(
          '12',
        );
        assert.equal(campaignFixture.items.length, 1);
        assert.equal(campaignFixture.items[0].applied, true);
        assert.equal(campaignFixture.items[0].referencePrice, null);
        campaignFixture = {
          revision: 'legacy',
          items: [
            {
              vehicleId: campaignCars[1][0],
              price: '20000.00',
              referencePrice: null,
              durationDays: 12,
              startsAt: new Date(Date.now() - 86400000).toISOString(),
              endsAt: new Date(Date.now() + 11 * 86400000).toISOString(),
            },
          ],
        };
        await page.reload();
        await expect(card.getByText('Por aplicar', { exact: true })).toBeVisible();
        await expect(card.getByText('Este preço ainda não se aplica no site.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        const existing = structuredClone(campaignFixture.items[0]);
        const additionsBefore = campaignAdditions.length;
        await catalog.getByRole('button', { name: 'Adicionar Audi A3 Sportback' }).click();
        await campaigns
          .getByRole('article')
          .last()
          .getByRole('textbox', { name: 'Preço de campanha', exact: true })
          .fill('20000,00');
        await save.click();
        await expect(success).toContainText('Campanhas guardadas.');
        assert.equal(campaignAdditions.length, additionsBefore + 1);
        assert.deepEqual(campaignFixture.items[0], existing);
        assert.equal(campaignFixture.items.length, 2);
        campaignReplaceBlocked = false;
        const legacy = card.first().locator('.identity');
        if ((await legacy.getAttribute('aria-expanded')) === 'false') await legacy.click();
        await campaigns.getByRole('button', { name: 'Aplicar este preço' }).click();
        await save.click();
        await expect(success).toContainText('Campanhas guardadas.');
        assert.equal(campaignFixture.items[0].applied, true);

        // The editor hides expired rows, but those rows still fill the append-only endpoint.
        campaignFixture = { revision: 'expired', hasExpired: true, items: [] };
        await page.reload();
        await expect(campaigns.locator('.absence')).toBeVisible();
        await expect(catalog).toBeVisible();
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        const previousAdditions = campaignAdditions.length;
        await add.click();
        await price.fill('22000,00');
        await save.click();
        await expect(success).toContainText('Campanhas guardadas.');
        assert.equal(campaignAdditions.length, previousAdditions);
        assert.equal(campaignFixture.items.length, 1);
        assert.equal(campaignFixture.items[0].vehicleId, vehicleId);
        assert.equal(campaignFixture.items[0].price, '22000.00');
      } finally {
        campaignReplaceBlocked = false;
        await context.close();
      }
    },
  );
}

async function searchFlow(page) {
  const topbar = page.locator('.topbar');
  await expect(topbar.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
    timeout: 30000,
  });
  const toggle = topbar.getByRole('button', { name: 'Pesquisar', exact: true });
  const closeSearch = topbar.getByRole('button', { name: 'Fechar pesquisa' });
  const layer = topbar.locator('.tb-search-expanded');
  const input = layer.getByRole('combobox', { name: 'Pesquisar' });
  await expect(layer).toHaveCSS('opacity', '0');
  const before = await page.evaluate(() => scrollY);
  await topbar.evaluate((node) => {
    window.searchFrames = [];
    const observer = new MutationObserver(() => {
      if (!node.classList.contains('searching')) return;
      observer.disconnect();
      const layer = node.querySelector('.tb-search-expanded');
      const start = performance.now();
      const record = (now) => {
        const close = layer.querySelector('button[aria-label="Fechar pesquisa"]');
        const title = node.querySelector('.home, .tb-return');
        const box = close.getBoundingClientRect();
        window.searchFrames.push({
          opacity: Number(getComputedStyle(layer).opacity),
          width: layer.querySelector('.gs-input-shell').getBoundingClientRect().width,
          titleOpacity: Number(getComputedStyle(title).opacity),
          closeOpacity: Number(getComputedStyle(close).opacity),
          x: box.x,
          y: box.y,
        });
        if (now - start < 260) requestAnimationFrame(record);
      };
      requestAnimationFrame(record);
    });
    observer.observe(node, { attributes: true, attributeFilter: ['class'] });
  });
  await toggle.tap();
  await expect(input).toBeFocused();
  await expect(closeSearch).toBeInViewport();
  await input.fill('BMW');
  await expect(topbar.getByRole('option', { name: /BMW Série 3/ })).toBeVisible();
  const menu = layer.locator('.gs-dropdown');
  await expect(menu).toHaveCSS('opacity', '1');
  await expect(menu.locator('.gs-photo')).toHaveCSS('opacity', '1');
  await expect(menu.locator('.vehicle-status')).toHaveCount(2);
  assert.equal(
    await menu
      .locator('.vehicle-status')
      .evaluateAll((rows) => rows.some((node) => node.scrollWidth > node.clientWidth)),
    false,
  );
  const heights = await menu
    .locator('.is-vehicle')
    .evaluateAll((rows) => rows.map((row) => row.offsetHeight));
  assert.equal(heights.length, 2);
  assert.ok(
    heights.every((h) => h >= 60 && h <= 104),
    JSON.stringify(heights),
  );
  const menuBox = await menu.boundingBox();
  const closeBox = await closeSearch.boundingBox();
  assert.ok(Math.abs(menuBox.x + menuBox.width - closeBox.x - closeBox.width) < 1);
  assert.equal(await menu.evaluate((el) => el.scrollWidth > el.clientWidth), false);
  await expect.poll(() => page.evaluate(() => window.searchFrames.at(-1)?.opacity)).toBe(1);
  const searchMotion = await page.evaluate(() => ({
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    frames: window.searchFrames,
  }));
  assert.equal(
    searchMotion.frames.some((frame) => frame.opacity > 0.05 && frame.opacity < 0.95),
    !searchMotion.reduced,
  );
  const fullWidth = await layer.locator('.gs-input-shell').evaluate((shell) => shell.offsetWidth);
  assert.equal(
    searchMotion.frames.some(({ width }) => width > 44 && width < fullWidth - 4),
    !searchMotion.reduced,
  );
  assert.equal(
    searchMotion.frames.some(
      ({ titleOpacity, closeOpacity, width }) =>
        titleOpacity > 0.05 && titleOpacity < 0.95 && width > 44 && closeOpacity < 0.05,
    ),
    !searchMotion.reduced,
  );
  assert.ok(
    searchMotion.frames.every(
      ({ x, y }) =>
        Math.abs(x - searchMotion.frames[0].x) < 1 && Math.abs(y - searchMotion.frames[0].y) < 1,
    ),
  );
  await expect(page.getByRole('dialog', { name: 'Tarefas rápidas' })).toHaveCount(0);
  await closeSearch.tap();
  await expect(toggle).toBeFocused();
  await expect(layer).toHaveAttribute('inert', '');
  await expect(layer).toHaveCSS('opacity', '0');
  await expect
    .poll(() => page.evaluate((start) => Math.abs(scrollY - start), before))
    .toBeLessThan(3);
  await toggle.tap();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.tap();
  await expect(input).toBeFocused();
  const beforeOutside = await page.evaluate(() => scrollY);
  await page.touchscreen.tap(5, 160);
  await expect(layer).toHaveAttribute('inert', '');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(input).not.toBeFocused();
  await expect
    .poll(() => page.evaluate((previous) => Math.abs(scrollY - previous), beforeOutside))
    .toBeLessThan(1);
}

async function drawerSwipe(locator, fromX, toX) {
  return locator.evaluate(
    (target, [from, to]) => {
      const root = document.documentElement;
      function dispatch(type, x) {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', {
          value: type === 'touchend' ? [] : [{ clientX: x, clientY: 140 }],
        });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      }
      dispatch('touchstart', from);
      const prevented = dispatch('touchmove', to);
      const dragging = root.classList.contains('drawer-dragging');
      dispatch('touchend', to);
      return { prevented, dragging };
    },
    [fromX, toX],
  );
}

test(
  'only the hamburger opens the drawer; leftward swipes close it from either zone',
  { timeout: 90000 },
  async () => {
    const context = await openSession(390);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      const menu = page.getByRole('button', { name: 'Abrir menu' });
      for (const from of [5, 60, 210]) {
        assert.deepEqual(await drawerSwipe(page.locator('main'), from, from + 130), {
          prevented: false,
          dragging: false,
        });
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
      }
      for (const [selector, start, end] of [
        ['.sidebar', 185, 55],
        ['.drawer-backdrop', 345, 140],
      ]) {
        await menu.tap();
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        assert.deepEqual(await drawerSwipe(page.locator(selector), start, end), {
          prevented: true,
          dragging: true,
        });
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await expect(page).toHaveURL(origin + '/viaturas');
      }
    } finally {
      await context.close();
    }
  },
);

async function checkHistoryReturn(page, previousScroll) {
  await page.evaluate(() => {
    const realNow = Date.now;
    Date.now = () => realNow() + 46000;
    window.crmFixtureDelayedToken = true;
    const go = history.go.bind(history);
    window.crmBack = { calls: [], paths: [], frames: [] };
    history.go = (delta) => {
      window.crmBack.calls.push(delta);
      return go(delta);
    };
    window.addEventListener('popstate', () => window.crmBack.paths.push(location.pathname));
    const deadline = performance.now() + 1500;
    const record = () => {
      window.crmBack.frames.push({
        content: Boolean(document.querySelector('main h1')?.textContent.trim()),
        drawer: document.documentElement.classList.contains('drawer-open'),
      });
      if (performance.now() < deadline) requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
  });
  assert.deepEqual(await drawerSwipe(page.locator('main'), 5, 145), {
    prevented: false,
    dragging: false,
  });
  await expect(page.getByRole('button', { name: 'Fechar menu', exact: true })).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/viaturas$/);
  await expect(
    page.locator('.list-count .count-slot').getByText('25 viaturas encontradas'),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate((y) => Math.abs(scrollY - y), previousScroll))
    .toBeLessThanOrEqual(2);
  await expect.poll(() => page.evaluate(() => window.crmBack.frames.length)).toBeGreaterThan(20);
  const { calls, paths, frames } = await page.evaluate(() => window.crmBack);
  assert.deepEqual(calls, []);
  assert.deepEqual(paths, ['/viaturas']);
  assert.ok(frames.every(({ content, drawer }) => content && !drawer));
}

async function checkVehicleRows(page, width) {
  await page.getByRole('button', { name: 'Lista compacta' }).tap();
  const rows = page.locator('article.linked-row');
  await rows.first().waitFor();
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-switching-stock'));
  const photo = rows.first().locator('.mobile-vehicle-photo');
  const placeholder = rows.nth(1).locator('.mobile-vehicle-photo');
  // Keep other row controls visible below the menu even for multi-line model names.
  await rows
    .first()
    .evaluate((el) =>
      scrollTo({ top: scrollY + el.getBoundingClientRect().top - 105, behavior: 'instant' }),
    );
  await page.waitForTimeout(330);
  await expect
    .poll(() => photo.locator('img').evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(placeholder.locator('svg')).toBeVisible();
  const boxes = await Promise.all([photo.boundingBox(), placeholder.boundingBox()]);
  assert.ok(
    boxes.every(
      (box) =>
        box.width >= 72 && box.height >= 46 && Math.abs(box.width / box.height - 1.55) < 0.02,
    ),
    JSON.stringify(boxes),
  );
  assert.equal(boxes[0].width, boxes[1].width);
  await expect(
    rows.first().locator('[title="' + vehicle.brand + ' ' + vehicle.model + '"]'),
  ).toHaveCSS('-webkit-line-clamp', '2');
  const menuButton = rows.first().getByRole('button', { name: /Mais opções/ });
  const price = rows.first().locator('[title="Preço de venda"]');
  const [priceBox, rowLinkBox] = await Promise.all([
    price.boundingBox(),
    rows.first().locator('.mobile-vehicle-link').boundingBox(),
  ]);
  assert.ok(Math.abs(priceBox.x + priceBox.width - (rowLinkBox.x + rowLinkBox.width)) < 2);
  const buttonBox = await menuButton.boundingBox();
  assert.ok(
    buttonBox.width >= 44 && buttonBox.height >= 44 && buttonBox.x + buttonBox.width <= width,
  );
  await menuButton.tap();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await expect(rows.first().getByRole('menuitem', { name: 'Editar', exact: true })).toBeVisible();
  const listUrl = page.url();
  const openRowBox = await rows.first().locator('.mobile-vehicle-link').boundingBox();
  assert.ok(openRowBox);
  const outside = { x: openRowBox.x + 5, y: openRowBox.y + openRowBox.height / 2 };
  const dismiss = page.locator('.action-popover:popover-open .action-dismiss');
  await page.mouse.move(outside.x, outside.y);
  await page.mouse.down();
  try {
    await expect(dismiss).toHaveCSS('box-shadow', 'none', { timeout: 1500 });
    await expect(dismiss).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(dismiss).not.toBeFocused();
  } finally {
    await page.mouse.up();
  }
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(listUrl);
  await menuButton.tap();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await page.touchscreen.tap(outside.x, outside.y);
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(listUrl);
  await menuButton.tap();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  const otherTrigger = await page.evaluate(() => {
    const dismiss = document.querySelector('.action-popover:popover-open .action-dismiss');
    return [...document.querySelectorAll('article .more-button')]
      .slice(1)
      .map((button) => {
        const box = button.getBoundingClientRect();
        return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
      })
      .find(
        ({ x, y }) => y > 75 && y < innerHeight - 75 && document.elementFromPoint(x, y) === dismiss,
      );
  });
  assert.ok(otherTrigger);
  await page.touchscreen.tap(otherTrigger.x, otherTrigger.y);
  await expect(page.locator('.action-popover:popover-open')).toHaveCount(0);
  await expect(page).toHaveURL(listUrl);
  await page.touchscreen.tap(otherTrigger.x, otherTrigger.y);
  await expect(page.locator('.action-popover:popover-open')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.evaluate(() => scrollBy({ top: -90, behavior: 'instant' }));
  await page.waitForTimeout(300);
  await menuButton.tap();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  const quickTask = page.getByRole('button', { name: 'Nova tarefa rápida' });
  const create = page.getByRole('button', { name: 'Criar', exact: true });
  const taskBox = await create.boundingBox();
  assert.ok(taskBox);
  await page.touchscreen.tap(taskBox.x + taskBox.width / 2, taskBox.y + taskBox.height / 2);
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('dialog', { name: 'Tarefas rápidas' })).toHaveCount(0);
  await expect(create).toHaveAttribute('aria-expanded', 'false');
  await create.tap();
  await quickTask.tap();
  const quickPanel = page.getByRole('dialog', { name: 'Tarefas rápidas' });
  await expect(quickPanel).toBeVisible();
  await quickPanel.getByRole('button', { name: 'Fechar', exact: true }).tap();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await menuButton.focus();
  await menuButton.press('Enter');
  const firstAction = rows.first().getByRole('menuitem').first();
  await expect(firstAction).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menuButton).toBeFocused();
  for (const index of [0, 2, 3]) {
    const tags = rows
      .nth(index)
      .locator('.mobile-vehicle-tags > :is(.vehicle-state-chip,.status-line)');
    const boxes = await tags.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { top, left, right, height } = node.getBoundingClientRect();
        return {
          center: top + height / 2,
          left,
          right,
          overflows: node.scrollWidth > node.clientWidth + 1,
        };
      }),
    );
    assert.ok(
      boxes.length >= 1 &&
        boxes.every((box) => box.left >= 0 && box.right <= width && !box.overflows),
      JSON.stringify(boxes),
    );
    for (let i = 1; i < boxes.length; i++) {
      const before = boxes[i - 1],
        next = boxes[i];
      assert.ok(
        Math.abs(next.center - before.center) < 1
          ? next.left >= before.right
          : next.center >= before.center + 15,
        JSON.stringify(boxes),
      );
    }
    if (index === 0) {
      assert.equal(boxes.length, 3);
      await expect(
        rows.first().locator('.mobile-vehicle-tags').getByRole('img', { name: 'Retoma' }),
      ).toBeVisible();
    }
  }
}

async function photoGesture(surface, dx, dy, x = 155) {
  return surface.evaluate(
    (node, { dx, dy, x }) => {
      const y = node.getBoundingClientRect().top + 60;
      function dispatch(type, offsetX, offsetY) {
        const point = { clientX: x + offsetX, clientY: y + offsetY, identifier: 1 };
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperties(event, {
          touches: { value: type === 'touchend' ? [] : [point] },
          changedTouches: { value: [point] },
        });
        node.dispatchEvent(event);
        return event.defaultPrevented;
      }
      dispatch('touchstart', 0, 0);
      const claimed = dispatch('touchmove', dx / 2, dy / 2);
      dispatch('touchend', dx, dy);
      return claimed;
    },
    { dx, dy, x },
  );
}

test(
  'real CRM photo detail mobile gestures, controls and viewer',
  { timeout: 120000 },
  async () => {
    const context = await openSession(390);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas/' + galleryId, { waitUntil: 'commit', timeout: 60000 });
      const surface = page.locator('.photo-preview .photo-open');
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 1 de 3', { timeout: 30000 });
      const recordTimes = page.locator('.vehicle-record-times');
      await expect(recordTimes.locator('time')).toHaveCount(2);
      await expect(recordTimes).toBeVisible();
      await expect(recordTimes).not.toBeInViewport();
      await expect(page.getByText('Editar fotografias', { exact: true })).toHaveCount(0);
      await expect(page.locator('.photo-preview .photo-step').first()).toBeHidden();
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      assert.equal(await photoGesture(surface, 86, 0), true);
      await expect(page.getByRole('button', { name: 'Abrir menu' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 1 de 3');
      assert.equal(await photoGesture(surface, 15, 95), false);
      assert.equal(await photoGesture(surface, 86, 0, 10), false);
      assert.equal(await photoGesture(surface, -88, 3), true);
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 2 de 3');
      await expect(
        page.getByRole('button', { name: 'Selecionar fotografia 2', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Selecionar fotografia 3', exact: true }).tap();
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 3 de 3');
      assert.equal(await photoGesture(surface, -88, 0), true);
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 3 de 3');
      await surface.press('Enter');
      const viewer = page.locator('.crm-photo-viewer');
      const viewerPhoto = viewer.locator('.photo-rail-slide:not([inert]) img');
      const position = viewer.locator('.viewer-photo-position');
      const closeViewer = viewer.getByRole('button', { name: 'Fechar fotografia' });
      const viewerThumbnail = (index) =>
        viewer.getByRole('button', { name: `Ver fotografia ${index}`, exact: true });
      await expect(viewer).toBeVisible();
      await expect(viewer.locator('.viewer-step')).toHaveCount(0);
      await expect(position).toHaveText('3 / 3');
      await expect(viewerThumbnail(3)).toHaveAttribute('aria-pressed', 'true');
      await expect(viewerThumbnail(3).locator('img')).toBeVisible();
      const strip = await viewer.locator('.viewer-thumbnails').boundingBox();
      const stage = await viewer.locator('.viewer-stage').boundingBox();
      assert.ok(strip.y >= stage.y + stage.height && strip.height >= 56);
      assert.equal(await photoGesture(viewerPhoto, 90, 0), true);
      await expect(position).toHaveText('2 / 3');
      await expect(viewerThumbnail(2)).toHaveAttribute('aria-pressed', 'true');
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'scale', { configurable: true, value: 2 });
        visualViewport.dispatchEvent(new Event('resize'));
      });
      assert.equal(await photoGesture(viewerPhoto, 90, 0), false);
      await expect(position).toHaveText('2 / 3');
      await page.evaluate(() => {
        delete visualViewport.scale;
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await viewerThumbnail(1).tap();
      await expect(position).toHaveText('1 / 3');
      await expect(viewerThumbnail(1)).toHaveAttribute('aria-pressed', 'true');
      const closeBox = await closeViewer.boundingBox();
      assert.equal(closeBox.width, 48);
      await page.mouse.move(closeBox.x + closeBox.width / 2, closeBox.y + closeBox.height / 2);
      await page.mouse.down();
      try {
        await expect(closeViewer).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.18)');
      } finally {
        await page.mouse.up();
      }
      await expect(viewer).toBeHidden();
      await expect(surface).toBeFocused();
      await expect(
        page.getByRole('button', { name: 'Selecionar fotografia 1', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await surface.press('Enter');
      await expect(viewerPhoto).toBeVisible();
      await expect
        .poll(() => viewerPhoto.evaluate((image) => image.naturalWidth))
        .toBeGreaterThan(0);
      const frame = await viewerPhoto.boundingBox();
      await page.touchscreen.tap(frame.x + frame.width / 2, frame.y + frame.height / 2);
      await expect(viewer).toBeVisible();
      await page.touchscreen.tap(3, frame.y + frame.height / 2);
      await expect(viewer).toBeHidden();
      await surface.press('Enter');
      await expect(viewerPhoto).toBeVisible();
      assert.equal(await photoGesture(viewerPhoto, 0, 220), true);
      await expect(viewer).toBeHidden();
      await expect(surface).toBeFocused();
      await page.goto(origin + '/viaturas/' + singlePhotoId);
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 1 de 1', { timeout: 30000 });
      await expect(page.locator('.photo-preview .photo-step')).toHaveCount(0);
      await expect(page.locator('.detail-thumbnails')).toHaveCount(0);
      assert.equal(await photoGesture(surface, -90, 0), false);
      await surface.press('Enter');
      await expect(position).toHaveText('1 / 1');
      await expect(viewerThumbnail(1)).toHaveAttribute('aria-pressed', 'true');
      await viewer.getByRole('button', { name: 'Fechar fotografia' }).tap();
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.goto(origin + '/viaturas/' + galleryId);
      await expect(recordTimes).toBeVisible();
      await expect(recordTimes.locator('time').first()).toHaveText(/06\/07\/2026.*00:15/);
      await expect(recordTimes.locator('time').last()).toHaveText(/06\/07\/2026.*09:45/);
      await expect(page.getByText('Editar fotografias', { exact: true })).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Fotografia seguinte', exact: true }),
      ).toBeVisible();
      await page.goto(origin + '/viaturas/' + singlePhotoId);
      await expect(recordTimes).toHaveCount(0);
    } finally {
      await context.close();
    }
  },
);

async function captureOpening(page, selector, open, sampleTimes = []) {
  await page.evaluate(
    ({ selector, sampleTimes }) => {
      window.openingAnimations = new Promise((resolve) => {
        const observer = new MutationObserver(() => {
          const panel = document.querySelector(selector);
          if (!panel) return;
          observer.disconnect();
          requestAnimationFrame(() => {
            const animations = panel.getAnimations();
            const durations = animations.map((animation) => animation.effect.getTiming().duration);
            if (!sampleTimes.length) return resolve(durations);
            const [animation] = animations;
            if (!animation) return resolve({ durations, frames: [] });
            const elapsed = animation.currentTime;
            animation.pause();
            const frames = sampleTimes.map((time) => {
              animation.currentTime = time;
              const style = getComputedStyle(panel);
              return {
                opacity: Number(style.opacity),
                y: new DOMMatrixReadOnly(style.transform).m42,
                height: panel.offsetHeight,
                gap:
                  panel.getBoundingClientRect().top -
                  panel.parentElement.querySelector('.gs-input-shell').getBoundingClientRect()
                    .bottom,
              };
            });
            animation.currentTime = elapsed;
            animation.play();
            resolve({ durations, frames });
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
      });
    },
    { selector, sampleTimes },
  );
  await open();
  return page.evaluate(() => window.openingAnimations);
}

function desktopHoverBorder(page) {
  return page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-border-strong)';
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
}

test('real CRM desktop list alignment and panel animations', { timeout: 90000 }, async () => {
  const context = await openSession(1600);
  try {
    const page = await context.newPage();
    await page.goto(origin + '/viaturas', { timeout: 60000 });
    await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
      timeout: 30000,
    });
    await page.getByRole('button', { name: 'Lista compacta' }).click();
    await expect(page.locator('html[data-switching-stock]')).toHaveCount(0);
    const rows = page.locator('table tbody tr');
    const identifiers = (row) => rows.nth(row).locator('.vehicle-identifiers');
    await expect(identifiers(0).locator('.vehicle-plate')).toHaveText(vehicle.licensePlate);
    await expect(identifiers(0).locator('.vehicle-vin')).toHaveText(vehicle.vin);
    await expect(identifiers(1)).toHaveText(vehicle.licensePlate);
    await expect(identifiers(2)).toHaveText(vehicle.vin);
    await expect(identifiers(3)).toHaveCount(0);
    const alignment = await rows.first().evaluate((row) => {
      const name = row.querySelector('.vehicle-name-text').getBoundingClientRect();
      const plate = row.querySelector('.vehicle-plate').getBoundingClientRect();
      const logo = row.querySelector('.vehicle-name img').getBoundingClientRect();
      return {
        difference: Math.abs(name.left - plate.left),
        logoSeparate: logo.right < name.left,
      };
    });
    assert.ok(alignment.difference < 1 && alignment.logoSeparate);
    const rowMenu = rows.first().getByRole('button', { name: /Mais opções/ });
    await rowMenu.evaluate((button) => button.focus({ preventScroll: true }));
    await page.keyboard.press('ArrowDown');
    await expect(rowMenu).toHaveAttribute('aria-expanded', 'true');
    const rowPopover = page.locator('.action-popover:popover-open');
    await expect(rowPopover.getByRole('menuitem').first()).toBeFocused();
    assert.equal(
      await rowPopover.evaluate((node) => getComputedStyle(node, '::backdrop').backgroundColor),
      'rgba(0, 0, 0, 0)',
    );
    await page.mouse.click(8, 8);
    await expect(rowMenu).toHaveAttribute('aria-expanded', 'false');
    const search = page.locator('.tb-search-inline .gs-root');
    const field = search.getByRole('combobox', { name: 'Pesquisar' });
    const dropdown = search.locator('.gs-dropdown');
    const opening = await captureOpening(
      page,
      '.tb-search-inline .gs-dropdown',
      () => field.focus(),
      [0, 45, 115, 220],
    );
    assert.deepEqual(opening.durations, [220]);
    assert.ok(Math.abs(opening.frames[0].y + 6) < 0.1 && opening.frames[0].opacity < 0.02);
    assert.ok(Math.abs(opening.frames[0].gap - 2) < 0.1);
    assert.ok(opening.frames[1].y > -4 && opening.frames[1].opacity > 0.25);
    assert.ok(opening.frames[2].y > -1 && opening.frames[2].opacity > 0.7);
    assert.ok(Math.abs(opening.frames[3].y) < 0.01 && opening.frames[3].opacity === 1);
    assert.ok(Math.abs(opening.frames[3].gap - 8) < 0.1);
    assert.ok(opening.frames.every((frame) => frame.height === opening.frames[0].height));
    await expect(dropdown).toHaveCSS('opacity', '1');
    await field.press('Escape');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
    await expect(field).toBeFocused();
    await expect(dropdown).toHaveCount(0);
    const bell = page.getByRole('button', { name: 'Alertas', exact: true });
    const restingSurface = await bell.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    await bell.hover();
    await expect(bell).not.toHaveCSS('background-color', restingSurface);
    assert.deepEqual(await captureOpening(page, '.alerts-panel', () => bell.click()), [220]);
    const alerts = page.locator('.alerts-panel');
    const alertSurfaces = await alerts.evaluate((node) => ({
      header: getComputedStyle(node.querySelector('header')).backgroundColor,
      body: getComputedStyle(node.querySelector('.alerts-body')).backgroundColor,
    }));
    assert.equal(alertSurfaces.header, 'rgba(0, 0, 0, 0)');
    assert.notEqual(alertSurfaces.body, alertSurfaces.header);
    await page.keyboard.press('Escape');
    await expect(page.locator('.alerts-panel')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test(
  'real CRM desktop quick task launcher, panel transition and reduced motion',
  { timeout: 90000 },
  async () => {
    const context = await openSession(1366);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas', { timeout: 60000 });
      // Wait for hydration. The server-rendered button is visible before it can open the panel.
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      const create = page.locator('.topbar .create-trigger');
      const paint = create.locator('.paint');
      const resting = await paint.evaluate((el) => getComputedStyle(el).backgroundColor);
      await create.hover();
      await expect(paint).not.toHaveCSS('background-color', resting);
      await create.click();
      const quickTask = page.locator('.topbar [data-quick-task]');
      await expect(quickTask).toHaveAccessibleName('Nova tarefa rápida');
      const quickPanel = page.getByRole('dialog', { name: 'Tarefas rápidas' });
      assert.deepEqual(
        await captureOpening(page, '.qt-panel:not(.is-mobile)', () => quickTask.click()),
        [195],
      );
      await expect(quickPanel).toHaveCSS('opacity', '1');
      await quickPanel.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(quickPanel).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await create.click();
      assert.deepEqual(
        await captureOpening(page, '.qt-panel:not(.is-mobile)', () => quickTask.click()),
        [],
      );
      await expect(quickPanel).toHaveCSS('opacity', '1');
    } finally {
      await context.close();
    }
  },
);

test(
  'location transition immediately identifies the origin without shifting the navigation',
  { timeout: 150000 },
  async () => {
    const context = await openSession(1440);
    try {
      const page = await context.newPage();
      const vehicle = origin + '/viaturas/' + vehicleId;
      await page.goto(vehicle + '/editar', { timeout: 90000 });
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      const bar = page.locator('.topbar');
      const back = bar.locator('.context-back');
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.trailMotion = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          if (this.matches('[data-location-label]')) {
            window.trailMotion.push({ label: this.textContent.trim(), from: frames[0].transform });
          }
          return animate.call(this, frames, options);
        };
      });
      const positions = () =>
        bar
          .locator('.bn-item:visible,.tb-search-toggle:visible,.tb-search-inline:visible')
          .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().x));
      const anchors = await positions();
      assert.ok(anchors.length >= 5);
      const readMotion = () => page.evaluate(() => window.trailMotion.splice(0));
      await expect(back).toHaveAccessibleName('Voltar à ficha da viatura');
      // Hold page data to distinguish immediate feedback from an animation on load.
      let release;
      const held = new Promise((resolve) => {
        release = resolve;
      });
      const request = '**/viaturas/' + vehicleId + '/__data.json*';
      await page.route(
        request,
        async (route) => {
          await held;
          await route.continue();
        },
        { times: 1 },
      );
      try {
        await Promise.all([page.waitForRequest(request), back.click({ noWaitAfter: true })]);
        await expect(bar.locator('.bn-item[aria-current=page]')).toHaveAccessibleName('Viaturas');
        await expect(back).toHaveAccessibleName('Voltar a Viaturas');
        assert.equal(page.url(), vehicle + '/editar');
        assert.deepEqual(await positions(), anchors);
        assert.deepEqual(await readMotion(), [{ label: 'Viaturas', from: 'translateX(-10px)' }]);
      } finally {
        release();
      }
      await expect(page).toHaveURL(vehicle);
      await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible();
      assert.deepEqual(await readMotion(), [], 'loading the page must not replay the movement');
      assert.deepEqual(await positions(), anchors);
      await page.getByRole('link', { name: 'Editar', exact: true }).first().click();
      await expect(page).toHaveURL(vehicle + '/editar');
      await expect(back).toHaveAccessibleName('Voltar à ficha da viatura');
      const movement = await readMotion();
      assert.equal(movement.length, 1);
      assert.match(movement[0].label, /^(?:Ficha da viatura|Viatura)$/);
      assert.equal(movement[0].from, 'translateX(10px)');
      assert.deepEqual(await positions(), anchors);
      await page.setViewportSize({ width: 390, height: 785 });
      await back.click();
      await expect(page).toHaveURL(vehicle);
      await expect(back).toHaveText('Viaturas');
      assert.deepEqual(
        (await readMotion()).map((item) => item.label),
        ['Viaturas'],
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await back.click();
      await expect(page).toHaveURL(/viaturas$/);
      assert.deepEqual(await readMotion(), []);
    } finally {
      await context.close();
    }
  },
);

test(
  'topbar search keeps its size while waiting and ignores obsolete results',
  { timeout: 120000 },
  async () => {
    const context = await openSession(1600);
    try {
      const page = await context.newPage();
      let release;
      const held = new Promise((resolve) => {
        release = resolve;
      });
      let waiting = false,
        fail = true,
        bmwRequests = 0;
      await page.route('**/missing-photo.webp', (route) => route.fulfill({ status: 404 }));
      await page.route('**/api/search?**', async (route) => {
        const q = new URL(route.request().url()).searchParams.get('q');
        if (new URL(route.request().url()).searchParams.has('thumbnails')) {
          return route.fulfill({
            json: {
              thumbnails: [
                {
                  id: vehicleId,
                  thumbnailUrl: '/missing-photo.webp',
                  thumbnailOriginalUrl: '/fixture-vehicle.svg',
                },
              ],
            },
          });
        }
        if (q === 'BMW') bmwRequests++;
        if (q === 'slow') {
          waiting = true;
          await held;
        }
        if (q === 'retry' && fail) {
          fail = false;
          return route.fulfill({ status: 503 });
        }
        const vehicles =
          q === 'empty'
            ? []
            : [
                {
                  id: vehicleId,
                  primary: q + ' Touring',
                  secondary: '2022 · Matrícula 52-PA-15 · AVAILABLE',
                  href: '/viaturas/' + vehicleId,
                  brand: 'BMW',
                  hasPhoto: true,
                },
              ];
        if (q === 'VIN') {
          vehicles.push({
            id: 'vin',
            primary: 'BMW Touring com uma designação de teste muito comprida',
            secondary: '2021 · VIN WBA12345678901234 · RESERVED',
            brand: 'BMW',
            hasPhoto: false,
            href: '/viaturas/vin',
          });
        }
        return route.fulfill({
          json: { vehicles, customers: [], tasks: [], invoices: [], total: vehicles.length },
        });
      });
      await page.goto(origin + '/viaturas', { timeout: 85000 });
      const bar = page.locator('.topbar');
      await expect(bar.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 40000,
      });
      const field = bar.locator('.tb-search-inline input');
      const menu = bar.locator('.tb-search-inline .gs-dropdown');
      await page.keyboard.press('Control+k');
      await expect(field).toBeFocused();
      await expect(menu.getByRole('group', { name: 'Acesso rápido' })).toBeVisible();
      await expect(menu).toHaveCSS('opacity', '1');
      const start = await menu.boundingBox();
      await field.fill('slow');
      await expect.poll(() => waiting).toBe(true);
      await expect(menu.locator('.gs-scroll')).toHaveAttribute('inert', '');
      assert.equal((await menu.boundingBox()).height, start.height);
      await field.press('ArrowDown');
      assert.equal(await field.getAttribute('aria-activedescendant'), null);
      await menu.evaluate((node) => {
        window.searchResize = new Promise((resolve) => {
          const samples = [];
          const watch = new ResizeObserver(() => samples.push(node.offsetHeight));
          watch.observe(node);
          node.addEventListener('transitionend', (event) => {
            if (event.target === node && event.propertyName === 'height') {
              watch.disconnect();
              resolve(samples);
            }
          });
        });
      });
      await field.fill('BMW');
      await expect(menu.getByRole('option', { name: /BMW Touring/ })).toContainText('Disponível');
      await expect(menu.locator('.gs-plate')).toContainText('52-PA-15');
      const photo = menu.locator('.gs-photo');
      await expect(photo).toHaveCSS('opacity', '1');
      await expect(photo).toHaveAttribute('src', '/fixture-vehicle.svg');
      const frame = menu.locator('.gs-item-icon:has(.gs-photo)');
      const square = await frame.boundingBox();
      // Fractional viewport coordinates can differ by a few millionths of a pixel.
      assert.ok(Math.abs(square.height - square.width) < 0.001, JSON.stringify(square));
      release();
      const samples = await page.evaluate(() =>
        Promise.race([window.searchResize, new Promise((r) => setTimeout(() => r([]), 1500))]),
      );
      const end = await menu.boundingBox();
      assert.ok(
        samples.some((height) => height > end.height && height < start.height),
        JSON.stringify(samples),
      );
      assert.equal(start.y, end.y);
      await expect(menu.getByRole('option', { name: /slow Touring/ })).toHaveCount(0);
      const row = menu.getByRole('option', { name: /BMW Touring/ });
      const plate = await menu.locator('.gs-plate').boundingBox();
      const geometry = () =>
        row.evaluate((el) => {
          const img = el.querySelector('img.gs-photo');
          return [
            el.offsetHeight,
            img.offsetWidth,
            img.offsetHeight,
            getComputedStyle(img).transform,
          ];
        });
      const initial = await geometry();
      assert.equal(initial[0], 60);
      assert.equal(initial[3], 'none');
      await row.hover();
      await expect.poll(async () => (await frame.boundingBox()).width).toBe(initial[1]);
      assert.ok(initial[1] > square.width * 1.4);
      assert.deepEqual(await geometry(), initial);
      assert.deepEqual(await menu.locator('.gs-plate').boundingBox(), plate);
      await field.hover();
      await expect.poll(async () => (await frame.boundingBox()).width).toBe(square.width);
      await field.press('ArrowDown');
      await expect(menu.getByRole('option', { selected: true })).toContainText('BMW');
      await expect.poll(async () => (await frame.boundingBox()).width).toBe(initial[1]);
      await field.press('Escape');
      await expect(menu).toHaveCount(0);
      await field.click();
      await expect(menu.getByRole('option', { name: /BMW Touring/ })).toBeVisible();
      await expect(bar.locator('.gs-lens.waiting')).toHaveCount(0);
      await expect(menu).toHaveCSS('opacity', '1');
      assert.equal(bmwRequests, 1);
      await field.fill('VIN');
      await expect(menu.locator('.gs-vin')).toContainText('WBA12345678901234');
      const rows = menu.getByRole('option');
      assert.equal(
        (await rows.first().boundingBox()).height,
        (await rows.last().boundingBox()).height,
      );
      await rows.last().hover();
      await expect(rows.last()).toHaveAttribute('aria-selected', 'true');
      await expect(rows.last().locator('.gs-item-icon')).toHaveCSS('width', square.width + 'px');
      await field.hover();
      await expect(rows.last()).toHaveAttribute('aria-selected', 'false');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await field.fill('empty');
      await expect(menu.getByText('Sem resultados', { exact: true })).toBeVisible();
      await field.fill('retry');
      await menu.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(menu.getByRole('option')).toContainText('retry Touring');
      await expect(field).toBeFocused();
      await bar.getByRole('button', { name: 'Limpar pesquisa' }).click();
      await expect(menu.getByRole('group', { name: 'Acesso rápido' })).toBeVisible();
      await field.press('Escape');
      await expect(menu).toHaveCount(0);
    } finally {
      await context.close();
    }
  },
);

test('real CRM desktop photo rail and thumbnails stay in sync', { timeout: 90000 }, async () => {
  const context = await openSession(1366);
  try {
    const page = await context.newPage();
    await page.goto(origin + '/viaturas/' + fullStripId);
    await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
      timeout: 30000,
    });
    const surface = page.locator('.photo-preview .photo-open');
    const strip = page.locator('.thumbnail-frame .detail-thumbnails');
    const gallery = page.locator('.photo-preview');
    const thumbnail = (index) =>
      strip.getByRole('button', { name: `Selecionar fotografia ${index}`, exact: true });
    await expect(surface).toHaveAccessibleName('Ampliar fotografia 1 de 16');
    await expect(page.locator('.vehicle-record-times time')).toHaveCount(1);
    await expect(page.locator('.vehicle-heading .asking-price')).toHaveText(
      /PVP\s*23\s*500,00\s*€/,
    );
    await expect(page.locator('.vehicle-heading .stock-days')).toHaveText(/\d+ dias? em stock/);
    await expect(page.locator('.publication-tools .highlight-action')).toBeVisible();
    await expect(page.locator('.vehicle-specs')).toContainText('190 cv');
    const specifications = page.getByRole('button', { name: 'Características técnicas' });
    await expect(specifications).toHaveAttribute('aria-expanded', 'false');
    await specifications.press('Enter');
    await expect(page.getByText('1995 cm³', { exact: true })).toBeVisible();
    await specifications.press('Space');
    await expect(page.getByText('1995 cm³', { exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Ampliar galeria' })).toHaveCount(0);
    await expect(surface).toHaveCSS('cursor', 'pointer');
    await surface.press('Enter');
    await expect(page.locator('.crm-photo-viewer')).toBeVisible();
    await expect(page.locator('.crm-photo-viewer .viewer-close')).toHaveCSS('border-radius', '50%');
    await page.keyboard.press('Escape');
    await expect(surface).toBeFocused();
    const next = page.getByRole('button', { name: 'Avançar duas miniaturas' });
    await next.click();
    await expect.poll(() => strip.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
    await expect(thumbnail(1)).toHaveAttribute('aria-pressed', 'true');
    await thumbnail(4).click();
    await expect(surface).toHaveAccessibleName('Ampliar fotografia 4 de 16');
    await gallery.hover();
    await gallery.getByRole('button', { name: 'Fotografia seguinte' }).click();
    await expect(thumbnail(5)).toHaveAttribute('aria-pressed', 'true');
    await expect(surface.locator('.photo-track')).toHaveAttribute('data-moving', 'false');
    await gallery.evaluate((preview) => {
      preview.style.width = 'calc(100% - 0.375px)';
    });
    const assertRailAtRest = async () => {
      await expect(surface.locator('.photo-track')).toHaveAttribute('data-moving', 'false');
      const bounds = await surface.evaluate((preview) => {
        const view = preview.getBoundingClientRect();
        const slides = [...preview.querySelectorAll('.photo-slide')];
        const active = slides
          .find((slide) => slide.getAttribute('aria-hidden') === 'false')
          .getBoundingClientRect();
        return {
          left: Math.abs(view.left - active.left),
          right: Math.abs(view.right - active.right),
          neighborsHidden: slides.every(
            (slide) =>
              slide.getAttribute('aria-hidden') === 'false' ||
              getComputedStyle(slide).visibility === 'hidden',
          ),
        };
      });
      assert.ok(bounds.left < 0.05 && bounds.right < 0.05 && bounds.neighborsHidden);
    };
    await assertRailAtRest();
    const box = await surface.boundingBox();
    assert.ok(box);
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    await page.mouse.move(center.x - 85, center.y, { steps: 4 });
    await page.mouse.up();
    await expect(thumbnail(6)).toHaveAttribute('aria-pressed', 'true');
    const viewer = page.locator('.crm-photo-viewer');
    await expect(viewer).toBeHidden();
    await surface.press('Enter');
    await expect(viewer.locator('.viewer-footer p')).toHaveText('Fotografia 6 de 16');
    await expect(viewer.locator('.viewer-step')).toHaveCount(2);
    await expect(viewer.locator('.viewer-thumbnails')).toHaveCount(0);
    const stage = viewer.locator('.viewer-desktop-stage');
    const image = stage.locator('img');
    const stageRatio = await stage.evaluate((node) => {
      const dialog = node.closest('dialog');
      const css = getComputedStyle(dialog);
      return (
        node.clientWidth /
        (dialog.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight))
      );
    });
    assert.ok(Math.abs(stageRatio - 0.94) < 0.01);
    await expect
      .poll(() => image.evaluate((node) => node.complete && node.naturalWidth > 0))
      .toBe(true);
    await expect(stage.locator('canvas')).toHaveCount(0);
    await viewer.getByRole('button', { name: 'Fotografia seguinte' }).click();
    await expect
      .poll(
        () =>
          stage
            .locator('canvas')
            .evaluateAll((nodes) => nodes.some((node) => node.getAnimations().length > 0)),
        { intervals: [20] },
      )
      .toBe(true);
    await expect(stage.locator('canvas')).toHaveCount(0);
    await expect(viewer.locator('.viewer-footer p')).toHaveText('Fotografia 7 de 16');
    await expect(image).toHaveAttribute('src', /photo=6$/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await viewer.getByRole('button', { name: 'Fotografia seguinte' }).click();
    await expect(image).toHaveAttribute('src', /photo=7$/);
    await expect(stage.locator('canvas')).toHaveCount(0);
    await viewer.getByRole('button', { name: 'Fechar fotografia' }).click();
    await expect(viewer).toBeHidden();
    await thumbnail(16).click();
    await expect(surface).toHaveAccessibleName('Ampliar fotografia 16 de 16');
    await assertRailAtRest();
    await gallery.evaluate((preview) => preview.style.removeProperty('width'));

    await page.setViewportSize({ width: 2560, height: 1100 });
    const wide = await gallery.evaluate((preview) => {
      const card = preview.closest('[data-photo-resolution-group]').getBoundingClientRect();
      const frame = preview.getBoundingClientRect();
      return {
        width: frame.width,
        height: frame.height,
        left: frame.left - card.left,
        right: card.right - frame.right,
      };
    });
    assert.ok(
      wide.width >= 800 && wide.height <= 690 && Math.abs(wide.width / wide.height - 1.5) < 0.01,
      'bounded 3:2 preview on a large desktop ' + JSON.stringify(wide),
    );
    assert.ok(Math.abs(wide.left - wide.right) < 1, 'preview reaches both borders of the gallery');
  } finally {
    await context.close();
  }
});

test(
  'real CRM mobile fullscreen keeps its swipe and softens distant photo changes',
  { timeout: 90000 },
  async () => {
    const context = await openSession(390);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas/' + fullStripId);
      const surface = page.locator('.photo-preview .photo-open');
      await expect(surface).toHaveAccessibleName('Ampliar fotografia 1 de 16');
      await surface.tap();
      const viewer = page.locator('.crm-photo-viewer');
      const rail = viewer.locator('.photo-rail-track');
      const imageAt = (index) => rail.locator('.photo-slide img').nth(index - 1);
      await expect(viewer).toBeVisible();
      await expect
        .poll(() => imageAt(5).evaluate((node) => node.complete && node.naturalWidth > 0))
        .toBe(true);
      await viewer.getByRole('button', { name: 'Ver fotografia 5', exact: true }).tap();
      await expect
        .poll(
          () =>
            rail.evaluate((node) =>
              node
                .getAnimations()
                .some((animation) => animation.effect?.getTiming().duration === 180),
            ),
          { intervals: [20] },
        )
        .toBe(true);
      await expect(rail).toHaveAttribute('data-moving', 'false');
      await expect(viewer.locator('.viewer-photo-position')).toHaveText('5 / 16');

      assert.equal(await photoGesture(imageAt(5), -90, 0), true);
      await expect(viewer.locator('.viewer-photo-position')).toHaveText('6 / 16');
      await expect(rail).toHaveAttribute('data-moving', 'false');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await viewer.getByRole('button', { name: 'Ver fotografia 3', exact: true }).tap();
      await expect(viewer.locator('.viewer-photo-position')).toHaveText('3 / 16');
      await expect(rail).toHaveAttribute('data-moving', 'false');
      assert.equal(await rail.evaluate((node) => node.getAnimations().length), 0);
    } finally {
      await context.close();
    }
  },
);

test(
  'real CRM drawer closes on mobile and preserves the desktop collapse preference',
  { timeout: 90000 },
  async () => {
    const context = await openSession(1366);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      const sidebar = page.locator('.sidebar');
      await expect(sidebar.locator('.crm-version-badge')).toHaveCount(0);
      const menuOpen = page.getByRole('button', { name: 'Abrir menu' });
      const layout = page.locator('html');
      const destinations = page.locator('.topbar .bn-item');
      const position = () =>
        destinations.evaluateAll((links) =>
          links.map((a) => {
            const { x, y, width, height } = a.getBoundingClientRect();
            return [x, y, width, height];
          }),
        );
      const start = await position();
      assert.equal(start.length, 6);
      await menuOpen.click();
      const minimize = sidebar.getByRole('button', { name: 'Colapsar menu' });
      await expect(minimize).toBeVisible();
      const backdrop = await minimize.evaluate((node) => getComputedStyle(node).backgroundColor);
      await minimize.hover();
      await expect(minimize).not.toHaveCSS('background-color', backdrop);
      await minimize.click();
      await expect(layout).toHaveAttribute('data-sidebar', 'collapsed');
      await page.keyboard.press('Escape');
      await expect(menuOpen).toBeFocused();
      await expect(destinations.first().locator('.bn-label').first()).toBeHidden();
      await expect(destinations.first()).toHaveAccessibleName('Hoje');
      await expect(page.locator('.main-area')).toHaveCSS('margin-left', '0px');
      const compact = await position();
      assert.equal(compact[0][0], start[0][0]);
      assert.ok(
        compact.every(
          ([x, y, w, h], i) =>
            y === start[i][1] &&
            w >= 44 &&
            w < start[i][2] &&
            h >= 44 &&
            (!i || x >= compact[i - 1][0] + compact[i - 1][2]),
        ),
      );
      const collapsedPositions = compact;
      await page.reload();
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1', {
        timeout: 30000,
      });
      await expect(layout).toHaveAttribute('data-sidebar', 'collapsed');
      await page.setViewportSize({ width: 390, height: 740 });
      await page.waitForTimeout(330);
      await expect(page.locator('.main-area')).toHaveCSS('margin-left', '0px');
      const menu = page.getByRole('button', { name: 'Abrir menu' });
      await menu.click();
      await expect(sidebar).not.toHaveClass(/collapsed/);
      await sidebar.getByRole('button', { name: 'Fechar navegação' }).click();
      await expect(sidebar).toBeHidden();
      await expect(menu).toBeFocused();
      await page.setViewportSize({ width: 1366, height: 740 });
      await expect(layout).toHaveAttribute('data-sidebar', 'collapsed');
      await expect(destinations.first().locator('.bn-label').first()).toBeHidden();
      await expect.poll(position).toEqual(collapsedPositions);
      await menuOpen.click();
      const expand = sidebar.getByRole('button', { name: 'Expandir menu' });
      await expect(expand).toHaveAttribute('aria-expanded', 'false');
      await expand.click();
      await expect(minimize).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('Escape');
      await expect(menuOpen).toBeFocused();
      await expect(destinations.first().locator('.bn-label').first()).toBeVisible();
      await expect.poll(position).toEqual(start);
    } finally {
      await context.close();
    }
  },
);

async function checkVehicleEditPanels(page) {
  const panels = page.locator('.split-details :is(.vehicle-field-panel, .characteristics-panel)');
  await expect(
    panels.getByText(/Campos obrigatórios|Dados internos do stock|Preencha apenas características/),
  ).toHaveCount(0);
  const markers = await panels
    .locator('[name="model"], textarea[name="description"]')
    .evaluateAll((fields) =>
      fields.map(
        (field) => getComputedStyle(field.closest('label').firstElementChild, '::after').content,
      ),
    );
  assert.ok(markers[0].includes('*'));
  assert.equal(markers[1], 'none');
  const frames = await panels.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom, border: getComputedStyle(node).borderTopWidth };
    }),
  );
  const edge = frames.at(-1);
  assert.ok(
    frames.every(
      ({ left, right, border }) =>
        left >= edge.left - 0.5 && right <= edge.right + 0.5 && border === '0px',
    ),
    JSON.stringify(frames),
  );
  if (page.viewportSize().width >= 1200) {
    assert.ok(
      frames[0].right < frames[1].left &&
        frames[0].top === frames[1].top &&
        frames[1].right === edge.right,
    );
  } else {
    assert.ok(frames.every(({ left, right }) => left === edge.left && right === edge.right));
  }

  const destinations = page.getByRole('region', { name: 'Destinos de publicação' });
  const deletion = page.getByRole('region', { name: 'Eliminar viatura', exact: true });
  const website = destinations.getByRole('button', { name: 'Website · detalhes de publicação' });
  await expect
    .poll(
      () =>
        page
          .locator('#vehicle-edit-actions')
          .evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')),
      { timeout: 20_000 },
    )
    .not.toBe('');
  await expect(destinations.locator('.channel[aria-expanded="false"]')).toHaveCount(6);
  await expect(deletion).toHaveCSS('background-image', /linear-gradient\(110deg/);
  await website.click();
  await expect(website).toHaveAttribute('aria-expanded', 'true');
  await expect(destinations.getByRole('region', { name: 'Dados do website' })).toBeVisible();
  await website.evaluate(async (button) => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished));
  });

  const [panel, editor, deletePanel] = await Promise.all([
    destinations.boundingBox(),
    destinations.getByRole('region', { name: 'Dados do website' }).boundingBox(),
    deletion.boundingBox(),
  ]);
  assert.ok(
    Math.abs(panel.x - deletePanel.x) < 2 && Math.abs(panel.width - deletePanel.width) < 2,
    `Publication should fill the edit layout (${panel.width} vs ${deletePanel.width}px)`,
  );
  assert.ok(
    editor.width >= panel.width * 0.7,
    'Website editor should have room to read its content',
  );
  const description = destinations.locator('.description-editor');
  const previewButton = destinations.locator('.publication-preview > summary');
  const publicLink = destinations.getByRole('link', { name: 'Ver ficha pública' });
  const [descriptionBox, previewBox, linkBox] = await Promise.all(
    [description, previewButton, publicLink].map((control) => control.boundingBox()),
  );
  const title = description.getByRole('heading', { name: 'Descrição pública', exact: true });
  await expect(title).toHaveCSS('font-size', '20px');
  assert.ok(descriptionBox.y - editor.y >= 26, 'The description title has space above it');
  assert.ok(
    previewBox.y >= descriptionBox.y + descriptionBox.height + 14,
    'The preview follows the editor and its divider',
  );
  assert.ok(linkBox.y >= previewBox.y - 1, 'The live listing link remains in the lower area');
  if (panel.width <= 480) assert.ok(previewBox.y + previewBox.height <= linkBox.y);
  else
    assert.ok(
      Math.abs(previewBox.y - linkBox.y) < 2 && previewBox.x + previewBox.width <= linkBox.x,
    );
  await expect(destinations.getByText('Use apenas dados públicos', { exact: false })).toHaveCount(
    0,
  );
  if (process.env.EDIT_LAYOUT_PREVIEW === '1') {
    const width = page.viewportSize().width;
    const directory = path.join(crm, '.svelte-kit');
    const style =
      '.topbar, .bottom-nav, .edit-save-top, .qt-bubble { visibility: hidden !important; }';
    await destinations.screenshot({
      path: path.join(directory, `destinos-edicao-${width}.png`),
      style,
    });
    if (width === 1366) {
      await deletion.screenshot({
        path: path.join(directory, 'eliminar-viatura-desktop.png'),
        style,
      });
    }
  }
  await page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel'));
    scrollTo({ top: 0, behavior: 'instant' });
  });
}

test('real CRM vehicle edit section and keyboard order', { timeout: 90000 }, async () => {
  for (const width of [1366, 390, 320]) {
    const context = await openSession(width);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas/' + vehicleId + '/editar', { timeout: 75000 });
      const panels = page.locator(
        '.split-details :is(.vehicle-field-panel, .photo-draft, .characteristics-panel)',
      );
      await expect(panels.getByRole('heading', { level: 2 })).toHaveText([
        'Valores e aquisição',
        'Identificação da viatura',
        'Fotografias',
        'Características e equipamento',
        'Documentação e notas',
      ]);
      const boxes = await Promise.all([
        ...(await panels.all()).map((panel) => panel.boundingBox()),
        page.getByRole('region', { name: 'Destinos de publicação' }).boundingBox(),
        page.getByRole('region', { name: 'Eliminar viatura', exact: true }).boundingBox(),
      ]);
      const gap = (above, below) => below.y - above.y - above.height;
      const paired = width >= 1200;
      if (paired) assert.ok(boxes[0].y === boxes[1].y && boxes[0].x + boxes[0].width < boxes[1].x);
      const vertical = boxes.slice(paired ? 1 : 0);
      assert.ok(
        vertical.every((box, index) => box && (!index || gap(vertical[index - 1], box) >= 0)),
        JSON.stringify(boxes),
      );
      const regularGap = gap(boxes[1], boxes[2]);
      assert.ok(
        regularGap >= 12 && Math.abs(gap(boxes[3], boxes[4]) - regularGap) < 1,
        JSON.stringify(boxes),
      );
      assert.ok(
        gap(boxes[4], boxes[5]) >= regularGap - 1 && gap(boxes[5], boxes[6]) >= regularGap,
        JSON.stringify(boxes),
      );
      const saveActions = await page.locator('#vehicle-edit-actions').boundingBox();
      const shortcuts = page.locator('.sections');
      const quickBox = await shortcuts.boundingBox();
      assert.ok(
        quickBox.y >= saveActions.y - 1 &&
          quickBox.y + quickBox.height <= saveActions.y + saveActions.height + 1 &&
          gap(saveActions, boxes[0]) >= 0,
        'One toolbar should hold all shortcuts without hiding the first panel',
      );
      await expect(shortcuts.getByRole('link')).toHaveText([
        'Preço',
        'Dados',
        'Fotos',
        'Notas',
        'Site',
      ]);
      await shortcuts.getByRole('link').last().focus();
      await page.keyboard.press('Tab');
      await expect(page.locator('input[name="salePrice"]')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('input[name="purchasePrice"]')).toBeFocused();
      await page.getByRole('combobox', { name: 'Marca', exact: true }).focus();
      await page.keyboard.press('Shift+Tab');
      await expect(page.getByRole('button', { name: 'Escolher data' })).toBeFocused();

      await page.waitForFunction(() =>
        document.querySelector('.topbar')?.style.getPropertyValue('--tb-visible-height'),
      );
      const purchase = page.locator('input[name="purchasePrice"]');
      const save = page.getByRole('button', { name: 'Guardar alterações', exact: true });
      const result = page.locator('.price-difference');
      const difference = result.locator('strong');
      await expect(result).toHaveAttribute('data-result', 'gain');
      await expect(result).toContainText('Antes de despesas e impostos');
      const documents = await page.locator('.edit-notes .document-options').boundingBox();
      const notes = await page.locator('.edit-notes .notes-field').boundingBox();
      assert.ok(notes.y > documents.y + documents.height);
      await purchase.fill('23500');
      await expect(result).toHaveAttribute('data-result', 'neutral');
      await expect(difference).toHaveText(/^0,00\s*€/);
      await purchase.fill('23500,01');
      await expect(result).toHaveAttribute('data-result', 'loss');
      await expect(difference).toHaveText(/^-0,01\s*€/);
      await purchase.fill('');
      await expect(difference).toHaveText('Por apurar');
      await expect(save).toBeEnabled();
      await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight));
      await save.click();
      await expect(purchase).toBeFocused();
      await expect(purchase).toHaveAttribute('aria-invalid', 'true');
      await page.waitForFunction(() => {
        const field = document.activeElement?.getBoundingClientRect();
        const dock = document.querySelector('.edit-save')?.getBoundingClientRect();
        return (
          field &&
          dock &&
          !document.querySelector('.following-issue') &&
          field.top >= Math.max(0, dock.bottom) + 10 &&
          field.bottom <= innerHeight - 12
        );
      });
    } finally {
      await context.close();
    }
  }
});

test(
  'real CRM sale docks documents above the summary during natural scrolling',
  { timeout: 150000 },
  async () => {
    reviewSaleLayout = true;
    try {
      for (const [width, height] of [
        [1366, 800],
        [1920, 1080],
        [390, 844],
        [360, 800],
      ]) {
        const context = await openSession(width, width === 390 ? 'reduce' : 'no-preference');
        try {
          const page = await context.newPage();
          await page.setViewportSize({ width, height });
          await page.route('**/fixture-sale-*.webp', (route) =>
            route.fulfill({
              path: path.resolve(
                crm,
                '../website/static/images/about',
                route.request().url().endsWith('thumb.webp')
                  ? 'showroom-demo-v1-480.webp'
                  : 'showroom-demo-v1-960.webp',
              ),
            }),
          );
          await page.goto(origin + '/viaturas/' + openingSaleId + '/vender', {
            waitUntil: 'commit',
            timeout: 90000,
          });
          await page.locator('input[name="saleDate"][type="text"]').waitFor({ timeout: 60000 });
          const receipt = page.locator('.receipts-panel');
          const documents = page.locator('.sale-documents');
          await expect(receipt.getByText('Sinal da reserva')).toBeVisible({ timeout: 60000 });
          await expect(page.locator('.trade-fields,.documents-dock,.section-list')).toHaveCount(0);
          await page.evaluate(() => document.fonts.ready);
          const heading = page.locator('.sale-heading');
          await expect(heading.locator('.vehicle-cover > img')).toHaveAttribute(
            'src',
            '/fixture-sale-thumb.webp',
          );
          await expect(heading.locator('.vehicle-name')).toHaveText('BMW Série 3 Touring');
          await expect(heading.locator('.vehicle-plate')).toBeInViewport({ ratio: 1 });
          const previewPhoto = heading.getByRole('button', { name: /Ampliar fotografia/ });
          await previewPhoto.click();
          await expect(
            page.getByRole('dialog', { name: /Fotografia de BMW/ }).locator('img'),
          ).toHaveAttribute('src', '/fixture-sale-cover.webp');
          await page.keyboard.press('Escape');
          await expect(previewPhoto).toBeFocused();
          await page.mouse.move(0, 0);
          const notes = page.locator('.vehicle-review');
          const confirmNotes = notes.getByRole('checkbox');
          await expect(confirmNotes).not.toBeChecked();
          await expect(
            notes.getByText('Confirmar a entrega da segunda chave antes de concluir a venda.'),
          ).toBeInViewport({ ratio: 1 });
          const measure = () =>
            page.evaluate(() => {
              const box = (selector) =>
                document.querySelector(selector).getBoundingClientRect().toJSON();
              const documents = document.querySelector('.document-surface');
              const surface = getComputedStyle(documents);
              return {
                scroll: scrollY,
                overflow: document.documentElement.scrollWidth > innerWidth,
                frame: {
                  radius: surface.borderTopRightRadius,
                  left: surface.borderLeft,
                  right: surface.borderRight,
                  top: surface.borderTop,
                },
                baseRadius: surface.borderBottomRightRadius,
                joined:
                  !!document.querySelector('.pocket-balance.visible:not(.settled)') &&
                  innerWidth < 1024,
                expandedTint: getComputedStyle(documents, '::before').opacity,
                documentBackground: surface.background,
                accountBackground: getComputedStyle(
                  document.querySelector('.sheet-accounts').closest('.panel-surface'),
                ).background,
                panelRadius: getComputedStyle(document.querySelector('.customer-panel'))
                  .borderRadius,
                docs: box('.document-surface'),
                summary: box('.sale-summary'),
                receipts: box('.receipts-panel'),
                attach: box('.documents .attach'),
                notes: box('.vehicle-review'),
                customer: box('.customer-panel'),
                balance: box('.settlement-total'),
                print: box('.print-options'),
              };
            });
          for (const attachments of [0, 2]) {
            const preview = async (name) => {
              if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
                await page.screenshot({
                  path: path.join(
                    process.env.SALE_RECEIPTS_PREVIEW_DIR,
                    `${name}-${width}-${attachments}.png`,
                  ),
                });
              }
            };
            await page.evaluate(
              (t) => {
                document.documentElement.dataset.theme = t;
                scrollTo({ top: 0, behavior: 'instant' });
              },
              attachments ? 'light' : 'dark',
            );
            if (attachments) {
              await page.getByLabel('Anexar documentos da venda').setInputFiles(
                ['Exemplo A.pdf', 'Exemplo B.pdf'].map((name) => ({
                  name,
                  mimeType: 'application/pdf',
                  buffer: Buffer.from('%PDF-1.4\\n%%EOF'),
                })),
              );
              await expect(
                documents.locator(width >= 1024 ? '.expanded .file' : '.dock-menu .file'),
              ).toHaveCount(2);
              if (width < 1024) {
                await documents.locator('.files-trigger').click();
                await expect(documents.locator('.files-trigger')).toHaveAttribute(
                  'aria-expanded',
                  'false',
                );
              }
            }
            await page.waitForFunction(
              (target) =>
                document.querySelector('.documents.draft').style.getPropertyValue('--fold') ===
                target,
              width >= 1024 ? '0' : '1',
            );
            await page.waitForTimeout(300);
            const top = await measure();
            assert.equal(top.frame.radius, top.panelRadius);
            assert.equal(top.baseRadius, top.joined ? '0px' : top.panelRadius);
            if (width < 1024) assert.equal(top.joined, true);
            assert.equal(top.frame.left, top.frame.top);
            assert.equal(top.frame.right, top.frame.top);
            assert.equal(top.expandedTint, width >= 1024 ? '1' : '0');
            assert.ok(!top.overflow);
            assert.ok(
              top.docs.bottom <= top.notes.y &&
                top.notes.bottom <= top.customer.y &&
                top.docs.bottom <= top.summary.y,
            );
            if (width >= 1024) {
              assert.ok(top.attach.height >= 36 && top.attach.height <= 48);
              assert.ok(top.attach.right <= top.print.x);
              await expect(
                documents.getByRole('button', { name: 'Anexar ficheiros', exact: true }),
              ).toBeInViewport({ ratio: 1 });
              const printLink = documents.getByRole('link', { name: /Imprimir requerimento/ });
              await expect(printLink).toBeVisible();
              await printLink.evaluate((link) => {
                const panel = link.closest('.expanded');
                panel.scrollTop += Math.max(
                  0,
                  link.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom + 2,
                );
              });
              await expect(printLink).toBeInViewport({ ratio: 1 });
              await documents.locator('.expanded').evaluate((panel) => (panel.scrollTop = 0));
            } else {
              await expect(documents.getByRole('button', { name: /^Anexos/ })).toBeInViewport({
                ratio: 1,
              });
              await expect(
                documents.getByRole('button', { name: 'Imprimir', exact: true }),
              ).toBeInViewport({ ratio: 1 });
              assert.ok(top.customer.y < height - 100, 'Buyer is reachable in the first screen');
            }
            await expect(page.locator('.documents .drop,.sale-summary .receipt-link')).toHaveCount(
              0,
            );
            await preview('inicio');
            if (width === 1366 && !attachments && process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              await page
                .locator('.document-surface')
                .screenshot({
                  path: path.join(
                    process.env.SALE_RECEIPTS_PREVIEW_DIR,
                    'documentos-expandidos.png',
                  ),
                });
            }
            if (!attachments) {
              if (width === 1366 || width === 390) {
                const submit = page.getByRole('button', { name: 'Registar venda', exact: true });
                await page.evaluate(() =>
                  scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
                );
                await page.waitForFunction(
                  () =>
                    document.querySelector('.documents.draft').style.getPropertyValue('--fold') ===
                    '1',
                );
                await submit.click();
                await expect(confirmNotes).toBeFocused();
                const frames = await page.evaluate(async () => {
                  const seen = new Set([scrollY]);
                  const stop = performance.now() + 1400;
                  while (scrollY > 0 && performance.now() < stop) {
                    await new Promise(requestAnimationFrame);
                    seen.add(scrollY);
                  }
                  return [...seen];
                });
                if (width === 1366) assert.ok(frames.length > 5, JSON.stringify(frames));
                await expect(notes.locator('.crm-field-error')).toHaveText('Confirme a leitura.');
                await expect(notes.locator('[data-section-error-count]')).toBeHidden();
                await expect(confirmNotes).toBeInViewport({ ratio: 1 });
                await expect(notes.getByText('Confirme a leitura.')).toBeInViewport({ ratio: 1 });
                await preview('notas');
              }
              await confirmNotes.press('Space');
              await notes.evaluate((el) =>
                Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
              );
              await expect(confirmNotes).toBeChecked();
              await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
              await page.waitForFunction(
                (target) =>
                  document.querySelector('.documents.draft').style.getPropertyValue('--fold') ===
                  target,
                width >= 1024 ? '0' : '1',
              );
              assert.ok(Math.abs((await measure()).docs.y - top.docs.y) < 1);
              Object.assign(top, await measure());
            }
            if (width === 1366 && !attachments) {
              const motion = await page.evaluate(async (y) => {
                const surface = document.querySelector('.document-surface');
                const icons = Array.from(surface.querySelectorAll('.tool-icon'));
                const snapshots = [];
                const widths = new Set();
                scrollTo({ top: y, behavior: 'instant' });
                const until = performance.now() + 760;
                do {
                  await new Promise(requestAnimationFrame);
                  widths.add(Math.round(surface.getBoundingClientRect().width));
                  const progress = Number(
                    surface.closest('.draft').style.getPropertyValue('--fold'),
                  );
                  if (progress > 0.05 && progress < 0.98)
                    snapshots.push(icons.map((icon) => Math.round(icon.getBoundingClientRect().x)));
                } while (performance.now() < until);
                return { widths: [...widths], snapshots };
              }, top.docs.y + 120);
              const { widths, snapshots } = motion;
              assert.ok(
                widths.length > 4 && widths.every((n, i) => i === 0 || n < widths[i - 1]),
                JSON.stringify(widths),
              );
              assert.ok(
                snapshots.length >= 4 && snapshots.every(([files, print]) => files < print),
                JSON.stringify(snapshots),
              );
              assert.ok(
                snapshots.at(-1)[0] > snapshots[0][0] + 120 &&
                  snapshots.at(-1)[1] > snapshots[0][1] + 50,
                JSON.stringify(snapshots),
              );
            }
            if (width >= 1024 && attachments) {
              await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), top.docs.y + 8);
              await page.waitForFunction(
                () =>
                  document.querySelector('.documents.draft').style.getPropertyValue('--fold') ===
                  '1',
              );
              const paused = await measure();
              const gap = paused.summary.y - paused.docs.bottom;
              assert.ok(
                gap >= 10 && gap <= 17 && Math.abs(paused.summary.x - paused.docs.x) < 1,
                JSON.stringify(paused),
              );
              assert.ok(
                paused.notes.top >= 0 &&
                  paused.notes.bottom <= paused.customer.top &&
                  paused.notes.right < paused.docs.left &&
                  paused.notes.bottom <= height,
                JSON.stringify(paused),
              );
              await preview('transicao');
            }
            await page.evaluate(
              (y) => scrollTo({ top: y, behavior: 'instant' }),
              top.receipts.bottom - height + 75,
            );
            await page.waitForTimeout(520);
            const arrival = await measure();
            assert.ok(arrival.receipts.y >= 0 && arrival.receipts.bottom <= height);
            if (width >= 1024) {
              assert.ok(arrival.balance.y >= 0 && arrival.balance.bottom <= height);
              assert.ok(arrival.receipts.x < arrival.summary.x);
            }
            await preview('recebimentos');
            await page.evaluate(() =>
              scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
            );
            await page.waitForFunction(
              () =>
                document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
            );
            const bottom = await measure();
            assert.deepEqual(bottom.frame, top.frame);
            await expect
              .poll(async () => {
                const m = await measure();
                return m.baseRadius === (m.joined ? '0px' : m.panelRadius);
              })
              .toBe(true);
            await expect(page.locator('.closing-car')).toContainText('BMW Série 3 Touring');
            assert.equal(bottom.expandedTint, '0');
            assert.equal(bottom.documentBackground, bottom.accountBackground);
            if (width === 1366 && !attachments && process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              await page
                .locator('.document-surface')
                .screenshot({
                  path: path.join(
                    process.env.SALE_RECEIPTS_PREVIEW_DIR,
                    'documentos-compactos.png',
                  ),
                });
            }
            await preview('resumo');
            assert.ok(!bottom.overflow);
            assert.ok(bottom.docs.y >= 0 && bottom.docs.bottom < height / 2 + 72);
            if (width >= 1024) {
              assert.ok(bottom.docs.height < top.docs.height);
              assert.ok(
                bottom.docs.height >= 44 && bottom.docs.height <= 90,
                JSON.stringify(bottom.docs),
              );
              await expect(documents.locator('.toolbar')).not.toHaveAttribute('inert');
            } else {
              assert.equal(bottom.docs.height, top.docs.height);
              assert.ok(bottom.docs.height >= 44 && bottom.docs.height <= 60);
            }
            const filesButton = documents.getByRole('button', { name: /^Anexos/ });
            await expect(filesButton).toBeInViewport({ ratio: 1 });
            await expect(filesButton).toHaveAccessibleName(attachments ? 'Anexos 2' : 'Anexos');
            await expect(documents.locator('.toolbar .tool-count')).toHaveCount(
              attachments ? 1 : 0,
            );
            for (const button of await documents.locator('.toolbar button').all()) {
              const hit = await button.boundingBox();
              assert.ok(hit.width >= 44 && hit.height >= 44, JSON.stringify(hit));
              const aligned = await button.evaluate((el) => {
                const { top, height } = el.getBoundingClientRect();
                return [...el.querySelectorAll('.tool-icon, .tool-title, .tool-count')].every(
                  (part) => {
                    const rect = part.getBoundingClientRect();
                    return Math.abs(rect.top + rect.height / 2 - top - height / 2) < 1;
                  },
                );
              });
              assert.ok(aligned, 'Compact document actions should stay on one centred line');
            }
            const sampleMenu = () =>
              documents.evaluate(async (el) => {
                const tray = el.querySelector('.dock-reveal');
                const sheet = document.querySelector('.sale-summary');
                const frames = [];
                do {
                  await new Promise(requestAnimationFrame);
                  const rect = tray.getBoundingClientRect();
                  frames.push({
                    h: rect.height,
                    gap: sheet.getBoundingClientRect().top - rect.bottom,
                  });
                } while (frames.length < 4 || (frames.length < 80 && tray.getAnimations().length));
                return frames;
              });
            await filesButton.click();
            if (width === 1366 && !attachments) {
              const frames = await sampleMenu();
              assert.ok(new Set(frames.map((f) => f.h)).size >= 3, JSON.stringify(frames));
            }
            const tray = documents.locator('.dock-menu');
            const checkTray = async () => {
              await tray.evaluate(async (el) => {
                const reveal = el.parentElement;
                await new Promise(requestAnimationFrame);
                await Promise.allSettled(
                  reveal.getAnimations({ subtree: true }).map((a) => a.finished),
                );
                await new Promise(requestAnimationFrame);
              });
              const bounds = await tray.boundingBox();
              const opened = await measure();
              const gap = opened.summary.y - bounds.y - bounds.height;
              assert.ok(
                gap >= 8 && (width < 1024 || gap < 16),
                JSON.stringify({ width, gap, bounds, summary: opened.summary }),
              );
              assert.ok(Math.abs(opened.receipts.y - bottom.receipts.y) < 2);
            };
            await expect(tray.getByRole('button', { name: 'Anexar ficheiros' })).toBeInViewport({
              ratio: 1,
            });
            await expect(tray.locator('.file')).toHaveCount(attachments);
            await checkTray();
            await preview('anexos');
            if (!attachments && width === 1366) {
              const [chooser] = await Promise.all([
                page.waitForEvent('filechooser'),
                tray.getByRole('button', { name: 'Anexar ficheiros' }).click(),
              ]);
              await chooser.setFiles({
                name: 'Comprovativo.pdf',
                mimeType: 'application/pdf',
                buffer: Buffer.from('%PDF-1.4\n%%EOF'),
              });
              const remove = tray.getByRole('button', { name: 'Remover Comprovativo.pdf' });
              await expect(remove).toBeVisible();
              await page.waitForTimeout(380);
              assert.ok(Math.abs((await measure()).receipts.y - bottom.receipts.y) < 2);
              await remove.click();
              await expect(tray.getByRole('button', { name: 'Anexar ficheiros' })).toBeFocused();
              assert.equal(
                await page.locator('[name=documents]').evaluate((el) => el.files.length),
                0,
              );
            }
            if (attachments) {
              await tray.getByRole('button', { name: 'Exemplo B.pdf', exact: true }).click();
              await expect(page.getByRole('dialog')).toBeVisible();
              await page.keyboard.press('Escape');
              await expect(tray).toBeVisible();
            }
            await page.keyboard.press('Escape');
            await expect(filesButton).toBeFocused();
            if (width === 1366 && !attachments) {
              const frames = await sampleMenu();
              assert.equal(frames.at(-1).h, 0);
              assert.ok(new Set(frames.map((f) => f.h)).size >= 3, JSON.stringify(frames));
            }
            await documents.getByRole('button', { name: 'Imprimir', exact: true }).click();
            await expect(tray.getByRole('link', { name: /Imprimir requerimento/ })).toBeInViewport({
              ratio: 1,
            });
            await checkTray();
            await preview('imprimir');
            await tray.getByRole('button', { name: /garantia do stand/i }).click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await page.keyboard.press('Escape');
            await page.keyboard.press('Escape');
            await expect(tray).toHaveCount(0);
            await page.evaluate(
              (y) => scrollTo({ top: y, behavior: 'instant' }),
              top.summary.y + 40,
            );
            await page.waitForTimeout(500);
            const pinned = await measure();
            if (width >= 1024) {
              assert.ok(bottom.summary.y >= bottom.docs.bottom + 10, JSON.stringify(bottom));
              assert.ok(pinned.docs.bottom <= pinned.summary.y + 1, JSON.stringify(pinned));
              assert.ok(Math.abs(bottom.docs.x - bottom.summary.x) < 1, JSON.stringify(bottom));
            } else {
              const index = await documents.locator('.sale-index').boundingBox();
              assert.ok(
                Math.abs(index.x - bottom.receipts.x) < 1 &&
                  Math.abs(index.x + index.width - bottom.docs.x) < 1,
                JSON.stringify({ index, bounds: bottom.docs, receipts: bottom.receipts }),
              );
            }
            assert.ok(Math.abs(bottom.docs.right - bottom.summary.right) < 1);
          }
          if (width >= 1024) {
            const create = page
              .locator('.topbar')
              .getByRole('button', { name: 'Criar', exact: true });
            await expect(create).toBeInViewport({ ratio: 1 });
            const launch = await create.boundingBox();
            const rail = await page.locator('.topbar').boundingBox();
            assert.ok(
              launch.height >= 44 &&
                launch.y >= rail.y &&
                launch.y + launch.height <= rail.y + rail.height + 1,
              'Task control stays inside the header and never overlaps the form',
            );
            await create.click();
            const task = page.getByRole('button', { name: 'Nova tarefa rápida' });
            await expect(task).toBeInViewport({ ratio: 1 });
            await task.click();
            const panel = page.getByRole('dialog', { name: 'Tarefas rápidas' });
            await expect(panel).toBeInViewport({ ratio: 1 });
            await panel.getByRole('button', { name: /^Responsável:/ }).click();
            const assignee = panel.getByRole('combobox', { name: 'Atribuir a' });
            await assignee.click();
            await expect(page.getByRole('listbox', { name: 'Atribuir a' })).toBeInViewport({
              ratio: 1,
            });
            await assignee.press('Escape');
            await assignee.click();
            await page
              .getByRole('listbox', { name: 'Atribuir a' })
              .getByRole('option', { name: 'Geral (todos)' })
              .click();
            await expect(panel.getByRole('button', { name: 'Responsável: Geral' })).toBeVisible();
            await panel.getByRole('button', { name: 'Fechar', exact: true }).click();
            await expect(panel).toHaveCount(0);
          }
          const terms = page.locator('.terms-panel');
          const conditions = terms.getByRole('group', { name: 'Condições da venda', exact: true });
          const delivery = terms.getByRole('group', { name: 'Entrega', exact: true });
          await expect(page.locator('.delivery-panel,.delivery-balance')).toHaveCount(0);
          await expect(delivery.getByRole('radiogroup', { name: 'Estado da entrega' })).toHaveCount(
            1,
          );
          await expect(delivery.locator('[name=deliveryDate]')).toHaveCount(1);
          await expect(
            conditions.locator('[name=salePrice],[name=saleDate],[name=commissionGross]'),
          ).toHaveCount(3);
          const buyerBox = await conditions.locator('.buyer-type-field').boundingBox();
          const deliveryBox = await delivery.boundingBox();
          assert.ok(deliveryBox.y >= buyerBox.y + buyerBox.height);
          if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
            await terms.evaluate((el) =>
              scrollBy({ top: el.getBoundingClientRect().top - 135, behavior: 'instant' }),
            );
            await page.waitForTimeout(500);
            await page.screenshot({
              path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `detalhes-${width}.png`),
            });
          }
          if (width === 1920 || width === 390 || process.env.SALE_RECEIPTS_PREVIEW_DIR) {
            const trade = page.getByRole('checkbox', { name: /Cliente entrega carro/ });
            await trade.check();
            await page.locator('.trade-fields').waitFor();
            await page
              .locator('.trade-fields')
              .evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)));
            await page.waitForFunction(
              () => document.querySelector('.trade-prompt').offsetHeight === 0,
            );
            const headers = await page.evaluate(() =>
              ['customer', 'terms', 'trade', 'receipts'].map((name) => {
                const el = document.querySelector('.' + name + '-panel .panel-header');
                const box = el.getBoundingClientRect();
                const title = el.querySelector('.panel-heading-title').getBoundingClientRect();
                const icon = el.querySelector('.panel-icon').getBoundingClientRect();
                return {
                  height: box.height,
                  titleOffset: title.top - box.top,
                  iconOffset: icon.height ? icon.top - box.top : null,
                };
              }),
            );
            for (const [i, header] of headers.entries()) {
              // Short buyer toolbar keeps space for the creation button.
              const expected =
                i === 0 && width <= 520 ? { ...headers[1], iconOffset: null } : headers[1];
              assert.deepEqual(header, expected, JSON.stringify({ width, headers }));
            }
            assert.equal((await trade.boundingBox()).height, headers[0].height);
            if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              await page.waitForTimeout(540);
              await page.screenshot({
                path: path.join(
                  process.env.SALE_RECEIPTS_PREVIEW_DIR,
                  `retoma-aberta-${width}.png`,
                ),
              });
            }
            await page.evaluate(() =>
              scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
            );
            await page.waitForTimeout(600);
            const withTrade = await measure();
            if (width >= 1024)
              assert.ok(
                Math.abs(withTrade.docs.x - withTrade.summary.x) < 1 &&
                  withTrade.docs.bottom <= withTrade.summary.y,
              );
            const pending = page.locator('.trade-documents');
            await pending.evaluate((el) =>
              scrollBy({
                top: el.getBoundingClientRect().bottom - innerHeight + 120,
                behavior: 'instant',
              }),
            );
            await expect(pending).toBeInViewport({ ratio: 1 });
            assert.ok(!(await measure()).overflow);
            if (width < 768) {
              const info = pending.getByRole('button', { name: /Informação/ });
              await info.tap();
              await expect(pending.getByRole('tooltip')).toBeInViewport({ ratio: 1 });
              await info.tap();
              await expect(pending.getByRole('tooltip')).toBeHidden();
            }
            if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              const option = pending.getByRole('checkbox', { name: 'IMT' });
              await option.check();
              await pending.evaluate((el) =>
                Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
              );
              await page.screenshot({
                path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `retoma-${width}.png`),
              });
              await option.uncheck();
            }
            await trade.uncheck();
            await page.locator('.trade-fields').waitFor({ state: 'detached' });
          }
          await expect(delivery.getByRole('radio', { name: 'Pendente' })).toBeChecked();
          await delivery.getByRole('radio', { name: 'Pendente' }).press('ArrowRight');
          await expect(delivery.getByRole('radio', { name: 'Agendada' })).toBeChecked();
          assert.equal(
            await delivery.evaluate((el) => new FormData(el.closest('form')).get('deliveryStatus')),
            'SCHEDULED',
          );
          await delivery.getByRole('radio', { name: 'Agendada' }).press('ArrowLeft');
          const addPayment = page.getByRole('button', {
            name: 'Adicionar recebimento',
            exact: true,
          });
          const addFinance = page.getByRole('button', {
            name: 'Adicionar financiamento',
            exact: true,
          });
          await addPayment.evaluate((button) =>
            scrollBy({
              top: button.getBoundingClientRect().bottom - innerHeight + 112,
              behavior: 'instant',
            }),
          );
          await addPayment.click();
          await page.waitForTimeout(450);
          const box = await addFinance.boundingBox();
          assert.ok(
            box.y + box.height <= height - (width < 768 ? 66 : 10),
            JSON.stringify({ width, height, box }),
          );
          await expect(receipt.locator('[name$=".amount"]')).toBeInViewport({ ratio: 1 });
          if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
            await page.screenshot({
              path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `aberto-${width}.png`),
            });
          }
          const checkFinancing = async (stage) => {
            await addFinance.evaluate((button) =>
              scrollBy({
                top: button.getBoundingClientRect().bottom - innerHeight + 105,
                behavior: 'instant',
              }),
            );
            const before = await page.evaluate(() => scrollY);
            await addFinance.click();
            await page.waitForTimeout(450);
            const input = receipt.getByLabel('Total a cargo da financeira');
            await expect(input).toBeFocused();
            const layout = await receipt.evaluate((panel) => ({
              end: panel.getBoundingClientRect().bottom,
              control: panel.querySelector('.finance-action').getBoundingClientRect().top,
              scroll: scrollY,
            }));
            if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              await page.screenshot({
                path: path.join(
                  process.env.SALE_RECEIPTS_PREVIEW_DIR,
                  `financiamento-${stage}-${width}.png`,
                ),
              });
            }
            const limit = height - (width < 768 ? 72 : 10);
            assert.ok(
              layout.control >= 0 && layout.end <= limit,
              JSON.stringify({ width, stage, before, layout, limit }),
            );
            await expect(input).toBeInViewport({ ratio: 1 });
            if (stage === 'aberto') {
              await receipt.getByRole('button', { name: 'Retirar financiamento' }).click();
              await receipt.locator('.financing').waitFor({ state: 'detached' });
              await expect(addFinance).toBeFocused();
            }
          };
          await checkFinancing('aberto');
          await receipt.getByRole('button', { name: 'Cancelar', exact: true }).click();
          await page.locator('.receipt-editor').waitFor({ state: 'detached' });
          await checkFinancing('fechado');
          if (width === 1366) {
            await page.getByLabel('Total a cargo da financeira').fill('12000');
            await page.getByRole('button', { name: 'Adicionar recebimento' }).click();
            await page.getByRole('textbox', { name: /^Montante/ }).fill('312,34');
            await page.locator('select[name$=".method"]').selectOption('CARD');
            if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
              await page
                .locator('.receipt-editor')
                .screenshot({
                  path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, 'editor-crm.png'),
                });
            }
            await page.getByRole('button', { name: 'Adicionar à venda', exact: true }).click();
            await delivery.getByRole('radio', { name: 'Agendada' }).click();
            await delivery.locator('[name=deliveryDate]').fill('14/03/2027');
            await page.getByRole('button', { name: 'Registar venda', exact: true }).click();
            await expect
              .poll(() => openingSalePayload?.receivables?.payments[0]?.amount)
              .toBe('312.34');
            assert.equal(openingSalePayload.receivables.financeExpected, '12000');
            assert.equal(openingSalePayload.documents.length, 2);
            assert.equal(openingSalePayload.deliveryStatus, 'SCHEDULED');
            assert.match(openingSalePayload.deliveryDate, /^2027-03-14/);
            const editPage = await context.newPage();
            await editPage.goto(origin + '/viaturas/' + vehicleId + '/editar');
            const reference = editPage.locator('#vehicle-edit-actions');
            await expect(reference.getByText('Sem alterações', { exact: true })).toBeVisible();
            await expect
              .poll(() =>
                reference.evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')),
              )
              .not.toBe('');
            await reference.evaluate((el) =>
              scrollTo({
                top: scrollY + el.getBoundingClientRect().top + 260,
                behavior: 'instant',
              }),
            );
            await expect
              .poll(() =>
                reference.evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')),
              )
              .toBe('1');
            const surface = reference.locator('.edit-save');
            await expect(surface).toHaveCSS('backdrop-filter', 'blur(18px)');
            await expect(surface).toHaveCSS('--crm-dock-fill', '94%');
            if (process.env.SALE_DOCUMENTS_COMPARE_DIR) {
              await editPage.waitForTimeout(420);
              await surface.screenshot({
                path: path.join(process.env.SALE_DOCUMENTS_COMPARE_DIR, 'referencia-edicao.png'),
              });
            }
          }
        } finally {
          await context.close();
        }
      }
    } finally {
      reviewSaleLayout = false;
    }
  },
);

test(
  'real CRM desktop sticky edit actions follow document scroll',
  { timeout: 90000 },
  async () => {
    const context = await openSession(1366);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas/' + vehicleId + '/editar');
      const toolbar = page.locator('#vehicle-edit-actions');
      await expect(toolbar).toBeVisible();
      await checkVehicleEditPanels(page);
      await expect(toolbar).toHaveCSS('--vehicle-edit-dock', '0');
      const initial = await toolbar.boundingBox();
      const headerBottom = await page
        .locator('.topbar')
        .evaluate((el) => el.getBoundingClientRect().bottom);
      assert.ok(headerBottom >= 56 && headerBottom <= 68);
      await page.evaluate((top) => scrollTo(0, top + 90), initial.y - headerBottom);
      await expect
        .poll(() =>
          toolbar.evaluate((el) => Number(el.style.getPropertyValue('--vehicle-edit-dock'))),
        )
        .toBeCloseTo(0.5, 1);
      await expect
        .poll(async () => (await toolbar.boundingBox()).width)
        .toBeLessThan(initial.width - 3);
      const intermediate = (await toolbar.boundingBox()).width;
      for (const fraction of [0.45, 0.9]) {
        await page.evaluate(
          (fraction) =>
            scrollTo(0, fraction * (document.documentElement.scrollHeight - innerHeight)),
          fraction,
        );
        await expect
          .poll(async () => {
            const bounds = await toolbar.boundingBox();
            return bounds && Math.abs(bounds.y - headerBottom);
          })
          .toBeLessThan(2);
      }
      await expect
        .poll(async () => (await toolbar.boundingBox()).width)
        .toBeLessThan(intermediate - 3);
      assert.equal(
        await toolbar.evaluate((el) => getComputedStyle(el).transitionDuration.split(',')[0]),
        '0.36s',
      );
      await page.evaluate(() => scrollTo(0, 0));
      await expect
        .poll(async () => Math.abs((await toolbar.boundingBox()).width - initial.width))
        .toBeLessThan(2);
      const save = toolbar.locator('.edit-actions .primary');
      await expect(save).toHaveCount(1);
      await expect(save).toBeDisabled();
      await expect(save).toBeHidden();

      const website = page.getByRole('button', { name: 'Website · detalhes de publicação' });
      await website.evaluate((element) => {
        scrollTo({ top: scrollY + element.getBoundingClientRect().top - 220, behavior: 'instant' });
      });
      await expect
        .poll(() => toolbar.evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')))
        .toBe('1');
      await page.reload();
      await expect(website).toHaveAttribute('aria-expanded', 'false');
      await expect
        .poll(() => toolbar.evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')), {
          timeout: 20000,
        })
        .toBe('1');
      const docked = await toolbar.boundingBox();
      for (const expanded of ['true', 'false']) {
        await website.evaluate((element) => {
          window.saveBarWidths = new Promise((resolve) => {
            const bar = document.getElementById('vehicle-edit-actions');
            const samples = [bar.getBoundingClientRect().width];
            const start = performance.now();
            function sample(now) {
              samples.push(bar.getBoundingClientRect().width);
              if (now - start < 650) requestAnimationFrame(sample);
              else resolve(samples);
            }
            requestAnimationFrame(sample);
          });
          element.click();
        });
        await expect(website).toHaveAttribute('aria-expanded', expanded);
        const widths = await page.evaluate(() => window.saveBarWidths);
        assert.ok(
          widths.every((width) => Math.abs(width - docked.width) < 2),
          'Website disclosure should keep the save bar compact',
        );
      }
    } finally {
      await context.close();
    }
  },
);

async function checkMobileEditStatus(page) {
  let finishSave;
  let shouldFail = true;
  let committed = false;
  await page.route('**/editar/save', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (!shouldFail) {
      committed = true;
      return route.continue();
    }
    await new Promise((resolve) => (finishSave = resolve));
    return route.fulfill({ status: 400, json: { error: 'Erro de gravação simulado.' } });
  });
  await page.goto(origin + '/viaturas/' + vehicleId + '/editar');
  const toolbar = page.locator('#vehicle-edit-actions');
  const status = toolbar.getByRole('status');
  const mileage = page.locator('input[name="mileage"]');
  const save = toolbar.getByRole('button', { name: 'Guardar alterações', exact: true });
  const scrollDown = () => page.evaluate(() => scrollTo(0, 1100));
  await expect(toolbar).toHaveCSS('position', 'sticky');
  await checkVehicleEditPanels(page);
  await expect
    .poll(() => toolbar.evaluate((el) => el.style.getPropertyValue('--vehicle-edit-dock')), {
      timeout: 20000,
    })
    .not.toBe('');
  await expect(toolbar.locator('.edit-actions .primary')).toBeDisabled();
  await expect(save).toBeHidden();
  const idleHeight = (await toolbar.boundingBox()).height;
  assert.ok(idleHeight >= 44 && idleHeight <= 72);
  await scrollDown();
  await expect(toolbar).toBeInViewport();
  await expect(status).toHaveText('Sem alterações');
  await expect(toolbar).toHaveAttribute('data-tone', 'saved');
  const deleteButton = page.getByRole('button', { name: 'Eliminar viatura', exact: true });
  await expect
    .poll(async () => {
      await page.evaluate(() =>
        scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }),
      );
      return deleteButton.evaluate((button) => {
        const bottomNav = document.querySelector('.bottom-nav').getBoundingClientRect();
        const box = button.getBoundingClientRect();
        return {
          fits: box.top >= 0 && box.bottom < bottomNav.top,
          reachable: button.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          ),
        };
      });
    })
    .toEqual({ fits: true, reachable: true });
  await expect(mileage).toHaveValue('84\u00a0250');
  await mileage.press('ControlOrMeta+a');
  await mileage.pressSequentially('91000');
  await expect(mileage).toHaveValue('91\u00a0000');
  await expect(status).toHaveText('Alterações por guardar');
  await scrollDown();
  await expect(toolbar).toHaveAttribute('data-tone', 'dirty');
  await expect(save).toBeEnabled();
  await expect
    .poll(async () => Math.abs((await toolbar.boundingBox()).height - idleHeight))
    .toBeLessThan(3);
  await expect(page.getByRole('button', { name: 'Guardar alterações', exact: true })).toHaveCount(
    1,
  );
  await expect(toolbar).toBeInViewport();
  await save.tap();
  const warning = page.getByRole('button', { name: 'Confirmar e guardar alterações' });
  await warning.tap();
  await expect.poll(() => Boolean(finishSave)).toBe(true);
  try {
    await scrollDown();
    await expect(toolbar).toHaveAttribute('data-tone', 'saving');
  } finally {
    finishSave();
  }
  await expect(status).toHaveText('Rever alterações');
  await expect(toolbar).toHaveAttribute('data-tone', 'error');
  await expect(mileage).toHaveValue('91\u00a0000');
  shouldFail = false;
  await save.tap();
  await warning.tap();
  await expect.poll(() => committed).toBe(true);
  // The confirmed edit stays in place. The receipt links back to the vehicle.
  const receipt = page.locator('.vehicle-success');
  await expect(receipt).toBeVisible();
  await expect(receipt.getByRole('link', { name: /Abrir ficha da viatura/ })).toHaveAttribute(
    'href',
    '/viaturas/' + vehicleId,
  );
  await expect(page).toHaveURL(origin + '/viaturas/' + vehicleId + '/editar');
  await expect(save).toHaveCount(0);
  const details = toolbar.locator('.edit-progress-toggle');
  await expect(details).toHaveAccessibleName('Detalhes');
  const height = (await toolbar.boundingBox()).height;
  assert.ok(height >= 44 && height <= 116, 'Reachable mobile report bar height: ' + height);
  await expect(details).toBeInViewport();
  await details.tap();
  await expect(details).toHaveAccessibleName('Minimizar');
  await expect(toolbar.locator('.edit-progress-disclosure')).toHaveCSS('opacity', '1');
  await details.tap();
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  await expect(toolbar.locator('.edit-progress-disclosure')).toHaveCSS('opacity', '0');
  assert.equal((await toolbar.boundingBox()).height, height);
  await expect(mileage).toHaveValue('91\u00a0000');
  const bounds = await receipt.boundingBox();
  const nav = await page.locator('.bottom-nav').boundingBox();
  assert.ok(
    bounds.y + bounds.height < nav.y,
    'save confirmation stays above the bottom navigation',
  );
}

for (const [width, reduced] of [
  [390, false],
  [320, true],
]) {
  test(`real CRM list and detail routes at ${width}px`, { timeout: 180000 }, async () => {
    const context = await openSession(width, reduced ? 'reduce' : 'no-preference');
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas', { waitUntil: 'commit', timeout: 60000 });
      await expect(
        page.locator('.list-count .count-slot').getByText('25 viaturas encontradas'),
      ).toBeVisible({ timeout: 60000 });
      await searchFlow(page);
      const header = page.locator('.topbar');
      const hamburger = header.getByRole('button', { name: 'Abrir menu' });
      if (useWebKit) await page.waitForTimeout(240);
      for (let i = 0; i < 4; i++) await scrollGesture(page, 1);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(800);
      await expect(header).toBeHidden();
      const down = await page.evaluate(() => scrollY);
      await scrollGesture(page, -1);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(down - 50);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
      await expect(hamburger).toBeInViewport();
      await hamburger.tap();
      await expect(page.getByRole('button', { name: 'Fechar menu', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(hamburger).toBeInViewport();
      await hamburger.tap();
      const sidebar = page.locator('.sidebar');
      const overlay = page.locator('.drawer-overlay');
      const backdrop = page.getByRole('button', { name: 'Fechar menu', exact: true });
      await expect(backdrop).toBeVisible();
      if (await page.evaluate(() => CSS.supports('-webkit-tap-highlight-color', 'transparent'))) {
        await expect(backdrop).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)');
      }
      await expect(overlay).toHaveCSS('opacity', '1');
      await expect(backdrop).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(backdrop).toHaveCSS('box-shadow', 'none');
      if (reduced) await expect(overlay).toHaveCSS('transition-property', 'none');
      await backdrop.tap({ position: { x: width - 12, y: 120 } });
      await expect(backdrop).toHaveCount(0);
      await expect(overlay).toHaveCSS('opacity', '0');
      await expect(hamburger).toBeFocused();
      await hamburger.tap();
      await sidebar.getByRole('button', { name: 'Fechar navegação' }).tap();
      await expect(hamburger).toHaveAttribute('aria-expanded', 'false');
      await expect(sidebar).toBeHidden();
      await hamburger.tap();
      await expect(backdrop).toBeVisible();
      assert.deepEqual(await drawerSwipe(sidebar, 5, 145), { prevented: false, dragging: false });
      await expect(backdrop).toBeVisible();
      assert.deepEqual(await drawerSwipe(sidebar, 182, 55), { prevented: true, dragging: true });
      await expect(backdrop).toHaveCount(0);
      await searchFlow(page);

      const bell = header.getByRole('button', { name: 'Alertas', exact: true });
      const alerts = page.getByRole('dialog', { name: 'Alertas', exact: true });
      await page.evaluate(() => {
        window.alertFrames = [];
        const record = (now) => {
          const panel = document.querySelector('.alerts-panel');
          if (panel) window.alertFrames.push(Number(getComputedStyle(panel).opacity));
          if (window.alertFrames.length < 40) requestAnimationFrame(record);
        };
        requestAnimationFrame(record);
      });
      await bell.tap();
      await expect(alerts).toBeInViewport();
      await expect(alerts).toHaveCSS('opacity', '1');
      const opacities = await page.evaluate(() => window.alertFrames);
      assert.equal(
        opacities.some((value) => value > 0.03 && value < 0.97),
        !reduced,
      );
      await expect(alerts.getByRole('tab', { name: /^Stock/, selected: true })).toBeVisible();
      await expect(
        alerts.getByRole('heading', { name: /Mais de \d+ dias · disponíveis|Disponíveis a rever/ }),
      ).toBeVisible();
      await expect(alerts.getByRole('link', { name: 'Ver viaturas' })).toHaveAttribute(
        'href',
        '/viaturas?agedStock=true',
      );
      await alerts.getByRole('button', { name: 'Fechar alertas' }).tap();
      await expect(bell).toBeFocused();
      await expect(alerts).toHaveCount(0);
      await header.getByRole('button', { name: 'Pesquisar', exact: true }).tap();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Criar', exact: true }).tap();
      await page.getByRole('button', { name: 'Nova tarefa rápida' }).tap();
      await expect(page.getByRole('dialog', { name: 'Tarefas rápidas' })).toBeInViewport();
      await expect(header.locator('.tb-search-expanded')).toHaveAttribute('inert', '');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Lista compacta' }).tap();
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-switching-stock'),
      );
      const detailLink = page.locator(`article .row-link[href="/viaturas/${vehicleId}"]`).first();
      await detailLink.evaluate((link) =>
        link.scrollIntoView({ block: 'center', behavior: 'instant' }),
      );
      const previousScroll = await page.evaluate(() => scrollY);
      assert.ok(previousScroll > 0, 'exercise restoration of a scrolled history entry');
      await detailLink.tap();
      await expect(
        page.getByRole('heading', { name: vehicle.brand + ' ' + vehicle.model }),
      ).toBeVisible();
      for (const [label, href] of [
        ['Vender viatura', '/viaturas/' + vehicleId + '/vender'],
        // This fixture has no photograph. Publication can be visited, a highlight cannot be set.
        ['Editar', '/viaturas/' + vehicleId + '/editar'],
      ]) {
        const link = page
          .locator('.vehicle-detail')
          .getByRole('link', { name: label, exact: true });
        await expect
          .poll(() => link.evaluate((anchor) => anchor.href))
          .toBe(new URL(href, origin).href);
        const box = await link.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 44);
      }
      await expect(page.locator('.publication-tools a.highlight-action')).toHaveCount(0);
      const publicLink = page
        .locator('.published-channels')
        .getByRole('link', { name: /Ver no site · ficha pública/ });
      await expect(publicLink).toHaveAttribute(
        'href',
        'https://website.fixture/viaturas/' + vehicle.publicSlug,
      );
      await expect(page.getByRole('heading', { name: 'Fotografias', exact: true })).toBeVisible();
      await searchFlow(page);
      await checkHistoryReturn(page, previousScroll);
    } finally {
      await context.close();
    }
  });
}

test(
  'dashboard designs preserve live data, controls and preference across six workspaces',
  { timeout: 300000 },
  async () => {
    dashboardExample = 'designs';
    try {
      for (const width of [1440, 390, 320]) {
        const session = await openSession(width, width === 320 ? 'reduce' : 'no-preference');
        try {
          if (width === 320)
            await session.addInitScript(() => {
              const get = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function (type, ...options) {
                return type === 'webgl2' ? null : get.apply(this, [type, ...options]);
              };
            });
          const page = await session.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          await page.goto(origin + '/dashboard', { timeout: 90000 });
          await expect(
            page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
          ).toContainText('1', { timeout: 45000 });
          const dash = page.locator('.dashboard');
          const trigger = dash.getByRole('button', { name: /Escolher vista/ });
          const menu = dash.getByRole('menu', { name: 'Vistas de Hoje' });
          const choose = async (id) => {
            await trigger.click();
            await expect(menu.getByRole('menuitemradio')).toHaveCount(6);
            const name = {
              original: 'O meu dia',
              panorama: 'Destaques',
              galeria: 'Comparar',
              agenda: 'Semana',
              pulso: 'Resultados',
              cockpit: 'Operação',
            }[id];
            await menu.getByRole('menuitemradio', { name, exact: true }).click();
            await expect(dash).toHaveAttribute('data-view', id);
            await expect(dash).not.toHaveAttribute('data-switching', '');
            await expect(menu).toBeHidden();
            await expect(trigger).toHaveAccessibleName('Escolher vista · ' + name);
            await expect(dash.getByRole('heading', { level: 1 })).toBeVisible();
            await expect(dash.locator('.work')).toHaveCount(1);
            await expect(dash.locator('.journal')).toHaveCount(1);
            await expect(dash.locator('.hero-block')).toHaveCount(id === 'panorama' ? 1 : 0);
            await expect(dash.locator('.duet')).toHaveCount(id === 'galeria' ? 1 : 0);
            await expect(dash.locator('.brief')).toHaveCount(id === 'original' ? 1 : 0);
            await expect
              .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
              .toBe(true);
          };
          await expect(dash).toHaveAttribute('data-view', 'original');
          await trigger.press('ArrowDown');
          await expect(
            menu.getByRole('menuitemradio', { name: 'O meu dia' }),
            'First item focused, width ' + width,
          ).toBeFocused();
          await page.keyboard.press('End');
          await expect(menu.getByRole('menuitemradio', { name: 'Resultados' })).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(trigger).toBeFocused();
          await choose('panorama');
          const timeline = dash.getByRole('slider', { name: 'Mês dos indicadores' });
          await timeline.press('ArrowLeft');
          await expect(timeline).toHaveAttribute('aria-valuetext', 'Nov 2026');
          await expect(dash.locator('.month-track')).toContainText(/216\s?000/);
          await timeline.press('End');
          await dash.locator('.month-track .measured button').first().click();
          const performanceChart = dash.locator('.columns[role=slider]');
          await expect(performanceChart).toHaveAttribute('aria-valuemax', '13');
          const periods = dash.getByRole('group', { name: 'Período de desempenho' });
          await periods.getByText('12 meses', { exact: true }).click();
          await expect(performanceChart).toHaveAttribute('aria-valuemax', '12');
          await performanceChart.press('End');
          const focus = dash.getByRole('region', { name: 'Detalhe da seleção' });
          await expect(focus).toContainText('8 vendas');
          const vehicles = focus.getByRole('button', { name: 'Viaturas vendidas' });
          const movements = page.waitForResponse((r) => r.url().includes('/dashboard/movimentos?'));
          await vehicles.click();
          const payload = await (await movements).json();
          assert.equal(payload.total, 8);
          assert.doesNotMatch(JSON.stringify(payload), /customer|licensePlate|not-for-overview/);
          const sales = focus.locator('.cars button');
          await expect(sales).toHaveCount(6);
          await sales.first().press('ArrowRight');
          await expect(focus.locator('.reading a')).toHaveAttribute('href', '/vendas/sale-1');
          await focus.getByRole('button', { name: 'Vendas seguintes' }).click();
          await expect(sales).toHaveCount(2);
          await focus.getByRole('button', { name: 'Recentes' }).click();
          await expect(focus.locator('.reading a')).toHaveAttribute('href', '/vendas/sale-7');
          await focus.getByRole('button', { name: 'Ver por dia' }).click();
          await expect(dash.locator('.columns[role=slider]')).toHaveAttribute(
            'aria-valuemax',
            '13',
          );
          await dash.locator('#resumo .history .return').click();
          await expect(dash.locator('.columns[role=slider]')).toHaveAttribute(
            'aria-valuemax',
            '12',
          );
          await expect(focus).toContainText('8 vendas');
          await focus.getByRole('button', { name: 'Fechar detalhe da seleção' }).click();
          const line = dash.locator('.lineup .rail button');
          await line.first().press('ArrowRight');
          await expect(line.nth(1)).toHaveAttribute('aria-pressed', 'true');
          await expect(dash.locator('.hero-copy')).toContainText('Countryman');
          await expect(periods.getByText('12 meses', { exact: true })).toHaveAttribute(
            'aria-pressed',
            'true',
          );
          await choose('galeria');
          const comparison = dash.getByRole('region', { name: 'Comparar destaques do site' });
          const models = comparison
            .locator('.identities')
            .getByRole('link', { name: /^Ver ficha de/ });
          const choosePair = comparison.getByRole('button', { name: 'Duas a duas' });
          const showAll = comparison.getByRole('button', { name: 'Ver todas' });
          if (width >= 1400) {
            await expect(models).toHaveCount(6);
            await choosePair.click();
          }
          await expect(models).toHaveCount(2);
          await expect(models.first()).toHaveAccessibleName(/Countryman/);
          await expect(models.last()).toHaveAccessibleName(/BMW/);
          const nextModel = comparison.getByRole('button', { name: 'Comparar com a seguinte' });
          await nextModel.press('ArrowLeft');
          await expect(nextModel).toBeFocused();
          await expect(models.last()).toHaveAccessibleName(/Clio/);
          await expect(comparison.locator('.summary')).toContainText(/8\s?900/);
          const swap = comparison.getByRole('button', { name: 'Trocar posição das viaturas' });
          await swap.click();
          await expect(models.first()).toHaveAccessibleName(/Clio/);
          await expect(models.last()).toHaveAccessibleName(/Countryman/);
          await expect(models.first()).toBeInViewport({ ratio: 0.88 });
          if (width >= 1400) {
            await showAll.click();
            await expect(models).toHaveCount(6);
            await choosePair.click();
            await expect(models.first()).toHaveAccessibleName(/Clio/);
          }
          await dash
            .locator('.work .filters')
            .getByRole('button', { name: /Viaturas/ })
            .click();
          await expect(dash.locator('.work .task-slot')).toHaveCount(2);
          await expect(dash.locator('.work .task-slot .task-brand')).toHaveCount(2);
          await dash.getByRole('button', { name: 'Viaturas seguintes' }).click();
          await expect(dash.locator('.aging .index')).toContainText('2 / 2');
          await choose('agenda');
          await expect(dash.locator('.week')).toBeVisible();
          await expect(dash.locator('.week .days button')).toHaveCount(7);
          await expect(dash.locator('.work .task-slot')).toHaveCount(4);
          await dash.locator('.week .days button').first().press('ArrowRight');
          await expect(dash.locator('.week .sheet a')).toHaveAttribute(
            'href',
            '/tarefas/upcoming/editar',
          );
          await expect(dash.locator('.week .sheet')).not.toContainText('Visita concluída');
          const records = dash.locator('.ledger .record .row');
          await expect(records).toHaveCount(12);
          await dash.getByRole('button', { name: /Ordenar por Resultado/ }).click();
          await expect(records.first()).toContainText('Jul 2026');
          await records.first().click();
          await expect(records.first()).toHaveAttribute('aria-expanded', 'true');
          await expect(
            dash.locator('.ledger .record').first().locator('a').first(),
          ).toHaveAttribute('href', /dateFrom=2026-07-01/);
          await choose('pulso');
          const periodTile = dash.locator('.period-map .tiles button');
          await expect(periodTile.nth(6)).toHaveAttribute('aria-pressed', 'true');
          await dash.locator('.pulse .metrics').getByRole('button', { name: 'Resultado' }).click();
          await dash.locator('.pulse .months button').nth(8).click();
          await dash.locator('.pulse .inspect').click();
          await expect(periodTile.nth(8)).toHaveAttribute('aria-pressed', 'true');
          await expect(periodTile.nth(8)).toHaveClass(/loss/);
          await periods.getByText('Este mês', { exact: true }).click();
          await expect(periodTile.first()).toHaveAccessibleName(/01|1 .*Dez/i);
          await periodTile.first().press('ArrowDown');
          await expect(periodTile.nth(7)).toBeFocused();
          await dash
            .locator('.journal .filters')
            .getByRole('button', { name: /Tarefas/ })
            .click();
          await expect(dash.locator('.journal li')).toHaveCount(1);
          await choose('cockpit');
          const station = dash.getByRole('navigation', { name: 'Áreas de operação' });
          await expect(dash.locator('#dia')).toBeVisible();
          await expect(dash.locator('#financas')).toBeHidden();
          await station.getByRole('button', { name: /Stock/ }).click();
          await expect(dash.locator('#stock')).toBeVisible();
          await expect(dash.locator('#operacao .aging')).toBeVisible();
          if (width === 320) {
            await expect(dash.locator('.engine>svg')).toBeVisible();
            await expect(dash.locator('.engine canvas')).not.toHaveAttribute('data-rendered', '');
          }
          await station.getByRole('button', { name: /Finanças/ }).click();
          await expect(dash.locator('#dia')).toBeHidden();
          const simulator = dash.locator('.simulator');
          await expect(simulator.locator('output')).toContainText(/11\s?400/);
          await simulator.getByRole('slider').press('ArrowRight');
          await expect(simulator.locator('output')).toContainText(/13\s?500/);
          await expect(simulator.locator('output small')).toContainText(/\+2\s?100/);
          await simulator.getByRole('button', { name: /Simular equilíbrio/ }).click();
          await expect(simulator.getByRole('slider')).toHaveValue('3');
          await expect(simulator.locator('output strong')).toContainText('900,00');
          await simulator.getByRole('slider').press('ArrowLeft');
          await expect(simulator.locator('output strong')).toHaveClass(/negative/);
          await simulator.getByRole('button', { name: 'Repor' }).click();
          await expect(simulator.getByRole('slider')).toHaveValue('8');
          await expect(simulator.locator('output strong')).not.toHaveClass(/negative/);
          await dash.locator('.telemetry button').first().click();
          await expect(dash.locator('#resumo')).toBeVisible();
          await expect(dash.locator('.measures button').nth(1)).toHaveAttribute(
            'aria-pressed',
            'true',
          );
          const saved = await session.request.get(origin + '/dashboard');
          assert.equal(saved.status(), 200);
          assert.match(await saved.text(), /data-view="cockpit"/);
          await choose('original');
          await expect(dash.locator('.brief')).toContainText('Sem pedidos em aberto');
          await expect(dash.locator('.brief .call')).toHaveAttribute(
            'href',
            '/oportunidades?filtro=sem-responsavel',
          );
          await choose('galeria');
          await expect(models.first()).toHaveAccessibleName(/Renault/);
          await choose('original');
          await expect(dash.locator('.simulator')).toHaveCount(0);
          assert.deepEqual(errors, []);
        } finally {
          await session.close();
        }
      }
    } finally {
      dashboardExample = '';
    }
  },
);

test(
  'dashboard designs keep the personal workspace private even with no highlights or tasks',
  { timeout: 140000 },
  async () => {
    dashboardExample = 'personal';
    const session = await openSession(390, 'reduce');
    try {
      const page = await session.newPage();
      await page.goto(origin + '/dashboard', { timeout: 90000 });
      const forbidden = await session.request.get(origin + '/dashboard/movimentos?data=2026-12');
      assert.equal(forbidden.status(), 403);
      const dash = page.locator('.dashboard');
      await expect(
        page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
      ).toContainText('1', { timeout: 45000 });
      await expect(dash.locator('.personal')).toContainText('Vendas registadas por mim');
      for (const id of ['panorama', 'agenda', 'galeria', 'original']) {
        await dash.locator('.chooser .trigger').click();
        await expect(dash.getByRole('menuitemradio')).toHaveCount(4);
        await expect(dash.locator('[data-view-id="cockpit"],[data-view-id="pulso"]')).toHaveCount(
          0,
        );
        await dash.locator('[data-view-id="' + id + '"]').click();
        await expect(dash).toHaveAttribute('data-view', id);
        if (id === 'original') await expect(dash.locator('.brief')).toContainText('Meus pedidos');
        if (id === 'panorama') await expect(dash.locator('.without-highlight')).toBeVisible();
        if (id === 'galeria')
          await expect(dash.locator('.duet .absence')).toContainText(
            'Ainda não há viaturas em destaque.',
          );
        if (id === 'agenda') await expect(dash.locator('.week .days')).toBeVisible();
        await expect(dash.locator('.task-empty')).toBeVisible();
        await expect(dash.locator('.journal')).toContainText('Sem atividade recente');
        await expect(dash.locator('.personal')).toHaveCount(1);
        await expect(
          dash.locator('#stock,#resumo,#financas,.telemetry,.pulse,.download'),
        ).toHaveCount(0);
      }
    } finally {
      dashboardExample = '';
      await session.close();
    }
  },
);

test(
  'dashboard periods coordinate the chart, finances and sales link while stock stays live',
  { timeout: 180000 },
  async () => {
    for (const width of [1440, 390, 320]) {
      const context = await openSession(width, width === 320 ? 'reduce' : 'no-preference');
      try {
        const page = await context.newPage();
        await page.goto(origin + '/dashboard', { timeout: 90000 });
        await expect(
          page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
        ).toContainText('1', { timeout: 45000 });
        const periods = page.getByRole('group', { name: 'Período de desempenho' });
        const month = periods.getByText('Este mês', { exact: true });
        const overview = page.locator('.measures');
        const chart = page.getByRole('slider');
        const shortcuts = page.getByRole('navigation', { name: 'Secções de Hoje' });
        const ledger = page.getByRole('region', { name: 'Recebimentos das vendas do período' });
        await expect(page.getByRole('heading', { level: 1 })).toContainText('Operador');
        await expect(page.locator('.topbar')).toContainText('Hoje');
        await expect(page.locator('.topbar h1')).toHaveCount(0);
        await expect(page.locator('.snapshot')).toContainText(/144\s?000/);
        await expect(ledger).toContainText(/835\s?200/);
        await expect(
          page.locator('.opportunities a').filter({ hasText: 'Em atraso' }),
        ).toHaveAttribute('href', '/oportunidades?filtro=atrasadas');
        await shortcuts.getByRole('button', { name: 'Finanças' }).click();
        await expect(page.locator('#financas')).toBeFocused();
        await expect(page.locator('#financas h2')).toBeInViewport();
        if (width === 1440) {
          await expect
            .poll(() =>
              shortcuts.evaluate((el) =>
                Math.abs(
                  el.getBoundingClientRect().top -
                    document.querySelector('.topbar').getBoundingClientRect().bottom,
                ),
              ),
            )
            .toBeLessThan(32);
          await expect(shortcuts.getByRole('button', { name: 'Finanças' })).toHaveAttribute(
            'aria-current',
            'location',
          );
        }
        const financePeriods = page.getByRole('group', { name: 'Período das finanças' });
        await financePeriods.getByText('Este mês', { exact: true }).click();
        await expect(month).toHaveAttribute('aria-pressed', 'true');
        await expect(ledger).toContainText(/115\s?200/);
        await financePeriods.getByText('6 meses', { exact: true }).click();
        await expect(chart).toHaveAttribute('aria-valuemax', '6');
        const bars = page.locator('.finances .history button');
        await bars.first().focus();
        await page.keyboard.press('ArrowRight');
        await expect(bars.nth(1)).toBeFocused();
        await expect(page.locator('.finances .hint')).toContainText('Ago 2026');
        const finances = page.locator('.finances');
        const breakdown = finances.getByRole('button', { name: 'Por mês', exact: true });
        await breakdown.click();
        await expect(finances.locator('.monthly li')).toHaveCount(6);
        await finances.getByRole('button', { name: 'Ver totais' }).click();
        await expect(finances.locator('.vat-total')).toContainText(/14\s?160,00/);
        await finances.getByRole('button', { name: 'Após despesas' }).click();
        await expect(finances.locator('.margin')).toContainText('7,6%');
        await expect(finances).toContainText('Resultado por viatura');
        await finances.getByRole('button', { name: 'Só vendas' }).click();
        await expect(finances.locator('.margin')).toContainText('11,7%');
        await bars.first().click();
        await expect(bars.first()).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.bridge .links a').first()).toHaveAttribute(
          'href',
          '/vendas?dateFrom=2026-07-01&dateTo=2026-07-31&vista=analise',
        );
        await bars.first().click();
        await expect(bars.first()).toHaveAttribute('aria-pressed', 'false');
        await shortcuts.getByRole('button', { name: 'Desempenho' }).click();
        await expect(page.locator('#resumo')).toBeFocused();
        await expect(overview).toContainText('58');
        const cumulative = page.getByRole('switch', { name: 'Acumulado' });
        await cumulative.click();
        await expect(chart).toHaveAttribute('aria-valuetext', /acumulado · 1\s?044\s?000/);
        await chart.press('Home');
        await chart.press('ArrowRight');
        await expect(chart).toHaveAttribute('aria-valuetext', /acumulado · 396\s?000/);
        await page.getByRole('button', { name: 'Limpar seleção do gráfico' }).click();
        await cumulative.click();
        await expect(chart).toHaveAttribute('aria-valuetext', /144\s?000/);
        await month.click();
        await expect(chart).toHaveAttribute('aria-valuemax', '13');
        await expect(ledger).toContainText(/115\s?200/);
        await expect(ledger).toContainText(/21\s?600/);
        const december = '/vendas?dateFrom=2026-12-01&dateTo=2026-12-31&vista=acompanhamento';
        await expect(ledger.getByRole('link', { name: 'Ver vendas' })).toHaveAttribute(
          'href',
          december,
        );
        await expect(ledger.locator('.due')).toHaveAttribute('href', december + '&balance=DUE');
        await expect(page.locator('.vat-total')).toContainText(/2\s?360,00/);
        await expect(page.getByRole('link', { name: 'Ver vendas do período' })).toHaveAttribute(
          'href',
          '/vendas?dateFrom=2026-12-01&dateTo=2026-12-31',
        );
        await overview.getByText('Resultado', { exact: true }).click();
        await page.getByRole('button', { name: 'Barras', exact: true }).click();
        await chart.focus();
        await chart.press('Home');
        await chart.press('ArrowRight');
        await expect(chart).toHaveAttribute('aria-valuenow', '2');
        await expect(
          page.locator('.ranking').getByRole('link', { name: 'Vendas', exact: true }),
        ).toHaveAttribute('href', '/vendas?dateFrom=2026-12-02&dateTo=2026-12-02');
        await expect(
          page.locator('.ranking').getByRole('link', { name: 'Despesas', exact: true }),
        ).toHaveAttribute('href', '/financeiro?dateFrom=2026-12-02&dateTo=2026-12-02');
        await expect
          .poll(() =>
            page.locator('.chart').evaluate((chart) => {
              const zero = chart.querySelector('.baseline').getBoundingClientRect().top;
              const loss = chart.querySelectorAll('.column')[6].getBoundingClientRect();
              return Math.abs(loss.top - zero) < 1 && loss.bottom > zero + 5;
            }),
          )
          .toBe(true);
        await periods.getByText('Mês passado').click();
        await expect(chart).toHaveAttribute('aria-valuemax', '30');
        await expect(page.locator('.ranking')).toContainText('Classificação indisponível');
        await periods.getByText('12 meses').click();
        await expect(ledger).toContainText('1 venda por conferir');
        await expect(ledger.locator('.share .track')).toHaveCount(0);
        await expect(chart).toHaveAttribute('aria-valuemax', '12');
        await periods.evaluate(async (el) => {
          const buttons = el.querySelectorAll('button');
          buttons[0].click();
          await new Promise((resolve) => setTimeout(resolve, 75));
          buttons[1].click();
          await new Promise(requestAnimationFrame);
          buttons[2].click();
        });
        await expect(chart).toHaveAttribute('aria-valuemax', '6');
        // The highlight must settle on the active button after reversing mid-transition.
        for (const group of [periods, financePeriods]) {
          await expect
            .poll(() =>
              group.evaluate((node) => {
                const button = node.querySelector('[aria-pressed="true"]').getBoundingClientRect();
                const rail = node.querySelector(':scope > span').getBoundingClientRect();
                return (
                  Math.abs(button.x - rail.x) +
                  Math.abs(button.y - rail.y) +
                  Math.abs(button.width - rail.width)
                );
              }),
            )
            .toBeLessThan(2);
        }
        const disclosure = ledger.getByRole('button', { name: 'Detalhe mensal' });
        await disclosure.click();
        await expect(ledger.locator('.history-list').getByRole('link')).toHaveCount(6);
        await expect(ledger.locator('.history-list a').first()).toHaveAttribute('href', december);
        await disclosure.click();
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.stock')).toContainText('25 viaturas em stock');
        const youngest = page.locator('.stock .age').first();
        const dial = page.locator('.stock .dial svg');
        await dial.scrollIntoViewIfNeeded();
        await expect(dial).toBeVisible();
        const dialSize = await dial.boundingBox();
        await dial.click({ position: { x: dialSize.width * 0.11, y: dialSize.width * 0.5 } });
        await expect(youngest).toHaveAttribute('aria-expanded', 'true');
        await youngest.click();
        await expect(youngest).toHaveAttribute('aria-expanded', 'false');
        await youngest.click();
        await expect(youngest).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('.stock .age-detail').first()).toContainText('Disponíveis 10');
        await youngest.click();
        await expect
          .poll(() =>
            page
              .locator('.stock .age-detail')
              .first()
              .evaluate((n) => n.offsetHeight),
          )
          .toBe(0);
        await expect(
          page.locator('.stock').getByRole('button', { name: 'Tempo em stock' }),
        ).toHaveAttribute('aria-pressed', 'true');
        const prices = page.locator('.stock').getByRole('button', { name: 'PVP' });
        await prices.click();
        await expect(prices).toHaveAttribute('aria-pressed', 'true');
        await page.locator('.stock').getByRole('button', { name: 'Viaturas' }).click();
        const reserved = page.locator('.stock a').filter({ hasText: 'Reservadas' });
        await reserved.focus();
        await expect(page.locator('.stock .values')).toContainText(/92\s?000,00/);
        await expect(reserved).toHaveAttribute('href', '/viaturas?status=RESERVED');
        const feed = page.getByRole('region', { name: 'Atividade recente' });
        await expect(feed.getByRole('listitem')).toHaveCount(6);
        await feed.getByRole('button', { name: 'Mais eventos da atividade' }).click();
        await expect(feed.getByText('Despesa de preparação registada')).toBeInViewport();
        await feed.getByRole('button', { name: 'Voltar ao início da atividade' }).click();
        await expect.poll(() => feed.locator('.scroll').evaluate((el) => el.scrollTop)).toBe(0);
        await feed.getByRole('button', { name: 'Viaturas' }).click();
        await expect(feed.getByRole('listitem')).toHaveCount(2);
        await feed.getByRole('button', { name: 'Tudo' }).click();
        await expect(feed.getByRole('listitem')).toHaveCount(6);
        await feed.locator('.scroll').focus();
        await page.keyboard.press('End');
        await expect(feed.getByText('Despesa de preparação registada')).toBeInViewport();
        await expect(feed.getByRole('link', { name: /Preço atualizado/ })).toHaveAttribute(
          'href',
          '/viaturas/record-1',
        );
        const tasks = page.locator('.work');
        await tasks.getByRole('button', { name: 'Em curso' }).click();
        await expect(tasks.locator('.task-item')).toHaveCount(1);
        await tasks.getByRole('button', { name: 'Em foco', exact: true }).click();
        await expect(tasks.locator('.task-item')).toHaveCount(4);
        await expect(tasks.getByRole('link', { name: 'Nova tarefa' })).toHaveAttribute(
          'href',
          '/tarefas/nova',
        );
        const start = tasks.getByRole('button', { name: /Iniciar tarefa: Confirmar entrega/ });
        let patch;
        await page.route(
          '**/tarefas/task-0/status',
          (route) => {
            patch = route.request().postDataJSON();
            return route.fulfill({ status: 409, json: {} });
          },
          { times: 1 },
        );
        await start.click();
        await expect(tasks.getByRole('alert')).toContainText('confirmar o estado');
        assert.equal(patch.status, 'IN_PROGRESS');
        await expect(start).toHaveAttribute('aria-disabled', 'false');
        await start.click();
        const pause = tasks.getByRole('button', { name: /Pausar tarefa: Confirmar entrega/ });
        await expect(pause).toBeVisible();
        await expect(tasks.getByRole('alert')).toHaveCount(0);
        await pause.click();
        await expect(start).toBeVisible();
        await page.route('**/tarefas/task-0/status', (route) => route.fulfill({ json: {} }));
        await tasks.getByRole('button', { name: /Concluir tarefa: Confirmar entrega/ }).click();
        await expect(tasks.locator('.task-item')).toHaveCount(3);
        await expect(tasks.getByRole('button', { name: 'Em foco', exact: true })).toContainText(
          '3',
        );
        await page.route('**/api/today-tasks*', (route) => route.fulfill({ json: { items: [] } }));
        const refresh = tasks.getByRole('button', { name: 'Atualizar tarefas' });
        await expect(refresh).toBeEnabled();
        await refresh.click();
        await expect(tasks.getByText('Sem tarefas a pedir atenção.')).toBeVisible();
        await expect(tasks.getByRole('group', { name: 'Filtrar tarefas' })).toHaveCount(0);
        await expect(tasks.getByRole('link', { name: 'Nova tarefa' })).toBeVisible();
        await page.route('**/api/today-tasks*', (route) =>
          route.fulfill({ json: { items: dashboardFixture().todayTasks.slice(1, 2) } }),
        );
        await refresh.click();
        await expect(tasks.locator('.task-item')).toHaveCount(1);
        await expect(tasks.getByRole('button', { name: 'Tarefas seguintes' })).toHaveCount(0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } finally {
        await context.close();
      }
    }
  },
);

test(
  'list controls preserve selections, focus and draft access across layouts',
  { timeout: 180000 },
  async () => {
    const context = await openSession(390, 'reduce');
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas', { timeout: 90000 });
      const toggle = page.locator('.filter-toggle');
      const summary = page.locator('.filter-bar .summary');
      const drafts = page.locator('.drafts');
      const complete = drafts.getByRole('link', { name: 'Completar ficha', exact: true });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 30000 });
      const activeStatus = page.locator('.stock-states [aria-pressed=true]');
      await expect(activeStatus).toHaveText('Disponíveis');
      await expect(drafts.getByRole('link', { name: /Retomar/ })).toHaveAttribute(
        'href',
        '/viaturas/nova?viatura=' + draftId,
      );
      await drafts.getByRole('button', { name: 'Mostrar rascunhos' }).click();
      await expect(complete).toHaveAttribute('href', '/viaturas/nova?viatura=' + draftId);
      await drafts.getByRole('button', { name: 'Recolher rascunhos' }).click();
      await expect(complete).toHaveCount(0);
      await expect(drafts.getByRole('link', { name: /Retomar/ })).toBeVisible();
      await drafts.getByRole('button', { name: 'Mostrar rascunhos' }).click();
      await expect(complete).toBeVisible();
      await toggle.click();
      const diesel = page.getByRole('button', { name: 'Gasóleo', exact: true });
      await diesel.click();
      await expect(diesel).toHaveAttribute('aria-pressed', 'true');
      await toggle.press('Enter');
      await expect(summary.getByRole('button')).toHaveText(['Gasóleo']);
      await expect(activeStatus).toHaveText('Disponíveis');
      await expect(diesel).toHaveCount(0);
      await summary.getByRole('button', { name: 'Retirar filtro Gasóleo' }).click();
      await expect(summary).toHaveCount(0);
      await expect(activeStatus).toHaveText('Disponíveis');
      await expect(toggle).toBeFocused();
      await toggle.click();
      const ranges = page.locator('.range-toggle');
      await ranges.click();
      await page.getByRole('textbox', { name: 'Ano mínimo' }).fill('2020');
      await expect(page).toHaveURL(/yearMin=2020/);
      await ranges.click();
      await expect(ranges).toContainText('1 limite');
      await page.locator('.filter-bar .clear-filters').click();
      await expect(page).toHaveURL(origin + '/viaturas?status=ALL');
      await expect(page.locator('.filter-bar input[type=search]')).toBeFocused();
      await expect(summary).toHaveCount(0);
      await page.setViewportSize({ width: 1366, height: 900 });
      const exportButton = page.getByRole('button', { name: 'Exportar lista', exact: true });
      await exportButton.click();
      await expect(page.getByRole('menuitem', { name: /CSV/ })).toHaveAttribute(
        'href',
        /format=csv&status=ALL/,
      );
      await page.keyboard.press('Escape');
      await expect(exportButton).toBeFocused();
    } finally {
      await context.close();
    }
  },
);

test(
  'real CRM inventory shows drafts above filtered stock and aligns the trade-in icon',
  { timeout: 120000 },
  async () => {
    const context = await openSession(1366);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas');
      const draftsHeading = page.getByRole('heading', { name: 'Rascunho', exact: true });
      await expect(draftsHeading).toBeVisible();
      await expect(
        page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
      ).toContainText('1', { timeout: 30000 });
      await page.getByRole('button', { name: 'Mostrar rascunhos' }).click();
      await expect(page.getByRole('link', { name: 'Completar ficha', exact: true })).toBeVisible();
      await expect(
        page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
      ).toContainText('1', { timeout: 30000 });
      await page.getByRole('button', { name: 'Reservadas', exact: true }).click();
      await expect(page).toHaveURL(origin + '/viaturas?status=RESERVED');
      await expect(draftsHeading).toBeVisible({ timeout: 15000 });
      await page.getByRole('combobox', { name: 'Outros estados' }).selectOption('DRAFT');
      await expect(page).toHaveURL(origin + '/viaturas?status=DRAFT');
      await expect(page.locator('article.entry')).toHaveCount(1);
      await page.getByRole('button', { name: 'Lista compacta' }).click();
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-switching-stock'),
      );
      await expect(page.locator('table.crm-table tbody tr')).toHaveCount(1);
      await expect(draftsHeading).toHaveCount(0);
      await page.getByRole('button', { name: 'Disponíveis', exact: true }).click();
      await page.getByRole('button', { name: 'Mostrar rascunhos' }).click();
      await expect(draftsHeading).toBeVisible();
      const icon = { name: 'Retoma', exact: true };
      const rows = page.locator('table.crm-table tbody tr');
      const state = rows.first().getByRole('cell').nth(5);
      await expect(state.getByRole('img', icon)).toBeVisible();
      await expect(rows.first().getByRole('cell').first().getByRole('img', icon)).toHaveCount(0);
      await expect(rows.nth(1).getByRole('img', icon)).toHaveCount(0);
      await expect(page.locator('li.linked-row').getByRole('img', icon)).toBeVisible();

      await page.setViewportSize({ width: 320, height: 850 });
      const mobileRows = page.locator('.mobile-vehicle-link');
      await expect(
        mobileRows.first().locator('.mobile-vehicle-tags').getByRole('img', icon),
      ).toBeVisible();
      await expect(
        mobileRows.first().locator('.mobile-vehicle-photo').getByRole('img', icon),
      ).toHaveCount(0);
      await expect(mobileRows.nth(1).getByRole('img', icon)).toHaveCount(0);
      await expect(page.locator('li.linked-row').getByRole('img', icon)).toBeVisible();
    } finally {
      await context.close();
    }
  },
);

for (const width of [320, 390]) {
  test(`real CRM mobile sticky edit status at ${width}px`, { timeout: 90000 }, async () => {
    const context = await openSession(width);
    try {
      mobileEditVehicle = { ...vehicle };
      await checkMobileEditStatus(await context.newPage());
    } finally {
      mobileEditVehicle = undefined;
      await context.close();
    }
  });
  test(`real CRM mobile vehicle rows at ${width}px`, { timeout: 150000 }, async () => {
    const context = await openSession(width);
    try {
      const page = await context.newPage();
      await page.goto(origin + '/viaturas', { waitUntil: 'commit', timeout: 60000 });
      await expect(
        page.locator('.list-count .count-slot').getByText('25 viaturas encontradas'),
      ).toBeVisible({ timeout: 60000 });
      await expect(
        page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
      ).toContainText('1', { timeout: 30000 });
      await checkVehicleRows(page, width);
    } finally {
      await context.close();
    }
  });
}

test(
  'real CRM detail and edit keep separate history positions and search stays isolated',
  { timeout: 150000 },
  async () => {
    const context = await openSession(390);
    try {
      // A stored highlight can be managed only if a real, eligible cover exists.
      photoCounts.set(vehicleId, 1);
      const page = await context.newPage();
      const detail = '/viaturas/' + vehicleId;
      const edit = detail + '/editar';
      const heading = page.getByRole('heading', {
        name: vehicle.brand + ' ' + vehicle.model,
        exact: true,
      });
      const scroll = (top) => page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), top);
      const position = () => page.evaluate(() => scrollY);
      const results = [];
      for (const y of [0, 430]) {
        await page.goto(origin + detail);
        await expect(heading).toBeVisible();
        const editLink = page
          .locator('.vehicle-actions')
          .getByRole('link', { name: 'Editar', exact: true });
        await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText(
          '1',
          { timeout: 30000 },
        );
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await scroll(y);
        const savedDetailY = await position();
        await editLink.evaluate((link) => link.click());
        await expect(page).toHaveURL(origin + edit);
        const mileage = page.locator('input[name="mileage"]');
        await expect(mileage).toHaveValue('84\u00a0250');
        await scroll(1050);
        // Capture the position a user leaves after the sticky bar has settled.
        await page.waitForFunction(() => {
          const dock = document.querySelector('.edit-save-top');
          return (
            dock && getComputedStyle(dock).getPropertyValue('--vehicle-edit-dock').trim() === '1'
          );
        });
        const savedEditY = await position();
        delayVehicleHeader = true;
        await page.evaluate(() => {
          window.detailReturnY = [];
          const observe = () => {
            if (document.querySelector('.vehicle-detail')) {
              window.detailReturnY.push({
                y: scrollY,
                height: document.scrollingElement.scrollHeight,
                editorPresent: !!document.querySelector('.vehicle-edit-page'),
                highlight: document
                  .querySelector('.publication-tools a[href*="site/destaques"]')
                  ?.textContent?.trim(),
                channels: [
                  ...document.querySelectorAll(
                    '.publication-tools .published-channels :is(a,[role="img"]:not(a *))',
                  ),
                ].map((icon) => icon.getAttribute('aria-label')),
              });
            }
            if (window.detailReturnY.length < 18) requestAnimationFrame(observe);
          };
          requestAnimationFrame(observe);
          history.back();
        });
        await expect(page).toHaveURL(origin + detail);
        await expect(heading).toBeVisible();
        await expect(page.locator('.topbar .context-back')).toHaveAttribute('href', '/viaturas');
        await page.waitForFunction(() => window.detailReturnY.length === 18);
        const samples = await page.evaluate(() => window.detailReturnY);
        assert.ok(samples.every(({ editorPresent }) => !editorPresent));
        for (const sample of samples) {
          assert.equal(sample.highlight, 'Ver destaque');
          assert.deepEqual(sample.channels, [
            'Ver no site · ficha pública (abre num novo separador)',
            'Facebook',
          ]);
        }
        delayVehicleHeader = false;
        const height = samples.at(-1).height;
        assert.ok(samples.every((sample) => Math.abs(sample.height - height) <= 2));
        results.push({ savedDetailY, savedEditY, first: samples[0].y, last: samples.at(-1).y });
        await page.evaluate(() => history.forward());
        await expect(page).toHaveURL(origin + edit);
        await expect(mileage).toHaveValue('84\u00a0250');
        await expect(page.locator('.topbar .context-back')).toHaveAttribute('href', detail);
        await expect
          .poll(async () => Math.abs((await position()) - savedEditY))
          .toBeLessThanOrEqual(2);
        if (y) {
          await mileage.fill('91234');
          await page.evaluate(() => history.back());
          await expect(page.getByRole('heading', { name: 'Sair desta página?' })).toBeVisible();
          await expect(page.locator('.topbar .context-back')).toHaveAttribute('href', detail);
          await page.getByRole('button', { name: 'Ficar na página' }).click();
          await expect(page).toHaveURL(origin + edit);
          await expect(mileage).toHaveValue('91\u00a0234');
        }
      }
      console.log('Edit history samples', JSON.stringify(results));

      await page.goto(origin + '/viaturas');
      await expect(
        page.locator('.list-count .count-slot').getByText('25 viaturas encontradas'),
      ).toBeVisible();
      const task = page.locator('.qt-panel.is-mobile');
      const addTask = page.getByRole('button', { name: 'Nova tarefa rápida' });
      const search = page.getByRole('button', { name: 'Pesquisar', exact: true });
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1');
      await expect(search).toHaveCSS('border-radius', '50%');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toHaveCSS(
        'border-radius',
        '50%',
      );
      const addVehicle = page.getByRole('button', { name: 'Criar', exact: true });
      const addBox = await addVehicle.boundingBox();
      assert.ok(addBox.height >= 44 && addBox.width >= 44);
      await expect(search).toHaveCSS('height', '44px');
      await addVehicle.tap();
      await addTask.tap();
      await expect(task).toBeInViewport();
      await task.getByRole('button', { name: 'Fechar', exact: true }).tap();
      await scroll(650);
      await expect(page.locator('.topbar')).toBeHidden();
      await scroll(380);
      await expect(search).toBeInViewport();
      await page.evaluate(() => {
        window.searchTargets = [];
        for (const eventType of ['pointerdown', 'touchstart', 'click']) {
          document.addEventListener(
            eventType,
            (event) => {
              const target = event.target.closest('button');
              if (target) window.searchTargets.push([eventType, target.getAttribute('aria-label')]);
            },
            { capture: true, passive: true },
          );
        }
      });
      await search.tap();
      const input = page.getByRole('combobox', { name: 'Pesquisar' });
      await expect(input).toBeFocused();
      await expect(page.locator('.tb-search-expanded .gs-input-shell')).toHaveCSS(
        'border-radius',
        '22px',
      );
      await input.fill('BMW');
      await expect(page.getByRole('option', { name: /BMW Série 3/ })).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'height', {
          configurable: true,
          value: innerHeight - 290,
        });
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.waitForTimeout(400);
      const panel = await task.evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const y = Math.max(0, bounds.top + 20);
        return {
          top: bounds.top,
          visibility: getComputedStyle(node).visibility,
          ariaHidden: node.getAttribute('aria-hidden'),
          hidden: node.inert,
          hit: node.contains(document.elementFromPoint(innerWidth / 2, y)),
        };
      });
      console.log('Closed task panel with search viewport', JSON.stringify(panel));
      assert.ok(
        results.every(
          ({ savedDetailY, first, last }) =>
            Math.abs(first - savedDetailY) <= 2 && Math.abs(last - savedDetailY) <= 2,
        ),
      );
      assert.equal(panel.visibility, 'hidden');
      assert.equal(panel.ariaHidden, 'true');
      assert.ok(panel.hidden && !panel.hit);
      const targets = await page.evaluate(() => window.searchTargets);
      assert.ok(targets.some(([type, target]) => type === 'click' && target === 'Pesquisar'));
      assert.ok(targets.every(([, target]) => target !== 'Nova tarefa rápida'));
      await page.evaluate(() => {
        delete visualViewport.height;
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.keyboard.press('Escape');
      await addVehicle.tap();
      await addTask.tap();
      await expect(task).toBeInViewport();
      await page.keyboard.press('Control+k');
      await expect(input).toBeFocused();
      await expect(task).toBeHidden();
      await page.goto(origin + detail);
      await expect(heading).toBeVisible();
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toContainText('1');
      await search.tap();
      await expect(input).toBeFocused();
      await expect(task).toBeHidden();
    } finally {
      photoCounts.delete(vehicleId);
      delayVehicleHeader = false;
      await context.close();
    }
  },
);

test(
  'one browser Back leaves new vehicle creation and preserves Forward and the local draft',
  { timeout: 90000 },
  async () => {
    for (const width of [1366, 390]) {
      const context = await openSession(width);
      try {
        const page = await context.newPage();
        const previous = origin + '/viaturas?fuel=DIESEL';
        const creation = origin + '/viaturas/nova';
        await page.goto(previous);
        await expect(page.getByRole('heading', { name: /^Viaturas(?:\s*\d+)?$/ })).toBeVisible();
        await page.waitForFunction(() =>
          document.querySelector('.topbar')?.style.getPropertyValue('--tb-visible-height'),
        );
        const entryCount = await page.evaluate(() => {
          window.creationHistoryMoves = [];
          const go = history.go.bind(history);
          history.go = (delta) => {
            window.creationHistoryMoves.push(delta);
            go(delta);
          };
          return history.length;
        });
        await page.getByRole('button', { name: 'Criar', exact: true }).click();
        await page.getByRole('link', { name: 'Adicionar viatura', exact: true }).click();
        await expect(page).toHaveURL(creation);
        const model = page.locator('input[name="model"]');
        await expect(model).toBeEnabled();
        assert.deepEqual(await page.evaluate(() => window.creationHistoryMoves), []);
        assert.equal(await page.evaluate(() => history.length), entryCount + 1);

        await page.evaluate(() => history.back());
        await expect(page).toHaveURL(previous);
        await expect(page.getByRole('heading', { name: /^Viaturas(?:\s*\d+)?$/ })).toBeVisible();
        await expect(page.getByRole('status', { name: 'A abrir página' })).toHaveCount(0);
        assert.deepEqual(await page.evaluate(() => window.creationHistoryMoves), []);
        assert.equal(await page.evaluate(() => history.length), entryCount + 1);
        await page.evaluate(() => history.forward());
        await expect(page).toHaveURL(creation);
        await expect(model).toBeEnabled();
        await page.evaluate(() => new Promise(requestAnimationFrame));
        await model.evaluate((input) => {
          input.value = 'Modelo recuperado pelo histórico';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          history.back();
        });
        await expect(page).toHaveURL(previous);
        await expect(page.getByRole('heading', { name: /^Viaturas(?:\s*\d+)?$/ })).toBeVisible();
        assert.equal(await page.evaluate(() => history.length), entryCount + 1);
        await page.evaluate(() => history.forward());
        await expect(page).toHaveURL(creation);
        await expect(model).toHaveValue('Modelo recuperado pelo histórico');
      } finally {
        await context.close();
      }
    }
  },
);

test('real CRM stock alert validates and saves the day count', { timeout: 90000 }, async () => {
  const context = await openSession(390);
  try {
    const page = await context.newPage();
    await page.goto(origin + '/definicoes', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => localStorage.getItem('app-theme') !== null);
    const field = page.getByLabel('Limite de stock antigo', { exact: true });
    await expect(field).toHaveValue('30');
    await expect(field).toHaveAccessibleDescription('dias');
    await field.fill('366');
    assert.equal(await field.evaluate((el) => el.checkValidity()), false);
    await field.fill('45');
    await field.press('Enter');
    await expect.poll(() => stockAgingDays).toBe(45);
  } finally {
    await context.close();
  }
});

test('real CRM create, draft and edit numeric forms', { timeout: 120000 }, async () => {
  const initialWrites = writes.length;
  const context = await openSession(1366);
  try {
    const page = await context.newPage();
    await page.goto(origin + '/viaturas', { waitUntil: 'commit', timeout: 60000 });
    await expect(
      page.locator('.list-count .count-slot').getByText('25 viaturas encontradas'),
    ).toBeVisible({ timeout: 60000 });
    await expect(page.locator('.tb-theme button')).toHaveCSS('border-radius', '50%');
    await expect(page.locator('.tb-theme button')).toHaveCSS('height', '44px');
    await expect(
      page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
    ).toContainText('1', { timeout: 30000 });
    const create = page.getByRole('button', { name: 'Criar', exact: true });
    await expect(create).toHaveCSS('height', '44px');
    await create.click();
    await page.getByRole('link', { name: 'Adicionar viatura', exact: true }).last().click();
    await expect(page).toHaveURL(/\/viaturas\/nova$/);
    const mileage = page.locator('input[name="mileage"]');
    await expect(mileage).toHaveAttribute('type', 'text', { timeout: 30000 });
    await expect(mileage).toHaveAttribute('inputmode', 'numeric');
    await expect(page.locator('input[type="number"]')).toHaveCount(0);
    await mileage.fill('120500');
    await mileage.press('ArrowUp');
    await mileage.press('ArrowDown');
    await mileage.hover();
    await page.mouse.wheel(0, 100);
    await expect(mileage).toHaveValue('120\u00a0500');
    await page.locator('button.optional').click();
    const engine = page.locator('input[name="engineCc"]');
    const doors = page.locator('input[name="doors"]');
    await expect(page.locator('label').filter({ has: engine })).toContainText('cm³');
    assert.ok(Math.abs((await engine.boundingBox()).y - (await doors.boundingBox()).y) < 1);
    await engine.fill('1995');
    await doors.fill('9');
    assert.equal(await doors.evaluate((input) => input.validity.valid), false);
    await doors.fill('5');
    const brand = page.getByRole('combobox', { name: 'Marca', exact: true });
    await brand.fill('BMW');
    await page.getByRole('option', { name: 'BMW', exact: true }).click();
    if (process.env.SALE_SELECT_PREVIEW_DIR) {
      await page.mouse.move(1, 1);
      await brand.press('ArrowDown');
      await brand.press('ArrowDown');
      await page.waitForFunction(
        () => document.querySelector('.brand-list:popover-open')?.style.opacity === '',
      );
      const field = await page.locator('.brand-control').boundingBox();
      const panel = await page.locator('.brand-list').boundingBox();
      const clip = {
        x: Math.max(0, Math.floor(field.x - 14)),
        y: Math.max(0, Math.floor(field.y - 36)),
        width: Math.ceil(field.width + 28),
        height: Math.ceil(panel.y + panel.height - field.y + 52),
      };
      await page.screenshot({
        clip,
        path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, 'marcas-nova-viatura.png'),
      });
      await brand.press('Escape');
    }
    await page.locator('input[name="model"]').fill('Touring de teste');
    await page.locator('input[name="year"]').fill('2022');
    await page.locator('select[name="fuel"]').selectOption('DIESEL');
    await page.locator('input[name="acquisitionDate"]').fill('2025-04-02');
    await page.locator('input[name="licensePlate"]').fill('AA-05-AA');
    await page.locator('input[name="purchasePrice"]').fill('18000,25');
    await page.locator('input[name="salePrice"]').fill('23000,50');
    await mileage.fill('2000001');
    await mileage.press('Enter');
    await expect(page.getByText('O máximo é 2000000.').first()).toBeVisible();
    assert.equal(created, undefined);
    await mileage.fill('');
    await mileage.press('Enter');
    await expect(page).toHaveURL(new RegExp('viatura=' + draftId));
    assert.equal(created.purchasePrice, '18000.25');
    assert.equal(created.salePrice, '23000.50');
    assert.equal(created.mileage ?? null, null);
    assert.equal(created.publicSpecifications.engineCc, 1995);
    await expect(page.locator('input[type="number"]')).toHaveCount(0);

    await page.goto(origin + '/viaturas/' + vehicleId);
    await expect(
      page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
    ).toContainText('1', { timeout: 30000 });
    const editLink = page
      .locator('.vehicle-actions')
      .getByRole('link', { name: 'Editar', exact: true });
    if (useWebKit) await page.goto(await editLink.evaluate((anchor) => anchor.href));
    else await editLink.click();
    await expect(page).toHaveURL(/\/editar$/);
    await expect(page.locator('#vehicle-edit-actions')).toHaveCSS('position', 'sticky');
    await expect(
      page.locator('.topbar').getByRole('button', { name: 'Alertas', exact: true }),
    ).toContainText('1', { timeout: 30000 });
    await expect(mileage).toHaveValue('84\u00a0250');
    await expect(mileage).toHaveAttribute('type', 'text');
    await mileage.fill('90000');
    if (!useWebKit) {
      // This edit was opened through the client router, so Back reaches the form guard.
      await page.evaluate(() => history.back());
      await expect(page.getByRole('heading', { name: 'Sair desta página?' })).toBeVisible();
      await page.getByRole('button', { name: 'Ficar na página' }).click();
      await expect(page).toHaveURL(/\/editar$/);
      await expect(mileage).toHaveValue('90\u00a0000');
    }
    await expect(
      page
        .locator('#vehicle-edit-actions')
        .getByRole('button', { name: 'Guardar alterações', exact: true }),
    ).toBeEnabled();
    await mileage.press('Enter');
    const warning = page.getByRole('button', { name: 'Confirmar e guardar alterações' });
    const errors = page.locator('.edit-errors');
    await expect
      .poll(
        async () =>
          writes.length -
          initialWrites +
          Number(await warning.isVisible()) +
          (await errors.count()),
      )
      .toBeGreaterThan(0);
    assert.equal(await errors.count(), 0, await errors.allTextContents());
    if (await warning.isVisible()) await warning.click();
    await expect.poll(() => writes.length).toBe(initialWrites + 1);
    assert.equal(Number(writes[initialWrites].data.mileage), 90000);
  } finally {
    await context.close();
  }
});
