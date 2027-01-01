import type { Prisma, PrismaClient } from '@prisma/client';
import { Decimal } from 'decimal.js';
import { publicSpecificationsSchema } from '@anm/types';
import { z } from 'zod';
import { vehiclePrincipalPath } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import { eligibleCampaign, readCampaigns, type SavedCampaign } from './campaignPricing.js';
import { signedThumbnails } from './storage.js';
import { logger } from '../../logger.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
export const comparisonIds = z
  .union([id.transform((item) => [item]), z.array(id).min(1).max(4)])
  .refine((ids) => ids.length === new Set(ids).size);

const selection = {
  id: true,
  brand: true,
  model: true,
  year: true,
  mileage: true,
  fuel: true,
  publicTransmission: true,
  publicSpecifications: true,
  photos: true,
  status: true,
  webPublished: true,
  publicSlug: true,
  publicPriceOnRequest: true,
  salePrice: true,
} satisfies Prisma.VehicleSelect;
type Entry = Prisma.VehicleGetPayload<{ select: typeof selection }>;

// A closed projection for a customer looking at an employee's screen. Never pass
// through the general list/detail DTO or expose reservations and internal notes.
export function commercialVehicle(row: Entry, campaigns: SavedCampaign[], now: number) {
  const hasPrice = !row.publicPriceOnRequest && row.salePrice?.gt(0);
  const campaign =
    row.webPublished && row.publicSlug ? eligibleCampaign(row, campaigns, now) : undefined;
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    year: row.year,
    mileage: row.mileage,
    fuel: row.fuel,
    transmission: row.publicTransmission,
    specifications: publicSpecificationsSchema.safeParse(row.publicSpecifications).data ?? null,
    status: row.status,
    price: hasPrice ? (campaign?.price ?? row.salePrice!.toFixed(2)) : null,
    validUntil: campaign?.endsAt ?? null,
    priceOnRequest: row.publicPriceOnRequest,
  };
}

export async function vehicleComparison(db: PrismaClient, ids: string[]) {
  // Select all cars and the effective promotions from one snapshot. A car
  // leaving stock invalidates the selection instead of shifting its columns.
  const [vehicles, campaigns] = await db.$transaction(
    async (tx) =>
      Promise.all([
        tx.vehicle.findMany({
          where: {
            id: { in: ids },
            status: { in: ['AVAILABLE', 'RESERVED'] },
            soldDate: null,
            sale: { is: null },
          },
          select: selection,
        }),
        readCampaigns(tx),
      ]),
    { isolationLevel: 'RepeatableRead' },
  );
  if (vehicles.length !== ids.length) return null;
  const paths = vehicles
    .map(vehiclePrincipalPath)
    .filter((value): value is string => Boolean(value));
  let media: Awaited<ReturnType<typeof signedThumbnails>> | undefined;
  if (paths.length) {
    try {
      media = await signedThumbnails(paths);
    } catch {
      logger.warn('Stock comparison images are unavailable');
    }
  }
  const now = Date.now();
  return ids.map((id) => {
    const row = vehicles.find((item) => item.id === id)!;
    const photo = vehiclePrincipalPath(row);
    return {
      ...commercialVehicle(row, campaigns.items, now),
      thumbnailUrl: photo
        ? (media?.thumbnails.get(photo) ?? media?.originals.get(photo) ?? null)
        : null,
      thumbnailOriginalUrl: photo ? (media?.originals.get(photo) ?? null) : null,
    };
  });
}
// Cached list pages are shared only within an actor, but offers can expire or
// change without a Vehicle update. Read them after resolving the stock cache.
export async function catalogueOffers<
  T extends Pick<
    Entry,
    'id' | 'status' | 'webPublished' | 'publicSlug' | 'publicPriceOnRequest'
  > & { salePrice: string | null; soldDate: Date | string | null; sale: unknown },
>(db: PrismaClient, items: T[]) {
  const listed = (v: T) =>
    v.webPublished &&
    v.publicSlug &&
    !v.sale &&
    !v.soldDate &&
    v.status === 'AVAILABLE' &&
    !v.publicPriceOnRequest;
  if (!items.some(listed)) return items;
  const campaigns = await readCampaigns(db).catch(() => null);
  if (!campaigns) {
    // Internal records still need to open if campaign data is temporarily
    // unavailable. Do not mask an unverified base price as the current offer.
    logger.warn('Stock pricing details are unavailable');
    return items.map((item) => (listed(item) ? { ...item, basePriceOnly: true } : item));
  }
  const now = Date.now();
  return items.map((v) => {
    if (!listed(v) || !v.salePrice) return v;
    const offer = eligibleCampaign(
      { ...v, salePrice: new Decimal(v.salePrice) },
      campaigns.items,
      now,
    );
    return offer ? { ...v, offer: { price: offer.price, validUntil: offer.endsAt } } : v;
  });
}
