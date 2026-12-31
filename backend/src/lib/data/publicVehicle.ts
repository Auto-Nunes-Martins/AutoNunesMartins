import { publicCatalogRead } from './publicReadLane.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { publicSpecificationsSchema, galleryFramingSchema } from '@anm/types';
import { orderedPublicPhotos } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import {
  savedSocialPhotoPosition,
  socialPhotoPosition,
  socialPhotoVersion,
} from '../server/socialPhotoIdentity.js';
import { isApprovedPhotoPath, type PublicVehicleQuery } from '../domain/publicVehicle.js';
import {
  currentCampaign,
  eligibleCampaign,
  campaignComparisonPrice,
  readCampaigns,
  type SavedCampaign,
} from './campaignPricing.js';

// Never reuse the CRM's Vehicle select, filter builder, or serializer here.
export const publicVehicleSelect = {
  id: true,
  brand: true,
  model: true,
  year: true,
  fuel: true,
  mileage: true,
  status: true,
  webPublished: true,
  publicSlug: true,
  salePrice: true,
  publicPriceOnRequest: true,
  publicDescription: true,
  publicTransmission: true,
  publicSpecifications: true,
  photos: true,
  galleryFraming: true,
} satisfies Prisma.VehicleSelect;
type PublicRow = Prisma.VehicleGetPayload<{ select: typeof publicVehicleSelect }>;

export function publicVehicleWhere(query?: PublicVehicleQuery): Prisma.VehicleWhereInput {
  const where: Prisma.VehicleWhereInput = {
    webPublished: true,
    publicSlug: { not: null },
    status: { in: ['AVAILABLE', 'RESERVED'] },
    soldDate: null,
    sale: { is: null },
  };
  if (!query) return where;
  if (query.marca) where.brand = { equals: query.marca, mode: 'insensitive' };
  if (query.modelo) where.model = { equals: query.modelo, mode: 'insensitive' };
  if (query.combustivel) where.fuel = query.combustivel;
  if (query.transmissao) where.publicTransmission = query.transmissao;
  if (query.ano_min !== undefined || query.ano_max !== undefined) {
    where.year = { gte: query.ano_min, lte: query.ano_max };
  }
  if (query.km_min !== undefined || query.km_max !== undefined) {
    where.mileage = { gte: query.km_min, lte: query.km_max };
  }
  if (query.preco_min !== undefined || query.preco_max !== undefined) {
    where.publicPriceOnRequest = false;
    where.salePrice = { gt: 0, gte: query.preco_min, lte: query.preco_max };
  }
  if (query.q) {
    // PostgreSQL LIKE treats %/_ as wildcards; public search treats them literally.
    const q = query.q.replace(/[\\%_]/g, '\\$&');
    where.OR = [
      { brand: { contains: q, mode: 'insensitive' } },
      { model: { contains: q, mode: 'insensitive' } },
      { publicDescription: { contains: q, mode: 'insensitive' } },
    ];
  }
  return where;
}

export function publicVehicleOrder(
  order: PublicVehicleQuery['ordem'],
): Prisma.VehicleOrderByWithRelationInput[] {
  // Homepage and catalog share stock-arrival order. Dates stay outside the public DTO.
  if (order === 'relevancia' || order === 'desconto_desc')
    return [{ acquisitionDate: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }];
  const orders: Record<
    Exclude<typeof order, 'relevancia' | 'desconto_desc'>,
    Prisma.VehicleOrderByWithRelationInput
  > = {
    preco_asc: { salePrice: { sort: 'asc', nulls: 'last' } },
    preco_desc: { salePrice: { sort: 'desc', nulls: 'last' } },
    ano: { year: 'desc' },
    km: { mileage: { sort: 'asc', nulls: 'last' } },
  };
  return [orders[order], { id: 'asc' }];
}

export function approvedPaths(row: Pick<PublicRow, 'id' | 'photos'>): string[] {
  return orderedPublicPhotos(row.photos)
    .filter((path) => isApprovedPhotoPath(row.id, path))
    .slice(0, 20);
}

