import express from 'express';
import sharp from 'sharp';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { Prisma, type PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  db: {
    appSetting: { findUnique: vi.fn() },
    vehicle: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
      aggregate: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    activityLog: { create: vi.fn() },
    vehiclePhotoDimensions: { findMany: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn(),
  },
  download: vi.fn(),
  auth: vi.fn(),
}));
vi.mock('../../db.js', () => ({ prisma: mocks.db }));
vi.mock('../../logger.js', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../lib/data/storageClient.js', () => ({
  getBucketName: () => 'private-vehicle-photos',
  getSupabase: () => ({ storage: { from: () => ({ download: mocks.download }) } }),
}));
vi.mock('../../middleware/clerk.js', () => ({ requireUser: mocks.auth }));

vi.mock('../../lib/server/photoLifecycleStore.js', () => ({
  assertStagedPhotos: vi.fn(),
  forgetAttachedPhotos: vi.fn(),
  queuePhotoRemovals: vi.fn(),
}));
import router from './publicVehicles.js';
import { forgetPhotoVariants, readPhotoBytes, variantPath } from '../../lib/server/photoVariants.js';
import publicationRouter from '../inventory/vehicleWebPublication.js';
import {
  publicVehicleDto,
  publicVehicleOrder,
  publicVehicleSelect,
  publicVehicleWhere,
  publicPhotoVersion,
} from '../../lib/data/publicVehicle.js';
import {
  isApprovedPhotoPath,
  makePublicSlug,
  publicVehicleQuerySchema,
  webPublicationSchema,
} from '../../lib/domain/publicVehicle.js';
import { setWebPublication } from '../../lib/server/webPublicationService.js';
import { savedSocialPhotoPosition, socialPhotoVersion } from '../../lib/server/socialPhotoIdentity.js';
import { mutateVehiclePhotos } from '../../lib/server/vehiclePhotoService.js';

const id = 'clabcdefghijklmnopqrstuvw';
const photo = `${id}/12345678-1234-1234-1234-123456789abc.jpg`;
const slug = makePublicSlug({ id, brand: 'BMW', model: 'Série 1', year: 2019 });
const fixture = () => ({
  id,
  brand: 'BMW',
  model: 'Série 1',
  year: 2019,
  fuel: 'DIESEL' as const,
  mileage: 75000,
  status: 'AVAILABLE' as const,
  soldDate: null,
  sale: null,
  webPublished: true,
  publicSlug: slug,
  salePrice: new Prisma.Decimal('21900.25'),
  publicDescription: 'Approved public description',
  publicPhotoPaths: [photo],
  publicTransmission: 'MANUAL' as const,
  photos: [photo],
  // Deliberately inject private fields despite Prisma select: serialization must resist.
  webPublishedAt: new Date('2026-01-02T03:04:05Z'),
  vin: 'SECRET-VIN',
  licensePlate: 'SECRET-PLATE',
  purchasePrice: 'SECRET-COST',
  description: 'SECRET-INTERNAL-NOTES',
  pendingDocFlags: { docs: true },
  expenses: [{ amount: 'SECRET-EXPENSE' }],
  customer: { email: 'PRIVATE-EMAIL' },
  documents: ['PRIVATE-DOCUMENT'],
});
const publication = {
  published: true as const,
  description: 'Approved',
  photoPaths: [photo],
  transmission: 'MANUAL' as const,
};
const db = mocks.db as unknown as PrismaClient;
let server: Server;
let base: string;
let photoBytes: Buffer;

describe('social preview image boundary', () => {
  it('renders the approved cover, revalidates cached pixels and invalidates a changed crop', async () => {
    const url = `${base}/api/public/vehicles/${slug}/social-image`;
    const version = socialPhotoVersion(photo, savedSocialPhotoPosition({}, photo));
    const first = await fetch(`${url}?v=${version}`);
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toContain('image/jpeg');
    expect(first.headers.get('cache-control')).toContain('must-revalidate');
    expect(await sharp(Buffer.from(await first.arrayBuffer())).metadata()).toMatchObject({
      width: 1260,
      height: 900,
    });
    const etag = first.headers.get('etag')!;
    const conditional = await fetch(`${url}?v=${version}`, { headers: { 'if-none-match': etag } });
    expect(conditional.status).toBe(304);
    mocks.db.vehicle.findFirst.mockResolvedValueOnce({
      ...fixture(),
      galleryFraming: { [photo]: { desktop: { x: 50, y: 100 }, mobile: { x: 50, y: 50 } } },
    });
    expect((await fetch(`${url}?v=${version}`)).status).toBe(404);
    mocks.db.vehicle.findFirst.mockResolvedValueOnce(null);
    const unpublished = await fetch(`${url}?v=${version}`, { headers: { 'if-none-match': etag } });
    expect(unpublished.status).toBe(404);
    expect(unpublished.headers.get('cache-control')).toBe('no-store');
    expect(mocks.db.vehicle.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          webPublished: true,
          soldDate: null,
          sale: { is: null },
          status: { in: ['AVAILABLE', 'RESERVED'] },
        }),
      }),
    );
  });
  it('never exposes foreign/unapproved covers and rejects arbitrary processing parameters', async () => {
    const url = `${base}/api/public/vehicles/${slug}/social-image`;
    mocks.db.vehicle.findFirst.mockResolvedValueOnce({
      ...fixture(),
      photos: ['foreign/private.jpg'],
    });
    expect((await fetch(url)).status).toBe(404);
    for (const query of [
      '?v=invalid',
      '?v=' + 'a'.repeat(64) + '&v=' + 'a'.repeat(64),
      '?w=99999',
      '?url=https://example.com/private.jpg',
    ])
      expect((await fetch(url + query)).status).toBe(400);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it('limits catalogue artwork to registered brands and supports no-JavaScript callers', async () => {
    const url = `${base}/api/public/vehicles/social/catalog`;
    const response = await fetch(`${url}?marca=BMW`, { headers: { 'user-agent': 'WhatsApp/2.0' } });
    expect(response.status).toBe(200);
    expect(await sharp(Buffer.from(await response.arrayBuffer())).metadata()).toMatchObject({
      format: 'jpeg',
      width: 1200,
      height: 630,
    });
    for (const query of [
      '?marca=unknown-brand',
      '?marca=BMW&marca=Audi',
      '?text=arbitrary',
      '?modelo=private',
    ])
      expect((await fetch(url + query)).status).toBe(400);
  });
});