/** Explicit JSON allowlist, even if a future query accidentally over-selects. */
export function publicVehicleDto(row: PublicRow, promotion?: SavedCampaign) {
  const basePrice = row.publicPriceOnRequest ? null : row.salePrice;
  const publicPromotion = row.publicPriceOnRequest ? undefined : promotion;
  const referencePrice = campaignComparisonPrice(basePrice, publicPromotion);
  const framing = galleryFramingSchema.safeParse(row.galleryFraming).data ?? {};
  const paths = approvedPaths(row);
  const positions = paths.map((path) => framing[path] ?? null);
  const cover = paths[0];
  if (
    !row.webPublished ||
    !row.publicSlug ||
    (basePrice !== null && !basePrice.gt(0)) ||
    (row.status !== 'AVAILABLE' && row.status !== 'RESERVED')
  ) {
    throw new Error('Invalid public vehicle projection');
  }
  return {
    slug: row.publicSlug,
    ...(cover
      ? { socialPhotoVersion: socialPhotoVersion(cover, socialPhotoPosition(framing[cover])) }
      : {}),
    ...(positions.some(Boolean) ? { galleryFraming: positions } : {}),
    brand: row.brand,
    model: row.model,
    year: row.year,
    fuel: row.fuel,
    mileage: row.mileage,
    price: publicPromotion?.price ?? basePrice?.toFixed(2) ?? null,
    ...(publicPromotion?.applied && !referencePrice ? { priceValidUntil: publicPromotion.endsAt } : {}),
    ...(publicPromotion && referencePrice
      ? {
          promotion: {
            referencePrice,
            startsAt: publicPromotion.startsAt,
            endsAt: publicPromotion.endsAt,
          },
        }
      : {}),
    currency: 'EUR' as const,
    description: row.publicDescription,
    transmission: row.publicTransmission,
    specifications: publicSpecificationsSchema.safeParse(row.publicSpecifications ?? {}).data ?? {},
    availability: row.status,
    // Immutable upload identities invalidate browser cache after replacement/reorder.
    // Storage paths/tokens stay private; every request reaching the server checks approval.
    photos: paths.map(
      (path, index) =>
        `/api/public/vehicles/${row.publicSlug}/photos/${index}?v=${publicPhotoVersion(path)}`,
    ),
  };
}

async function activePrices(tx: Prisma.TransactionClient, now: number) {
  const { items } = await readCampaigns(tx);
  const live = items.filter((item) => currentCampaign(item, now));
  if (!live.length) return new Map<string, SavedCampaign>();
  const rows = await tx.vehicle.findMany({
    where: {
      ...publicVehicleWhere(),
      status: 'AVAILABLE',
      publicPriceOnRequest: false,
      id: { in: live.map(({ vehicleId }) => vehicleId) },
    },
    select: { id: true, status: true, salePrice: true },
  });
  const prices = new Map<string, SavedCampaign>();
  for (const item of live) {
    const row = rows.find(({ id }) => id === item.vehicleId);
    const promotion = row && eligibleCampaign(row, live, now);
    if (promotion) prices.set(item.vehicleId, promotion);
  }
  return prices;
}

type CampaignPrices = Awaited<ReturnType<typeof activePrices>>;

function pricedWhere(query: PublicVehicleQuery, prices: CampaignPrices): Prisma.VehicleWhereInput {
  const where = publicVehicleWhere(query);
  if (!prices.size || !where.salePrice) return where;
  const base = where.salePrice;
  delete where.salePrice;
  const ids = [...prices]
    .filter(
      ([, { price }]) =>
        Number(price) >= (query.preco_min ?? 0) && Number(price) <= (query.preco_max ?? Infinity),
    )
    .map(([id]) => id);
  where.AND = [
    { OR: [{ id: { notIn: [...prices.keys()] }, salePrice: base }, { id: { in: ids } }] },
  ];
  return where;
}