beforeAll(async () => {
  photoBytes = await sharp({
    create: { width: 48, height: 32, channels: 3, background: '#428a91' },
  })
    .jpeg()
    .toBuffer();
  const app = express();
  app.use(express.json());
  app.use('/api/public/vehicles', router);
  app.use('/api/vehicles', publicationRouter);
  app.use('/api/vehicles', mocks.auth, (_req, res) => {
    res.json({ private: true });
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.db.appSetting.findUnique.mockResolvedValue(null);
  mocks.db.vehiclePhotoDimensions.findMany.mockResolvedValue([]);
  mocks.db.$transaction.mockImplementation(async (fn) => fn(mocks.db));
  mocks.db.vehicle.findMany.mockResolvedValue([fixture()]);
  mocks.db.vehicle.findFirst.mockResolvedValue(fixture());
  mocks.db.vehicle.findUnique.mockResolvedValue(fixture());
  mocks.db.vehicle.update.mockImplementation(async ({ data }) => ({
    webPublished: data.webPublished,
    publicSlug: data.publicSlug ?? slug,
  }));
  mocks.db.vehicle.count.mockResolvedValue(1);
  mocks.db.vehicle.groupBy.mockImplementation(async ({ by }) => {
    const row = fixture();
    return [
      {
        ...Object.fromEntries(by.map((key: keyof typeof row) => [key, row[key]])),
        _count: { _all: 1 },
      },
    ];
  });
  mocks.db.vehicle.aggregate.mockResolvedValue({
    _min: { year: 2019, mileage: 75000, salePrice: new Prisma.Decimal('21900.25') },
    _max: { year: 2019, mileage: 75000, salePrice: new Prisma.Decimal('21900.25') },
  });
  mocks.download.mockResolvedValue({
    data: new Blob([new Uint8Array(photoBytes)], { type: 'image/jpeg' }),
    error: null,
  });
  mocks.auth.mockImplementation((_req, res) => res.status(401).json({ error: 'Unauthorized' }));
});

describe('public query validation and search boundary', () => {
  it('accepts discount ordering and rejects the discarded checkbox filter', () => {
    expect(publicVehicleQuerySchema.parse({ ordem: 'desconto_desc' }).ordem).toBe('desconto_desc');
    expect(publicVehicleQuerySchema.safeParse({ promocao: '1' }).success).toBe(false);
  });
  it('adds dimensions only for an approved current cover, without reading storage or leaking private metadata', async () => {
    mocks.db.vehiclePhotoDimensions.findMany.mockResolvedValue([
      {
        version: publicPhotoVersion(photo),
        width: 1600,
        height: 900,
        sourceHash: 'PRIVATE',
        vehicleId: id,
      },
    ]);
    const response = await fetch(base + '/api/public/vehicles');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items[0].coverPhotoDimensions).toEqual({
      version: publicPhotoVersion(photo),
      width: 1600,
      height: 900,
    });
    expect(JSON.stringify(body)).not.toContain('PRIVATE');
    expect(JSON.stringify(body)).not.toContain(photo);
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.db.vehiclePhotoDimensions.findMany).toHaveBeenCalledTimes(1);
  });
  it('accepts the Orbit filters, translates labels and bounds pagination', () => {
    const q = publicVehicleQuerySchema.parse({
      q: '  Série 1  ',
      marca: 'BMW',
      modelo: 'Série 1',
      preco_min: '20000.01',
      preco_max: '25000',
      ano_min: '2018',
      ano_max: '2022',
      km_min: '1000',
      km_max: '100000',
      combustivel: 'Diesel',
      transmissao: 'Manual',
      ordem: 'preco_asc',
      pagina: '2',
      pageSize: '30',
    });
    expect(q).toMatchObject({
      q: 'Série 1',
      combustivel: 'DIESEL',
      transmissao: 'MANUAL',
      pagina: 2,
      pageSize: 30,
    });
    expect(publicVehicleWhere(q)).toMatchObject({
      brand: { equals: 'BMW' },
      model: { equals: 'Série 1' },
      year: { gte: 2018, lte: 2022 },
      mileage: { gte: 1000, lte: 100000 },
      salePrice: { gt: 0, gte: 20000.01, lte: 25000 },
    });
  });
  it.each([
    { modelo: 'Série 1' },
    { modelo: 'Série 1', marca: ' ' },
    { pageSize: '31' },
    { pageSize: '0' },
    { pagina: '1001' },
    { pagina: '-1' },
    { pagina: '1.5' },
    { pageSize: ['9', '30'] },
    { q: { contains: 'secret' } },
    { preco_min: 'NaN' },
    { preco_max: 'Infinity' },
    { preco_min: '1e3' },
    { preco_min: '' },
    { ano_min: '2024', ano_max: '2020' },
    { km_min: '20', km_max: '10' },
    { preco_min: '20', preco_max: '10' },
    { km_max: '2000001' },
    { q: 'x'.repeat(121) },
    { status: 'SOLD' },
    { webPublished: 'false' },
    { vin: 'secret' },
    { licensePlate: 'AA-00-AA' },
    { sortBy: 'purchasePrice' },
    { ordem: 'purchasePrice' },
    { include: 'sale.customer' },
    { transmissao: 'Invented' },
    { combustivel: 'Invalid' },
  ])('rejects malformed/private query %j', (input) => {
    expect(publicVehicleQuerySchema.safeParse(input).success).toBe(false);
  });
  it('searches only public content and escapes SQL pattern characters', () => {
    const where = publicVehicleWhere(publicVehicleQuerySchema.parse({ q: 'VIN%_\\' }));
    expect(where.OR).toEqual([
      { brand: { contains: 'VIN\\%\\_\\\\', mode: 'insensitive' } },
      { model: { contains: 'VIN\\%\\_\\\\', mode: 'insensitive' } },
      { publicDescription: { contains: 'VIN\\%\\_\\\\', mode: 'insensitive' } },
    ]);
    expect(JSON.stringify(where)).not.toContain('licensePlate');
    expect(Object.keys(publicVehicleSelect)).not.toContain('vin');
    expect(Object.keys(publicVehicleSelect)).not.toContain('description');
  });
  it('keeps catalogue relevance ordered by stock arrival without exposing private dates', () => {
    const query = publicVehicleQuerySchema.parse({});
    expect(publicVehicleOrder(query.ordem)).toEqual([
      { acquisitionDate: 'desc' },
      { createdAt: 'desc' },
      { id: 'asc' },
    ]);
    expect(Object.keys(publicVehicleSelect)).not.toContain('acquisitionDate');
    expect(Object.keys(publicVehicleSelect)).not.toContain('createdAt');
  });
  it('orders the eligible stock by publication in the database before pagination', async () => {
    const response = await fetch(base + '/api/public/vehicles?ordem=publicacao_desc&pageSize=30');
    expect(response.status).toBe(200);
    expect(mocks.db.vehicle.findMany).toHaveBeenCalledWith({
      where: publicVehicleWhere(),
      orderBy: [
        { webPublishedAt: { sort: 'desc', nulls: 'last' } },
        ...publicVehicleOrder('relevancia'),
      ],
      select: publicVehicleSelect,
      skip: 0,
      take: 30,
    });
    expect(publicVehicleSelect).not.toHaveProperty('webPublishedAt');
    expect(await response.text()).not.toMatch(/webPublishedAt|2026-01-02T03:04:05/);
  });
  it.each(['relevancia', 'preco_asc', 'preco_desc', 'ano', 'km'] as const)(
    'uses stable allowlisted order %s',
    (order) => {
      const sort = publicVehicleOrder(order);
      expect(sort.at(-1)).toEqual({ id: 'asc' });
      expect(JSON.stringify(sort)).not.toMatch(/purchasePrice/);
    },
  );
});