function priceFor(row: PublicRow, prices: CampaignPrices) {
  if (row.publicPriceOnRequest) return null;
  const campaign = prices.get(row.id);
  return campaign ? new Prisma.Decimal(campaign.price) : row.salePrice;
}

async function pricedPage(
  tx: Prisma.TransactionClient,
  query: PublicVehicleQuery,
  prices: CampaignPrices,
  where: Prisma.VehicleWhereInput,
  skip: number,
  take: number,
) {
  const orderBy = publicVehicleOrder(query.ordem);
  if (query.ordem === 'desconto_desc' && prices.size) {
    // Only the bounded campaign set is sorted in memory. Ordinary stock keeps its
    // stable arrival order, with its page offset adjusted by matching promotions.
    const promoted = await tx.vehicle.findMany({
      where: { ...where, id: { in: [...prices.keys()] } },
      select: publicVehicleSelect,
    });
    const sorted = [...promoted].sort((a, b) => {
      const savingA = a.salePrice!.minus(prices.get(a.id)!.price);
      const savingB = b.salePrice!.minus(prices.get(b.id)!.price);
      return savingB.comparedTo(savingA) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    const page = sorted.slice(skip, skip + take);
    if (page.length === take) return page;
    const ordinary = await tx.vehicle.findMany({
      where: { ...where, id: { notIn: [...prices.keys()] } },
      select: publicVehicleSelect,
      orderBy,
      skip: Math.max(0, skip - promoted.length),
      take: take - page.length,
    });
    return [...page, ...ordinary];
  }
  if (!prices.size || (query.ordem !== 'preco_asc' && query.ordem !== 'preco_desc')) {
    return tx.vehicle.findMany({
      where,
      select: publicVehicleSelect,
      orderBy,
      skip,
      take,
    });
  }
  // At most four insertions can move the boundary of the regular price page.
  const baseSkip = Math.max(0, skip - prices.size);
  const [base, promoted] = await Promise.all([
    tx.vehicle.findMany({
      where: { ...where, id: { notIn: [...prices.keys()] } },
      select: publicVehicleSelect,
      orderBy,
      skip: baseSkip,
      take: take + prices.size,
    }),
    tx.vehicle.findMany({
      where: { ...where, id: { in: [...prices.keys()] } },
      select: publicVehicleSelect,
    }),
  ]);
  const direction = query.ordem === 'preco_asc' ? 1 : -1;
  return [...base, ...promoted]
    .sort((a, b) => {
      const left = priceFor(a, prices),
        right = priceFor(b, prices);
      const byPrice =
        left && right ? direction * left.comparedTo(right) : left ? -1 : right ? 1 : 0;
      return byPrice || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    })
    .slice(skip - baseSkip, skip - baseSkip + take);
}

async function publicPage(
  tx: Prisma.TransactionClient,
  query: PublicVehicleQuery,
  prices: CampaignPrices,
  where: Prisma.VehicleWhereInput,
) {
  const skip = (query.pagina - 1) * query.pageSize;
  const take = query.pageSize;
  const priceOrder = query.ordem === 'preco_asc' || query.ordem === 'preco_desc';
  if (!priceOrder || where.publicPriceOnRequest === false) {
    return pricedPage(tx, query, prices, where, skip, take);
  }

  // A hidden price must not affect ordering, even across page boundaries.
  const known = { ...where, publicPriceOnRequest: false, salePrice: { not: null } };
  const knownCount = await tx.vehicle.count({ where: known });
  const priced = skip < knownCount ? await pricedPage(tx, query, prices, known, skip, take) : [];
  if (priced.length === take) return priced;
  const onRequest = await tx.vehicle.findMany({
    where: { ...where, AND: [{ OR: [{ publicPriceOnRequest: true }, { salePrice: null }] }] },
    select: publicVehicleSelect,
    orderBy: { id: 'asc' },
    skip: Math.max(0, skip - knownCount),
    take: take - priced.length,
  });
  return [...priced, ...onRequest];
}

async function effectivePriceRange(
  tx: Prisma.TransactionClient,
  where: Prisma.VehicleWhereInput,
  prices: CampaignPrices,
) {
  const [base, matching] = await Promise.all([
    tx.vehicle.aggregate({
      where: { ...where, publicPriceOnRequest: false, id: { notIn: [...prices.keys()] } },
      _min: { salePrice: true },
      _max: { salePrice: true },
    }),
    prices.size
      ? tx.vehicle.findMany({
          where: { ...where, publicPriceOnRequest: false, id: { in: [...prices.keys()] } },
          select: { id: true },
        })
      : [],
  ]);
  const values = matching.map(({ id }) => Number(prices.get(id)!.price));
  return {
    min: values.length
      ? Math.min(...values, base._min.salePrice?.toNumber() ?? Infinity).toFixed(2)
      : (base._min.salePrice?.toFixed(2) ?? null),
    max: values.length
      ? Math.max(...values, base._max.salePrice?.toNumber() ?? -Infinity).toFixed(2)
      : (base._max.salePrice?.toFixed(2) ?? null),
  };
}

/** Brand navigation counts only available, published vehicles, without pagination. */
export async function listAvailablePublicBrands(db: PrismaClient) {
  const brands = await db.vehicle.groupBy({
    by: ['brand'],
    where: { ...publicVehicleWhere(), status: 'AVAILABLE' },
    _count: { _all: true },
    orderBy: { brand: 'asc' },
  });
  return brands.map((brand) => ({ value: brand.brand, count: brand._count._all }));
}

export async function listPublicVehicles(db: PrismaClient, query: PublicVehicleQuery) {
  return db.$transaction(
    async (tx) => {
      const prices = await activePrices(tx, Date.now());
      const where = pricedWhere(query, prices);
      const [rows, total, brands, models, fuels, transmissions, ranges, priceRange] =
        await Promise.all([
          publicPage(tx, query, prices, where),
          tx.vehicle.count({ where }),
          tx.vehicle.groupBy({
            by: ['brand'],
            where: pricedWhere({ ...query, marca: undefined, modelo: undefined }, prices),
            _count: { _all: true },
            orderBy: { brand: 'asc' },
            take: 100,
          }),
          tx.vehicle.groupBy({
            by: ['brand', 'model'],
            where: pricedWhere({ ...query, modelo: undefined }, prices),
            _count: { _all: true },
            orderBy: [{ brand: 'asc' }, { model: 'asc' }],
            take: 100,
          }),
          tx.vehicle.groupBy({
            by: ['fuel'],
            where: pricedWhere({ ...query, combustivel: undefined }, prices),
            _count: { _all: true },
            orderBy: { fuel: 'asc' },
          }),
          tx.vehicle.groupBy({
            by: ['publicTransmission'],
            where: pricedWhere({ ...query, transmissao: undefined }, prices),
            _count: { _all: true },
            orderBy: { publicTransmission: 'asc' },
          }),
          tx.vehicle.aggregate({
            where,
            _min: { year: true, mileage: true },
            _max: { year: true, mileage: true },
          }),
          effectivePriceRange(tx, where, prices),
        ]);
      return {
        items: rows.map((row) => publicVehicleDto(row, prices.get(row.id))),
        total,
        page: query.pagina,
        pageSize: query.pageSize,
        totalPages: Math.ceil(total / query.pageSize),
        facets: {
          brands: brands.map((v) => ({ value: v.brand, count: v._count._all })),
          models: models.map((v) => ({ brand: v.brand, value: v.model, count: v._count._all })),
          fuels: fuels.map((v) => ({ value: v.fuel, count: v._count._all })),
          transmissions: transmissions
            .filter((v) => v.publicTransmission !== null)
            .map((v) => ({ value: v.publicTransmission, count: v._count._all })),
          year: { min: ranges._min.year, max: ranges._max.year },
          mileage: { min: ranges._min.mileage, max: ranges._max.mileage },
          price: priceRange,
        },
      };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

export async function getPublicVehicle(
  db: PrismaClient,
  slug: string,
  preparePhotos?: (paths: string[]) => void,
) {
  const row = await db.vehicle.findFirst({
    where: { ...publicVehicleWhere(), publicSlug: slug },
    select: publicVehicleSelect,
  });
  if (!row) return null;
  const { items } = await readCampaigns(db);
  const vehicle = publicVehicleDto(row, eligibleCampaign(row, items, Date.now()));
  // Reuse this live public query; never expose private paths in the DTO and
  // never cache its authorization. Warming is optional and cannot fail the page.
  try {
    preparePhotos?.(approvedPaths(row));
  } catch {
    /* Best-effort pixels only. */
  }
  return vehicle;
}

/** The nearest five must be among the nearest five on either side of the price. */
export async function relatedPublicVehicles(db: PrismaClient, slug: string) {
  return db.$transaction(
    async (tx) => {
      const current = await tx.vehicle.findFirst({
        where: { ...publicVehicleWhere(), publicSlug: slug },
        select: publicVehicleSelect,
      });
      if (!current) return null;
      const prices = await activePrices(tx, Date.now());
      const price = priceFor(current, prices);
      if (!price || !price.isFinite() || !price.gt(0)) return [];
      const where = {
        ...publicVehicleWhere(),
        publicPriceOnRequest: false,
        id: { not: current.id, ...(prices.size ? { notIn: [...prices.keys()] } : {}) },
      };
      const [below, above, promoted] = await Promise.all([
        tx.vehicle.findMany({
          where: { ...where, salePrice: { gt: 0, lte: price } },
          select: publicVehicleSelect,
          orderBy: [{ salePrice: 'desc' }, { publicSlug: 'asc' }],
          take: 5,
        }),
        tx.vehicle.findMany({
          where: { ...where, salePrice: { gt: price } },
          select: publicVehicleSelect,
          orderBy: [{ salePrice: 'asc' }, { publicSlug: 'asc' }],
          take: 5,
        }),
        prices.size
          ? tx.vehicle.findMany({
              where: { ...where, id: { not: current.id, in: [...prices.keys()] } },
              select: publicVehicleSelect,
            })
          : [],
      ]);
      return [
        ...new Map(
          [...below, ...above, ...promoted]
            .filter(
              (row) =>
                row.id !== current.id &&
                !row.publicPriceOnRequest &&
                row.salePrice?.isFinite() &&
                row.salePrice.gt(0),
            )
            .map((row) => [row.publicSlug, row]),
        ).values(),
      ]
        .sort(
          (a, b) =>
            priceFor(a, prices)!
              .minus(price)
              .abs()
              .comparedTo(priceFor(b, prices)!.minus(price).abs()) ||
            a.publicSlug!.localeCompare(b.publicSlug!),
        )
        .slice(0, 5)
        .map((row) => publicVehicleDto(row, prices.get(row.id)));
    },
    { isolationLevel: 'RepeatableRead' },
  );
}

// Combine distinct vehicles already waiting for a turn. Close each batch
// BEFORE its SQL starts. Only the existing same-slug in-flight sharing below
// survives that boundary. No timer, settled path cache or storage fetch here.
type PhotoBatch = { slugs: Set<string>; result: Promise<Map<string, string[]>> };
const queuedPhotos = new WeakMap<PrismaClient, PhotoBatch>();

async function readPhotoPaths(db: PrismaClient, slug: string) {
  if (process.env.VERCEL !== '1') {
    const row = await db.vehicle.findFirst({
      where: { ...publicVehicleWhere(), publicSlug: slug },
      select: { id: true, photos: true },
    });
    return row ? approvedPaths(row) : null;
  }

  let batch = queuedPhotos.get(db);
  if (!batch || batch.slugs.size >= 12) {
    const slugs = new Set<string>();
    const detach = () => {
      if (queuedPhotos.get(db)?.slugs === slugs) queuedPhotos.delete(db);
    };
    const result = publicCatalogRead(async () => {
      detach();
      const rows = await db.vehicle.findMany({
        where: { ...publicVehicleWhere(), publicSlug: { in: [...slugs] } },
        select: { id: true, photos: true, publicSlug: true },
      });
      const paths = new Map<string, string[]>();
      for (const row of rows) {
        if (row.publicSlug) paths.set(row.publicSlug, approvedPaths(row));
      }
      return paths;
    });
    // Admission may fail before the callback runs.
    batch = { slugs, result: result.finally(detach) };
    queuedPhotos.set(db, batch);
  }
  batch.slugs.add(slug);
  return (await batch.result).get(slug) ?? null;
}

const pendingPhotoAuthorizations = new WeakMap<
  PrismaClient,
  Map<string, Promise<string[] | null>>
>();
/** Share only a currently running query. Settled permissions are never cached.
 * Later requests (including another wave from the same gallery) query again.
 */
function currentPublicPhotoPaths(db: PrismaClient, slug: string): Promise<string[] | null> {
  let pending = pendingPhotoAuthorizations.get(db);
  if (!pending) {
    pending = new Map();
    pendingPhotoAuthorizations.set(db, pending);
  }
  const existing = pending.get(slug);
  if (existing) return existing;
  // Defer invocation so even a synchronous client failure runs cleanup after set().
  const request = Promise.resolve()
    .then(() => readPhotoPaths(db, slug))
    .finally(() => {
      pending.delete(slug);
    });
  pending.set(slug, request);
  return request;
}

export async function getPublicPhotoPath(db: PrismaClient, slug: string, index: number) {
  const paths = await currentPublicPhotoPaths(db, slug);
  return paths?.[index] ?? null;
}

/** Fresh approval and crop read even when rendered bytes are already cached. */
export async function getPublicSocialPhoto(db: PrismaClient, slug: string) {
  const row = await db.vehicle.findFirst({
    where: { ...publicVehicleWhere(), publicSlug: slug },
    select: { id: true, photos: true, galleryFraming: true },
  });
  const path = row && approvedPaths(row)[0];
  if (!path) return null;
  const position = savedSocialPhotoPosition(row.galleryFraming, path);
  return { path, position, version: socialPhotoVersion(path, position) };
}

export const publicPhotoVersion = (path: string) => createHash('sha256').update(path).digest('hex');
/** One fresh, bounded query for a comparison; no retained vehicle/permission snapshot. */
export async function getPublicSelection(db: PrismaClient, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.vehicle.findMany({
    where: { ...publicVehicleWhere(), publicSlug: { in: ids } },
    select: publicVehicleSelect,
  });
  const { items } = await readCampaigns(db);
  const now = Date.now();
  return ids.map((id) => {
    const row = rows.find((row) => row.publicSlug === id);
    return row
      ? {
          id,
          status: 200,
          vehicle: publicVehicleDto(row, eligibleCampaign(row, items, now)),
          photoVersions: approvedPaths(row).map(publicPhotoVersion),
        }
      : { id, status: 404, vehicle: null };
  });
}

export async function listPublicCampaignVehicles(db: PrismaClient) {
  return db.$transaction(
    async (tx) => {
      const prices = await activePrices(tx, Date.now());
      if (!prices.size) return [];
      const rows = await tx.vehicle.findMany({
        where: { ...publicVehicleWhere(), id: { in: [...prices.keys()] } },
        select: publicVehicleSelect,
      });
      return [...prices].flatMap(([id, promotion]) => {
        const row = rows.find((row) => row.id === id);
        return row ? [publicVehicleDto(row, promotion)] : [];
      });
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
/** Fresh permission snapshot for reusing already-downloaded public thumbnails, never Storage URLs. */
export async function getPublicPhotoVersions(db: PrismaClient, slug: string) {
  const paths = await currentPublicPhotoPaths(db, slug);
  return paths ? paths.map(publicPhotoVersion) : null;
}