describe('public HTTP responses never disclose private inventory', () => {
  it('uses the on-request state for detail, price facets, filtering and price pagination', async () => {
    const hidden = { ...fixture(), publicPriceOnRequest: true };
    const read = async (suffix: string) => {
      const response = await fetch(base + '/api/public/vehicles' + suffix);
      expect(response.status).toBe(200);
      return response.json();
    };
    mocks.db.vehicle.findFirst.mockResolvedValue(hidden);
    expect(await read('/' + slug)).toMatchObject({ price: null });
    expect(await read('/' + slug + '/related')).toEqual([]);

    mocks.db.vehicle.aggregate.mockResolvedValue({
      _min: { year: 2019, mileage: 75000, salePrice: null },
      _max: { year: 2019, mileage: 75000, salePrice: null },
    });
    mocks.db.vehicle.count.mockImplementation(async ({ where }) =>
      where.publicPriceOnRequest === false ? 0 : 1,
    );
    mocks.db.vehicle.findMany.mockImplementation(async ({ where }) =>
      where.publicPriceOnRequest === false ? [] : [hidden],
    );
    const catalog = await read('?ordem=preco_asc&pageSize=1');
    expect(catalog.items).toMatchObject([{ price: null }]);
    expect(catalog.facets.price).toEqual({ min: null, max: null });
    expect(JSON.stringify(catalog)).not.toContain(hidden.salePrice.toFixed(2));
    expect(mocks.db.vehicle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: [{ OR: [{ publicPriceOnRequest: true }, { salePrice: null }] }],
        }),
        orderBy: { id: 'asc' },
      }),
    );
    expect(mocks.db.vehicle.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ publicPriceOnRequest: false }),
        _min: { salePrice: true },
      }),
    );
    expect(await read('?preco_max=25000')).toMatchObject({ total: 0, items: [] });
  });

  it.each([1, 2, 3])('orders discounts in euros before ordinary stock across pages: %s', async (page) => {
    const rows = [fixture(), { ...fixture(), id: 'clabcdefghijklmnopqrstuvx', publicSlug: slug + 'a', salePrice: new Prisma.Decimal('30000.00') }];
    const ordinary = { ...fixture(), id: 'clabcdefghijklmnopqrstuvy', publicSlug: slug + 'b' };
    mocks.db.appSetting.findUnique.mockResolvedValue({ value: {
      revision: 'a27087e8-bfce-4ff2-a8c5-92f139686225',
      items: rows.map((row, index) => ({ vehicleId: row.id, price: index ? '24999.74' : '16900.00', referencePrice: row.salePrice.toFixed(2), durationDays: 7,
        startsAt: new Date(Date.now() - 60000).toISOString(), endsAt: new Date(Date.now() + 86400000).toISOString() })),
    } });
    mocks.db.vehicle.findMany.mockImplementation(async ({ where }) => where.id?.notIn ? [ordinary] : rows);
    mocks.db.vehicle.count.mockResolvedValue(3);
    const response = await fetch(base + '/api/public/vehicles?ordem=desconto_desc&pageSize=1&pagina=' + page);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(3);
    expect(body.items.map((item: { slug: string }) => item.slug)).toEqual([[rows[1].publicSlug], [rows[0].publicSlug], [ordinary.publicSlug]][page - 1]);
    const ordinaryCalls = mocks.db.vehicle.findMany.mock.calls.filter(([args]) => args.where.id?.notIn && args.take);
    if (page < 3) expect(ordinaryCalls).toHaveLength(0);
    else expect(ordinaryCalls[0][0]).toMatchObject({ skip: 0, take: 1 });
  });
  it.each([false, true])(
    'uses the effective price everywhere (ordinary price: %s)',
    async (ordinary) => {
      const campaign = {
        vehicleId: id,
        price: '17900.00',
        referencePrice: ordinary ? null : '20900.00',
        evidence: 'PRIVATE-REFERENCE',
        ...(ordinary ? { applied: true } : {}),
        durationDays: 7,
        startsAt: new Date(Date.now() - 60_000).toISOString(),
        endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      };
      mocks.db.appSetting.findUnique.mockResolvedValue({
        value: {
          revision: 'a27087e8-bfce-4ff2-a8c5-92f139686225',
          items: [campaign],
        },
      });
      const other = {
        ...fixture(),
        id: 'clabcdefghijklmnopqrstuvx',
        publicSlug: slug + 'a',
        salePrice: new Prisma.Decimal('18900.00'),
      };
      mocks.db.vehicle.findMany.mockImplementation(async ({ where }) =>
        where.id?.notIn ? [other] : [fixture()],
      );
      const read = async (suffix: string) => {
        const response = await fetch(`${base}/api/public/vehicles${suffix}`);
        expect(response.status).toBe(200);
        const result = await response.json();
        expect(JSON.stringify(result)).not.toContain(campaign.evidence);
        return result;
      };
      const promotion = {
        referencePrice: fixture().salePrice.toFixed(2),
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
      };
      const effective = { price: campaign.price, promotion };
      const detail = await read('/' + slug);
      expect(detail).toMatchObject(effective);
      const { items: advertised, selection } = await read('/campaigns');
      const selected = (await read('/selection?id=' + slug)).items[0].vehicle;
      expect(selected).toMatchObject(effective);
      const catalog = await read('?ordem=preco_asc&preco_max=19000');
      expect(catalog.items.map((item: { price: string }) => item.price)).toEqual([
        '17900.00',
        '18900.00',
      ]);
      expect(catalog.facets.price.min).toBe('17900.00');
      expect(advertised).toMatchObject([effective]);
      expect(selection).toEqual([]);
      for (const vehicle of [detail, selected, catalog.items[0], advertised[0]]) {
        expect(vehicle.promotion.referencePrice).toBe(fixture().salePrice.toFixed(2));
        expect(vehicle).not.toHaveProperty('priceValidUntil');
      }
      expect(mocks.db.vehicle.count).toHaveBeenLastCalledWith({
        where: expect.objectContaining({
          AND: [
            {
              OR: [
                { id: { notIn: [id] }, salePrice: { gt: 0, gte: undefined, lte: 19000 } },
                { id: { in: [id] } },
              ],
            },
          ],
        }),
      });
      if (ordinary) {
        mocks.db.appSetting.findUnique.mockResolvedValue({
          value: {
            revision: 'a27087e8-bfce-4ff2-a8c5-92f139686225',
            items: [{ ...campaign, endsAt: new Date(Date.now() - 1).toISOString() }],
          },
        });
        expect((await read('/' + slug)).price).toBe(fixture().salePrice.toFixed(2));
        expect((await read('/campaigns')).selection).toEqual([]);
        mocks.db.appSetting.findUnique.mockResolvedValue(null);
        expect((await read('/' + slug)).price).toBe(fixture().salePrice.toFixed(2));
      }
    },
  );

  it('returns all available public brands without pagination or reserved/sold/private stock', async () => {
    mocks.db.vehicle.groupBy.mockResolvedValue([
      { brand: 'Audi', _count: { _all: 4 }, privateField: 'SECRET' },
      { brand: 'Volkswagen', _count: { _all: 2 } },
    ]);
    const response = await fetch(`${base}/api/public/vehicles/brands`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      { value: 'Audi', count: 4 },
      { value: 'Volkswagen', count: 2 },
    ]);
    expect(mocks.db.vehicle.groupBy).toHaveBeenCalledWith({
      by: ['brand'],
      where: { ...publicVehicleWhere(), status: 'AVAILABLE' },
      _count: { _all: true },
      orderBy: { brand: 'asc' },
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(mocks.db.vehicle.findMany).not.toHaveBeenCalled();
    expect(mocks.auth).not.toHaveBeenCalled();
  });
  it('refreshes the directory when available stock disappears and keeps errors opaque', async () => {
    expect(await (await fetch(`${base}/api/public/vehicles/brands`)).json()).toEqual([
      { value: 'BMW', count: 1 },
    ]);
    mocks.db.vehicle.groupBy.mockResolvedValueOnce([]);
    expect(await (await fetch(`${base}/api/public/vehicles/brands`)).json()).toEqual([]);
    mocks.db.vehicle.groupBy.mockRejectedValueOnce(new Error('SECRET database URL'));
    const response = await fetch(`${base}/api/public/vehicles/brands`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('SECRET');
  });
  it('does not allow filters to widen the available-brand directory', async () => {
    expect((await fetch(`${base}/api/public/vehicles/brands?status=RESERVED`)).status).toBe(400);
    expect(mocks.db.vehicle.groupBy).not.toHaveBeenCalled();
  });
  it('projects unknown price and optional photos without losing reserved availability', () => {
    expect(
      publicVehicleDto({
        ...fixture(),
        salePrice: null,
        photos: [],
        publicPhotoPaths: [],
        status: 'RESERVED',
      }),
    ).toMatchObject({ price: null, photos: [], availability: 'RESERVED' });
    expect(publicVehicleWhere()).not.toHaveProperty('salePrice');
    expect(publicVehicleOrder('preco_desc')[0]).toEqual({
      salePrice: { sort: 'desc', nulls: 'last' },
    });
  });
  it('returns only the public allowlist with protected facets and counts', async () => {
    const response = await fetch(`${base}/api/public/vehicles?pagina=2&pageSize=9`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items[0]).toEqual({
      slug,
      socialPhotoVersion: socialPhotoVersion(photo, savedSocialPhotoPosition({}, photo)),
      brand: 'BMW',
      model: 'Série 1',
      year: 2019,
      fuel: 'DIESEL',
      mileage: 75000,
      price: '21900.25',
      currency: 'EUR',
      description: 'Approved public description',
      specifications: {},
      transmission: 'MANUAL',
      availability: 'AVAILABLE',
      photos: [`/api/public/vehicles/${slug}/photos/0?v=${publicPhotoVersion(photo)}`],
    });
    expect(JSON.stringify(body)).not.toMatch(
      /SECRET|PRIVATE|vin|licensePlate|purchasePrice|salePrice|pendingDocFlags|publicPhotoPaths|private-vehicle-photos/,
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.db.vehicle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 9, take: 9 }),
    );
    for (const method of ['findMany', 'count', 'groupBy', 'aggregate'] as const) {
      for (const [args] of mocks.db.vehicle[method].mock.calls) {
        expect(args.where).toMatchObject({
          webPublished: true,
          status: { in: ['AVAILABLE', 'RESERVED'] },
          publicSlug: { not: null },
          soldDate: null,
          sale: { is: null },
        });
      }
    }
  });
  it('handles an empty published catalogue without falling back to CRM/demo stock', async () => {
    mocks.db.vehicle.findMany.mockResolvedValue([]);
    mocks.db.vehicle.count.mockResolvedValue(0);
    mocks.db.vehicle.groupBy.mockResolvedValue([]);
    mocks.db.vehicle.aggregate.mockResolvedValue({
      _min: { year: null, mileage: null, salePrice: null },
      _max: { year: null, mileage: null, salePrice: null },
    });
    const body = await (await fetch(`${base}/api/public/vehicles`)).json();
    expect(body).toMatchObject({
      items: [],
      total: 0,
      totalPages: 0,
      page: 1,
      pageSize: 9,
      facets: {
        brands: [],
        models: [],
        fuels: [],
        transmissions: [],
        price: { min: null, max: null },
      },
    });
  });
  it('rejects malformed query before database access and keeps failures opaque', async () => {
    expect((await fetch(`${base}/api/public/vehicles?vin=private`)).status).toBe(400);
    expect(mocks.db.vehicle.findMany).not.toHaveBeenCalled();
    mocks.db.vehicle.findMany.mockRejectedValue(new Error('SECRET database URL'));
    const result = await fetch(`${base}/api/public/vehicles`);
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain('SECRET');
  });
  it('accepts only a slug for detail, applies the publication gate and returns the same 404 for hidden/missing', async () => {
    expect((await fetch(`${base}/api/public/vehicles/${id}`)).status).toBe(404);
    expect(mocks.db.vehicle.findFirst).not.toHaveBeenCalled();
    const ok = await fetch(`${base}/api/public/vehicles/${slug}`);
    expect(ok.status).toBe(200);
    expect(await ok.text()).not.toMatch(/SECRET|PRIVATE/);
    expect(mocks.db.vehicle.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ...publicVehicleWhere(), publicSlug: slug },
        select: publicVehicleSelect,
      }),
    );
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    expect((await fetch(`${base}/api/public/vehicles/${slug}`)).status).toBe(404);
  });
  it('returns detail without downloading speculative pixels and still revokes image requests', async () => {
    const warmPhoto = `${id}/12345678-1234-1234-1234-123456789abe.jpg`;
    mocks.db.vehicle.findFirst.mockResolvedValue({
      ...fixture(),
      photos: [warmPhoto],
      publicPhotoPaths: [warmPhoto],
    });
    const detail = await fetch(`${base}/api/public/vehicles/${slug}`);
    expect(detail.status).toBe(200);
    expect(await detail.text()).not.toContain(warmPhoto);
    expect(mocks.download).not.toHaveBeenCalled();
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=320`)).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it.each(['SOLD', 'DELIVERED', 'DOCS_PENDING', 'DRAFT'])(
    'refuses accidental over-selection of %s vehicles',
    (status) => {
      expect(() =>
        publicVehicleDto({ ...fixture(), status } as Parameters<typeof publicVehicleDto>[0]),
      ).toThrow();
    },
  );
  it('refuses unpublished records even if a future query over-selects them', () => {
    expect(() => publicVehicleDto({ ...fixture(), webPublished: false })).toThrow();
  });
  it('never offers public writes and keeps CRM publication authenticated', async () => {
    expect((await fetch(`${base}/api/public/vehicles`, { method: 'POST' })).status).toBe(404);
    expect(
      (
        await fetch(`${base}/api/vehicles/${id}/web-publication`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(publication),
        })
      ).status,
    ).toBe(401);
    expect((await fetch(`${base}/api/vehicles`)).status).toBe(401);
    expect(mocks.db.vehicle.update).not.toHaveBeenCalled();
    const entry = readFileSync(new URL('../../app.ts', import.meta.url), 'utf8');
    expect(entry.indexOf("app.use('/api/public/vehicles', publicVehiclesRouter)")).toBeLessThan(
      entry.indexOf('app.use(clerkMiddleware)'),
    );
    expect(entry).toContain("app.use('/api/vehicles', vehiclesRouter)");
  });
});

describe('private photo storage boundary', () => {
  it('loads a bounded selection in one fresh query with current ordered photo identities', async () => {
    const otherSlug = 'other-012345abcdef';
    const response = await fetch(
      `${base}/api/public/vehicles/selection?id=${otherSlug}&id=${slug}`,
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body.items[0]).toEqual({ id: otherSlug, status: 404, vehicle: null });
    expect(body.items[1]).toMatchObject({
      id: slug,
      status: 200,
      photoVersions: [publicPhotoVersion(photo)],
    });
    expect(JSON.stringify(body)).not.toMatch(
      /SECRET|PRIVATE|publicPhotoPaths|private-vehicle-photos/,
    );
    expect(mocks.db.vehicle.findMany).toHaveBeenCalledTimes(1);
    expect(mocks.db.vehicle.findMany.mock.calls[0][0].where).toEqual({
      ...publicVehicleWhere(),
      publicSlug: { in: [otherSlug, slug] },
    });
    const other = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    mocks.db.vehicle.findMany.mockResolvedValue([
      {
        ...fixture(),
        photos: [other, photo],
        publicPhotoPaths: [photo, other],
        salePrice: new Prisma.Decimal('20000.00'),
        status: 'RESERVED',
      },
    ]);
    const fresh = await (await fetch(`${base}/api/public/vehicles/selection?id=${slug}`)).json();
    expect(fresh.items[0]).toMatchObject({
      vehicle: { price: '20000.00', availability: 'RESERVED' },
      photoVersions: [publicPhotoVersion(other), publicPhotoVersion(photo)],
    });
    mocks.db.vehicle.findMany.mockResolvedValue([]);
    expect(
      (await (await fetch(`${base}/api/public/vehicles/selection?id=${slug}`)).json()).items[0]
        .status,
    ).toBe(404);
    expect(mocks.db.vehicle.findMany).toHaveBeenCalledTimes(3);
  });
  it('rejects malformed/unbounded selections and keeps batch failures opaque', async () => {
    for (const query of [
      `id=${slug}&id=${slug}`,
      'id=bad',
      'unknown=1',
      ['a', 'b', 'c', 'd'].map((prefix) => `id=${prefix}-012345abcdef`).join('&'),
    ])
      expect((await fetch(`${base}/api/public/vehicles/selection?${query}`)).status).toBe(400);
    expect(mocks.db.vehicle.findMany).not.toHaveBeenCalled();
    mocks.db.vehicle.findMany.mockRejectedValue(new Error('SECRET DATABASE ERROR'));
    const response = await fetch(`${base}/api/public/vehicles/selection?id=${slug}`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('SECRET');
  });
  it('does not extend shared permission while an already-authorized pixel download is still running', async () => {
    let finish!: (value: { data: Blob; error: null }) => void;
    const storage = new Promise<{ data: Blob; error: null }>((resolve) => {
      finish = resolve;
    });
    mocks.download.mockReturnValue(storage);
    const first = fetch(`${base}/api/public/vehicles/${slug}/photos/0`);
    try {
      await vi.waitFor(() => expect(mocks.download).toHaveBeenCalledTimes(1));
      mocks.db.vehicle.findFirst.mockResolvedValue(null);
      const revoked = await fetch(`${base}/api/public/vehicles/${slug}/photos/0`);
      expect(revoked.status).toBe(404);
      expect(mocks.db.vehicle.findFirst).toHaveBeenCalledTimes(2);
      expect(mocks.download).toHaveBeenCalledTimes(1);
    } finally {
      finish({ data: new Blob([new Uint8Array(photoBytes)], { type: 'image/jpeg' }), error: null });
    }
    expect((await first).status).toBe(200);
  });
  it('shares overlapping HTTP photo/access authorization, then rechecks reorder and revocation', async () => {
    const other = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    let resolve!: (value: ReturnType<typeof fixture>) => void;
    const pending = new Promise<ReturnType<typeof fixture>>((done) => {
      resolve = done;
    });
    mocks.db.vehicle.findFirst.mockReturnValue(pending);
    let arrivals = 0;
    const observe = (request: import('node:http').IncomingMessage) => {
      if (request.url?.includes(`/${slug}/photos/`)) arrivals++;
    };
    server.on('request', observe);
    try {
      const responses = Promise.all(
        ['0', '1', 'access'].map((index) =>
          fetch(`${base}/api/public/vehicles/${slug}/photos/${index}`),
        ),
      );
      await vi.waitFor(() => expect(arrivals).toBe(3));
      expect(mocks.db.vehicle.findFirst).toHaveBeenCalledTimes(1);
      expect(mocks.download).not.toHaveBeenCalled();
      resolve({ ...fixture(), photos: [photo, other], publicPhotoPaths: [photo, other] });
      const [first, second, access] = await responses;
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(first.headers.get('x-photo-version')).toBe(publicPhotoVersion(photo));
      expect(second.headers.get('x-photo-version')).toBe(publicPhotoVersion(other));
      expect(await access.json()).toEqual({
        versions: [publicPhotoVersion(photo), publicPhotoVersion(other)],
      });
      expect(mocks.download).toHaveBeenCalledTimes(2);
      mocks.db.vehicle.findFirst.mockResolvedValue({
        ...fixture(),
        photos: [other, photo],
        publicPhotoPaths: [photo, other],
      });
      const reordered = await fetch(`${base}/api/public/vehicles/${slug}/photos/0`);
      expect(reordered.headers.get('x-photo-version')).toBe(publicPhotoVersion(other));
      mocks.db.vehicle.findFirst.mockResolvedValue({
        ...fixture(),
        photos: [photo],
        publicPhotoPaths: [photo],
      });
      expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/1`)).status).toBe(404);
      mocks.db.vehicle.findFirst.mockResolvedValue(null);
      expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/access`)).status).toBe(404);
      expect(mocks.db.vehicle.findFirst).toHaveBeenCalledTimes(4);
    } finally {
      resolve(fixture());
      server.off('request', observe);
    }
  });
  it.each([
    `other/${photo.split('/')[1]}`,
    `${id}/../secret.jpg`,
    `${id}/%2e%2e/secret.jpg`,
    `https://private.example/${photo}`,
    `${photo}?token=secret`,
    `${id}/document.pdf`,
    `${id}/image.svg`,
  ])('refuses unapproved path %s', (path) => {
    expect(isApprovedPhotoPath(id, path)).toBe(false);
    expect(
      publicVehicleDto({ ...fixture(), publicPhotoPaths: [path], photos: [path] }).photos,
    ).toEqual([]);
  });
  it('serves only an approved current photo without storage URLs or bearer tokens', async () => {
    const response = await fetch(`${base}/api/public/vehicles/${slug}/photos/0`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('image/jpeg');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.download).toHaveBeenCalledWith(photo);
    expect(mocks.db.vehicle.findFirst.mock.calls[0]?.[0].select).toEqual({
      id: true,
      photos: true,
    });
    expect(mocks.db.vehicle.findFirst.mock.calls[0]?.[0].where).toEqual({
      ...publicVehicleWhere(),
      publicSlug: slug,
    });
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/20`)).status).toBe(404);
  });
  it('revokes reads after unpublication or removal from the private photo list', async () => {
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/0`)).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
    mocks.db.vehicle.findFirst.mockResolvedValue({ ...fixture(), photos: [] });
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/0`)).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it('rejects non-raster storage content', async () => {
    mocks.download.mockResolvedValue({
      data: new Blob(['<svg/>'], { type: 'image/svg+xml' }),
      error: null,
    });
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/0`)).status).toBe(404);
  });
  it('revalidates only after live authorization and refuses cached reads after revocation', async () => {
    const first = await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=320`);
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe(
      'private, no-cache, max-age=0, must-revalidate',
    );
    const etag = first.headers.get('etag')!;
    expect(etag).toBeTruthy();

    expect(first.headers.get('server-timing')).toBeNull();

    const second = await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=320`, {
      headers: { 'if-none-match': etag },
    });
    expect(second.status).toBe(304);

    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    const revoked = await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=320`, {
      headers: { 'if-none-match': etag },
    });
    expect(revoked.status).toBe(404);
    expect(revoked.headers.get('cache-control')).toBe('no-store');
  });
  it('caches only an authorized matching identity and changes URLs after replacement/reorder', async () => {
    const other = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    const version = publicPhotoVersion(photo);
    const path = `${base}/api/public/vehicles/${slug}/photos/0?v=${version}&w=320`;
    const original = publicVehicleDto(fixture()).photos[0];
    const first = await fetch(path);
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe(
      'private, no-cache, max-age=0, must-revalidate',
    );
    expect(first.headers.get('x-photo-version')).toBe(version);
    const etag = first.headers.get('etag')!;
    const conditional = await fetch(path, { headers: { 'if-none-match': etag } });
    expect(conditional.status).toBe(304);
    expect(mocks.db.vehicle.findFirst).toHaveBeenCalledTimes(2);
    expect(conditional.headers.get('cache-control')).toBe(
      'private, no-cache, max-age=0, must-revalidate',
    );
    const originalSize = await fetch(path.replace('&w=320', ''));
    expect(originalSize.headers.get('cache-control')).toBe(
      'private, no-cache, max-age=0, must-revalidate',
    );
    const changed = { ...fixture(), photos: [other, photo], publicPhotoPaths: [other, photo] };
    mocks.db.vehicle.findFirst.mockResolvedValue(changed);
    expect(publicVehicleDto(changed).photos[0]).not.toBe(original);
    const stale = await fetch(path);
    expect(stale.status).toBe(404);
    expect(stale.headers.get('cache-control')).toBe('no-store');
    const fresh = await fetch(`${base}${publicVehicleDto(changed).photos[0]}&w=320`);
    expect(fresh.status).toBe(200);
    expect(fresh.headers.get('x-photo-version')).toBe(publicPhotoVersion(other));
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    const revoked = await fetch(path, { headers: { 'if-none-match': etag } });
    expect(revoked.status).toBe(404);
    expect(revoked.headers.get('cache-control')).toBe('no-store');
  });
  it.each(['invalid', 'a'.repeat(63), 'A'.repeat(64), `${'a'.repeat(64)}&v=${'b'.repeat(64)}`])(
    'rejects malformed or repeated photo identity %s before reading pixels',
    async (version) => {
      expect(
        (await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=320&v=${version}`)).status,
      ).toBe(400);
      expect(mocks.download).not.toHaveBeenCalled();
    },
  );
  it('rejects arbitrary image dimensions and never exposes private paths', async () => {
    for (const size of ['1', '50000', '0320', '320&w=800'])
      expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/0?w=${size}`)).status).toBe(
        400,
      );
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it('checks fresh photo identities in one query, respects order and revocation without reading pixels', async () => {
    const other = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    mocks.db.vehicle.findFirst.mockResolvedValue({
      ...fixture(),
      photos: [other, photo],
      publicPhotoPaths: [photo, other],
    });
    const response = await fetch(`${base}/api/public/vehicles/${slug}/photos/access`);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      versions: [publicPhotoVersion(other), publicPhotoVersion(photo)],
    });
    expect(mocks.db.vehicle.findFirst).toHaveBeenCalledTimes(1);
    expect(mocks.download).not.toHaveBeenCalled();
    mocks.db.vehicle.findFirst.mockResolvedValue({
      ...fixture(),
      photos: [photo],
      publicPhotoPaths: [photo],
    });
    expect(await (await fetch(`${base}/api/public/vehicles/${slug}/photos/access`)).json()).toEqual(
      { versions: [publicPhotoVersion(photo)] },
    );
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/access`)).status).toBe(404);
  });
});

describe('explicit publication and stable unique slugs', () => {
  it('delivers the complete list across append, reorder and removal with an empty legacy subset', async () => {
    const next = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    const current = { ...fixture(), publicPhotoPaths: [] as string[] };
    mocks.db.vehicle.findUnique.mockImplementation(async () => current);
    mocks.db.vehicle.findFirst.mockImplementation(async () =>
      current.webPublished &&
      ['AVAILABLE', 'RESERVED'].includes(current.status) &&
      !current.sale &&
      !current.soldDate
        ? current
        : null,
    );
    mocks.db.vehicle.updateMany.mockImplementation(async ({ where, data }) => {
      if (JSON.stringify(where.photos.equals) !== JSON.stringify(current.photos))
        return { count: 0 };
      expect(data).not.toHaveProperty('webPublished');
      current.photos = data.photos.set;
      current.publicPhotoPaths = data.publicPhotoPaths.set;
      return { count: 1 };
    });
    const versions = async () =>
      (await (await fetch(`${base}/api/public/vehicles/${slug}/photos/access`)).json()).versions;
    expect(await versions()).toEqual([publicPhotoVersion(photo)]);
    await mutateVehiclePhotos(db, id, { type: 'append', path: next });
    // Even a stale/empty compatibility column cannot suppress an attached photo.
    current.publicPhotoPaths = [];
    expect(await versions()).toEqual([photo, next].map(publicPhotoVersion));
    expect(
      (await fetch(`${base}/api/public/vehicles/${slug}/photos/1?v=${publicPhotoVersion(next)}`))
        .status,
    ).toBe(200);
    await mutateVehiclePhotos(db, id, { type: 'reorder', photos: [next, photo] });
    expect(await versions()).toEqual([next, photo].map(publicPhotoVersion));
    const detail = await (await fetch(`${base}/api/public/vehicles/${slug}`)).json();
    expect(detail.photos).toEqual(
      [next, photo].map(
        (path, index) =>
          `/api/public/vehicles/${slug}/photos/${index}?v=${publicPhotoVersion(path)}`,
      ),
    );
    await mutateVehiclePhotos(db, id, { type: 'remove', path: photo });
    expect(await versions()).toEqual([publicPhotoVersion(next)]);
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/1`)).status).toBe(404);
    expect(
      (await fetch(`${base}/api/public/vehicles/${slug}/photos/0?v=${publicPhotoVersion(photo)}`))
        .status,
    ).toBe(404);
    current.webPublished = false;
    await mutateVehiclePhotos(db, id, { type: 'append', path: photo });
    expect(current.webPublished).toBe(false);
    expect((await fetch(`${base}/api/public/vehicles/${slug}/photos/access`)).status).toBe(404);
  });
  it('accepts omitted or stale legacy subsets but derives publication solely from current owned photos', async () => {
    const canonical = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
    mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), photos: [canonical, photo] });
    const { photoPaths: _legacy, ...payload } = publication;
    const input = webPublicationSchema.parse(payload);
    await setWebPublication(db, id, input, 'admin-id');
    expect(mocks.db.vehicle.update.mock.calls.at(-1)?.[0].data.publicPhotoPaths).toEqual([
      canonical,
      photo,
    ]);
    await setWebPublication(db, id, { ...input, photoPaths: ['other/ignored.jpg'] }, 'admin-id');
    expect(mocks.db.vehicle.update.mock.calls.at(-1)?.[0].data.publicPhotoPaths).toEqual([
      canonical,
      photo,
    ]);
  });
  it('normalizes accents and punctuation, distinguishes identical titles and never includes private identifiers', () => {
    expect(slug).toMatch(/^bmw-serie-1-2019-[a-f0-9]{12}$/);
    const other = makePublicSlug({ ...fixture(), id: 'clabcdefghijklmnopqrstuvx' });
    expect(other).not.toBe(slug);
    expect(makePublicSlug({ ...fixture(), brand: 'Citroën', model: 'C4 / ë-C4' })).toMatch(
      /^citroen-c4-e-c4-2019-/,
    );
    expect(slug).not.toContain(id);
    expect(slug).not.toMatch(/SECRET|private/);
  });
  it('requires an explicit complete public payload and rejects internal fields', () => {
    expect(webPublicationSchema.safeParse({ ...publication, description: null }).success).toBe(
      false,
    );
    expect(webPublicationSchema.safeParse({ ...publication, description: '  ' }).success).toBe(
      false,
    );
    expect(webPublicationSchema.safeParse({ ...publication, photoPaths: [] }).success).toBe(true);
    expect(webPublicationSchema.safeParse({ published: true }).success).toBe(false);
    expect(webPublicationSchema.safeParse({ ...publication, price: '0' }).success).toBe(false);
    expect(webPublicationSchema.safeParse({ ...publication, vin: 'SECRET' }).success).toBe(false);
    expect(
      webPublicationSchema.safeParse({ ...publication, publicSlug: 'chosen-by-client' }).success,
    ).toBe(false);
    expect(
      webPublicationSchema.safeParse({ ...publication, photoPaths: [photo, photo] }).success,
    ).toBe(true);
  });
  it('generates on first opt-in and uses the existing sale price and only publishes approved description/photos', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), publicSlug: null });
    expect(await setWebPublication(db, id, publication, 'admin-id')).toEqual({
      published: true,
      slug,
    });
    expect(mocks.db.vehicle.update.mock.calls[0]?.[0].data).toEqual({
      webPublished: true,
      publicSlug: slug,
      publicDescription: 'Approved',
      publicPhotoPaths: [photo],
      publicTransmission: 'MANUAL',
    });
    expect(mocks.db.activityLog.create).toHaveBeenCalled();
  });
  it.each([null, '15000.00'])('publishes on request with internal price %s', async (price) => {
    mocks.db.vehicle.findUnique.mockResolvedValue({
      ...fixture(),
      publicPriceOnRequest: false,
      salePrice: price === null ? null : new Prisma.Decimal(price),
    });
    await expect(setWebPublication(db, id, { ...publication, priceOnRequest: true }, 'admin-id'))
      .resolves.toMatchObject({ published: true });
    const update = mocks.db.vehicle.update.mock.calls.at(-1)?.[0].data;
    expect(update).toHaveProperty('publicPriceOnRequest', true);
    expect(update).not.toHaveProperty('salePrice');
    await expect(setWebPublication(db, id, publication, 'admin-id'))
      .resolves.toMatchObject({ published: true });
  });

  it('prepares legacy dimensions before entering the approval transaction', async () => {
    forgetPhotoVariants(photo);
    const manifest = {
      version: 1,
      encodingVersion: 2,
      sourceHash: 'a'.repeat(64),
      width: 1600,
      height: 900,
      variants: [],
    };
    const encoded = Buffer.from(JSON.stringify(manifest)).toString('base64');
    const sidecar = await sharp({
      create: { width: 1, height: 1, channels: 3, background: '#fff' },
    })
      .webp()
      .withXmp(`<anm:manifest>${encoded}</anm:manifest>`)
      .toBuffer();
    mocks.download.mockResolvedValue({
      data: new Blob([new Uint8Array(sidecar)], { type: 'image/webp' }),
      error: null,
    });
    mocks.db.vehiclePhotoDimensions.createMany.mockResolvedValue({ count: 1 });
    await setWebPublication(db, id, publication, 'admin-id');
    expect(mocks.db.vehiclePhotoDimensions.createMany).toHaveBeenCalledWith({
      data: [
        {
          version: publicPhotoVersion(photo),
          vehicleId: id,
          width: 1600,
          height: 900,
          sourceHash: manifest.sourceHash,
        },
      ],
      skipDuplicates: true,
    });
    expect(mocks.db.vehiclePhotoDimensions.createMany.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.db.$transaction.mock.invocationCallOrder[0]!,
    );
    expect(mocks.db.vehicle.update.mock.calls[0]?.[0].data.publicPhotoPaths).toEqual([photo]);
  });
  it('preserves the slug through title changes, unpublishing and republication', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValue({
      ...fixture(),
      brand: 'Changed',
      model: 'Title',
      year: 2026,
    });
    expect(await setWebPublication(db, id, publication, 'admin-id')).toEqual({
      published: true,
      slug,
    });
    await setWebPublication(db, id, { published: false }, 'admin-id');
    expect(mocks.db.vehicle.update.mock.calls[1]?.[0].data).toEqual({ webPublished: false });
    expect(await setWebPublication(db, id, publication, 'admin-id')).toEqual({
      published: true,
      slug,
    });
  });
  it('resolves a unique-index collision with a longer immutable ID hash', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), publicSlug: null });
    mocks.db.vehicle.update.mockRejectedValueOnce({
      code: 'P2002',
      meta: { target: ['publicSlug'] },
    });
    const result = await setWebPublication(db, id, publication, 'admin-id');
    expect(result.slug).toBe(makePublicSlug(fixture(), 16));
    expect(mocks.db.vehicle.update).toHaveBeenCalledTimes(2);
  });
  it('fails closed if every collision candidate is taken', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), publicSlug: null });
    mocks.db.vehicle.update.mockRejectedValue({ code: 'P2002', meta: { target: ['publicSlug'] } });
    await expect(setWebPublication(db, id, publication, 'admin-id')).rejects.toMatchObject({
      status: 409,
    });
    expect(mocks.db.vehicle.update).toHaveBeenCalledTimes(4);
  });
  it('re-reads the winning slug after a concurrent first publication', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValueOnce({ ...fixture(), publicSlug: null });
    mocks.db.vehicle.update.mockRejectedValueOnce({ code: 'P2034' });
    const result = await setWebPublication(db, id, publication, 'admin-id');
    expect(result.slug).toBe(slug);
    expect(mocks.db.$transaction).toHaveBeenCalledTimes(2);
    expect(mocks.db.$transaction.mock.calls[0]?.[1]).toEqual({ isolationLevel: 'Serializable' });
  });
  it.each(['SOLD', 'DELIVERED', 'DOCS_PENDING', 'DRAFT'])(
    'cannot publish invalid CRM state %s',
    async (status) => {
      mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), status });
      await expect(setWebPublication(db, id, publication, 'admin-id')).rejects.toMatchObject({
        status: 409,
      });
      expect(mocks.db.vehicle.update).not.toHaveBeenCalled();
    },
  );
  it('cannot publish a sold record or a photo from another vehicle', async () => {
    mocks.db.vehicle.findUnique.mockResolvedValue({ ...fixture(), sale: { id: 'sale' } });
    await expect(setWebPublication(db, id, publication, 'admin-id')).rejects.toMatchObject({
      status: 409,
    });
    mocks.db.vehicle.findUnique.mockResolvedValue({
      ...fixture(),
      photos: [`other/${photo.split('/')[1]}`],
    });
    await expect(
      setWebPublication(
        db,
        id,
        { ...publication, photoPaths: [`other/${photo.split('/')[1]}`] },
        'admin-id',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(mocks.db.vehicle.update).not.toHaveBeenCalled();
  });
  it('prepares an additive migration with private defaults and a unique slug, never publishes existing stock', () => {
    const sql = readFileSync(
      new URL(
        '../../../prisma/migrations/20260919230000_add_public_vehicle_catalog/migration.sql',
        import.meta.url,
      ),
      'utf8',
    );
    expect(sql).toContain('"webPublished" BOOLEAN NOT NULL DEFAULT false');
    expect(sql).toContain('CREATE UNIQUE INDEX "Vehicle_publicSlug_key"');
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE|DROP|TRUNCATE)\b/);
  });
});

describe('nearest-price recommendations', () => {
  const candidate = (suffix: string, price: string | null) => ({
    ...fixture(),
    id: 'candidate-' + suffix,
    publicSlug: 'car-' + suffix.padStart(12, 'a'),
    salePrice: price === null ? null : new Prisma.Decimal(price),
    publicPhotoPaths: [],
  });
  it('ranks both sides of the price, excludes current and duplicates, and enforces eligibility', async () => {
    mocks.db.vehicle.findMany
      .mockResolvedValueOnce([candidate('1', '21800.25'), candidate('2', '20000'), fixture()])
      .mockResolvedValueOnce([
        candidate('3', '22000.25'),
        candidate('1', '21800.25'),
        candidate('4', '23000'),
      ]);
    const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
    expect(response.status).toBe(200);
    expect((await response.json()).map((v: { price: string }) => v.price)).toEqual([
      '21800.25',
      '22000.25',
      '23000.00',
      '20000.00',
    ]);
    for (const [query] of mocks.db.vehicle.findMany.mock.calls)
      expect(query.where).toMatchObject({
        webPublished: true,
        publicSlug: { not: null },
        status: { in: ['AVAILABLE', 'RESERVED'] },
        soldDate: null,
        sale: { is: null },
        id: { not: id },
      });
  });
  it('takes five from each price side before selecting the nearest five across the full eligible stock', async () => {
    mocks.db.vehicle.findMany
      .mockResolvedValueOnce([
        candidate('1', '21800'),
        candidate('2', '21700'),
        candidate('3', '21600'),
        candidate('4', '21500'),
        candidate('5', '21400'),
      ])
      .mockResolvedValueOnce([
        candidate('6', '22000'),
        candidate('7', '22100'),
        candidate('8', '22200'),
        candidate('9', '22300'),
        candidate('10', '22400'),
      ]);
    const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
    const rows = await response.json();
    expect(rows.map((v: { price: string }) => v.price)).toEqual([
      '22000.00',
      '21800.00',
      '22100.00',
      '21700.00',
      '22200.00',
    ]);
    expect(rows).toHaveLength(5);
    for (const [query] of mocks.db.vehicle.findMany.mock.calls) expect(query.take).toBe(5);
  });
  it.each([false, true])('suggests available alternatives for a missing or hidden price (hidden: %s)', async (hidden) => {
    const source = {
      ...fixture(),
      publicPriceOnRequest: hidden,
      salePrice: hidden ? new Prisma.Decimal(999999) : null,
      publicSpecifications: { powerHp: 180 },
    };
    const alternatives = [
      { ...candidate('1', '999998'), brand: 'Ford', year: 2019 },
      { ...candidate('2', '999997'), model: 'Two', year: 2017, publicSpecifications: { powerHp: 160 } },
      { ...candidate('3', '5000'), model: 'Three', year: 2013, publicSpecifications: { powerHp: 181 } },
      { ...candidate('4', '444444'), publicPriceOnRequest: true, model: 'série  1', year: 2000 },
      { ...candidate('5', '4000'), brand: 'Ford', year: 2018, fuel: 'GASOLINE' },
      { ...candidate('6', '3000'), brand: 'Ford', year: 2020 },
    ];
    mocks.db.vehicle.findFirst.mockResolvedValue(source);
    mocks.db.vehicle.findMany
      .mockResolvedValueOnce([source, ...alternatives, alternatives[2]])
      .mockResolvedValueOnce(alternatives);
    const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
    const rows = await response.json();
    expect(rows.map((v: { slug: string }) => v.slug)).toEqual(
      [4, 3, 2, 1, 6].map((n) => alternatives[n - 1]!.publicSlug),
    );
    expect(rows[0].price).toBeNull();
    expect(JSON.stringify(rows)).not.toMatch(/444444|999999|SECRET|purchasePrice|publicPriceOnRequest/);
    const [rank, cards] = mocks.db.vehicle.findMany.mock.calls;
    expect(rank![0].select).not.toHaveProperty('salePrice');
    expect(cards![0].where.publicSlug.in).toHaveLength(5);
    for (const [query] of mocks.db.vehicle.findMany.mock.calls) {
      expect(query.where).toMatchObject({
        webPublished: true,
        status: 'AVAILABLE',
        soldDate: null,
        sale: { is: null },
        id: { not: id },
      });
    }
  });
  it.each(['0', '-1', 'NaN'])(
    'omits suggestions for invalid source price %s',
    async (price) => {
      mocks.db.vehicle.findFirst.mockResolvedValue(candidate('1', price));
      const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
      expect(await response.json()).toEqual([]);
      expect(mocks.db.vehicle.findMany).not.toHaveBeenCalled();
    },
  );
  it('rejects invalid candidate prices', async () => {
    mocks.db.vehicle.findMany
      .mockResolvedValueOnce([candidate('1', null), candidate('2', '0'), candidate('3', '-1')])
      .mockResolvedValueOnce([candidate('4', 'NaN'), candidate('5', '22000')]);
    const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
    expect((await response.json()).map((v: { price: string }) => v.price)).toEqual(['22000.00']);
  });
  it('returns 404 for a non-public source', async () => {
    mocks.db.vehicle.findFirst.mockResolvedValue(null);
    const response = await fetch(base + '/api/public/vehicles/' + slug + '/related');
    expect(response.status).toBe(404);
    expect(mocks.db.vehicle.findMany).not.toHaveBeenCalled();
  });
});

describe('confirmed public specifications boundary', () => {
  it('persists optional specifications through the publication write path', async () => {
    const input = webPublicationSchema.parse({
      ...publication,
      specifications: {
        version: '  1.6 TDI S-line  ',
        powerHp: 110,
        seats: 7,
        equipment: ['Bluetooth'],
      },
    });
    await setWebPublication(mocks.db as unknown as PrismaClient, id, input, null);
    expect(mocks.db.vehicle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          publicSpecifications: {
            version: '1.6 TDI S-line',
            powerHp: 110,
            seats: 7,
            equipment: ['Bluetooth'],
          },
        }),
      }),
    );
  });
  it('rejects private or invalid specification keys at the boundary', () => {
    expect(
      webPublicationSchema.safeParse({ ...publication, specifications: { purchasePrice: 100 } })
        .success,
    ).toBe(false);
    expect(
      webPublicationSchema.safeParse({ ...publication, specifications: { powerHp: 0 } }).success,
    ).toBe(false);
  });
  it('returns approved specifications in the public DTO', async () => {
    mocks.db.vehicle.findFirst.mockResolvedValue({
      ...fixture(),
      publicSpecifications: { version: '1.6 TDI S-line', powerHp: 110, equipment: ['Bluetooth'] },
    });
    const response = await fetch(base + '/api/public/vehicles/' + slug);
    const result = await response.json();
    expect(result.specifications).toEqual({
      version: '1.6 TDI S-line',
      powerHp: 110,
      equipment: ['Bluetooth'],
    });
    expect(JSON.stringify(result)).not.toMatch(/SECRET|PRIVATE/);
  });
});
