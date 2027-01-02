import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  campaignDayMs,
  campaignKey,
  appliedCampaign,
  currentCampaign,
  parseCampaigns,
  readCampaigns,
  type CampaignAddition,
  type CampaignInput,
  type SavedCampaign,
} from '../data/campaignPricing.js';
import { publicVehicleWhere } from '../data/publicVehicle.js';
import { recordCampaignChange } from './campaignActivity.js';

const campaignVehicle = {
  id: true,
  brand: true,
  model: true,
  year: true,
  licensePlate: true,
  salePrice: true,
} as const;

export class CampaignConflict extends Error {
  constructor(
    message: string,
    readonly vehicleId?: string,
    readonly field?: 'price' | 'days' | 'expired' | 'vehicle',
  ) {
    super(message);
  }
}

function checkRevision(expected: string | null, current: string | null) {
  if (expected !== current) {
    throw new CampaignConflict(
      'As campanhas foram alteradas por outra pessoa. Recarregue antes de guardar.',
    );
  }
}

function checkSalePrice(
  vehicleId: string,
  vehicle: { brand: string; model: string; salePrice: Prisma.Decimal | null } | undefined,
  price: string,
) {
  if (!vehicle?.salePrice?.gt(0)) {
    throw new CampaignConflict(
      'Uma das viaturas deixou de estar disponível no site. Reveja a seleção.',
      vehicleId,
      'vehicle',
    );
  }
  if (!(Number(price) > 0) || vehicle.salePrice.lte(price)) {
    throw new CampaignConflict(
      `${vehicle.brand} ${vehicle.model}: o preço promocional tem de ser positivo e inferior ao preço base.`,
      vehicleId,
      'price',
    );
  }
  return `${vehicle.brand} ${vehicle.model}`;
}

function newCampaign(
  item: CampaignAddition['item'],
  name: string,
  now: number,
  startsAt = now,
): SavedCampaign {
  const endsAt = startsAt + item.durationDays * campaignDayMs;
  if (endsAt <= now) {
    throw new CampaignConflict(
      `${name}: a duração indicada já terminou. Use Retirar para terminar a campanha.`,
      item.vehicleId,
      'days',
    );
  }
  return {
    vehicleId: item.vehicleId,
    price: item.price,
    durationDays: item.durationDays,
    applied: true,
    referencePrice: null,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(endsAt).toISOString(),
  };
}

async function updateCampaigns<T>(
  db: PrismaClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  try {
    return await db.$transaction(fn, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (['P2034', 'P2002'].includes((error as { code?: string }).code ?? '')) {
      throw new CampaignConflict(
        'As campanhas foram alteradas em simultâneo. Recarregue antes de guardar.',
      );
    }
    throw error;
  }
}

export async function readCampaignEditor(db: PrismaClient) {
  const [campaigns, vehicles] = await Promise.all([
    readCampaigns(db),
    db.vehicle.findMany({
      where: {
        ...publicVehicleWhere(),
        publicPriceOnRequest: false,
        status: 'AVAILABLE',
        salePrice: { gt: 0 },
      },
      select: {
        id: true,
        brand: true,
        model: true,
        year: true,
        licensePlate: true,
        salePrice: true,
      },
      orderBy: [{ brand: 'asc' }, { model: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const now = Date.now();
  return {
    revision: campaigns.revision,
    hasExpired: campaigns.items.some(
      (item) => appliedCampaign(item) && Date.parse(item.endsAt) <= now,
    ),
    items: campaigns.items.filter((item) => !appliedCampaign(item) || currentCampaign(item, now)),
    candidates: vehicles.map(({ salePrice, ...vehicle }) => ({
      ...vehicle,
      price: salePrice!.toFixed(2),
    })),
  };
}

export async function addCampaign(db: PrismaClient, input: CampaignAddition, actorId: string) {
  return updateCampaigns(db, async (tx) => {
    const setting = await tx.appSetting.findUnique({ where: { key: campaignKey } });
    const existing = parseCampaigns(setting?.value);
    checkRevision(input.revision, existing.revision);
    if (existing.items.some(({ vehicleId }) => vehicleId === input.item.vehicleId)) {
      throw new CampaignConflict('Esta viatura já está registada nas campanhas.');
    }
    if (existing.items.length >= 4) {
      throw new CampaignConflict('O limite de quatro campanhas guardadas foi atingido.');
    }
    const [candidate] = await tx.vehicle.findMany({
      where: {
        ...publicVehicleWhere(),
        publicPriceOnRequest: false,
        status: 'AVAILABLE',
        id: input.item.vehicleId,
      },
      select: campaignVehicle,
      take: 1,
    });
    const name = checkSalePrice(input.item.vehicleId, candidate, input.item.price);
    const now = Date.now();
    const campaign = newCampaign(input.item, name, now);
    const revision = randomUUID();
    const raw = setting?.value as Prisma.JsonObject | undefined;
    const value = {
      ...raw,
      revision,
      items: [...((raw?.items as Prisma.JsonArray | undefined) ?? []), campaign],
    };
    await tx.appSetting.upsert({
      where: { key: campaignKey },
      create: { key: campaignKey, value },
      update: { value },
    });
    await recordCampaignChange(tx, actorId, candidate!, undefined, campaign);
    return { revision };
  });
}

export async function saveCampaigns(db: PrismaClient, input: CampaignInput, actorId: string) {
  return updateCampaigns(db, async (tx) => {
    const setting = await tx.appSetting.findUnique({ where: { key: campaignKey } });
    const existing = parseCampaigns(setting?.value);
    checkRevision(input.revision, existing.revision);
    const vehicles = input.items.length
      ? await tx.vehicle.findMany({
          where: {
            ...publicVehicleWhere(),
            publicPriceOnRequest: false,
            status: 'AVAILABLE',
            id: { in: input.items.map((item) => item.vehicleId) },
          },
          select: campaignVehicle,
        })
      : [];
    // Recheck the clock after the database reads, as close as possible to the write.
    const now = Date.now();
    const items: SavedCampaign[] = [];
    for (const item of input.items) {
      const previous = existing.items.find(({ vehicleId }) => vehicleId === item.vehicleId);
      if (
        previous &&
        !appliedCampaign(previous) &&
        !item.recheck &&
        previous.price === item.price &&
        previous.durationDays === item.durationDays
      ) {
        items.push(previous);
        continue;
      }
      // Editors mark an existing row with recheck=false (unchanged) or true (edited).
      // A fresh start from the catalogue has no previous row to recheck.
      if (
        item.recheck !== undefined &&
        previous &&
        appliedCampaign(previous) &&
        Date.parse(previous.endsAt) <= now
      ) {
        throw new CampaignConflict(
          'A campanha terminou enquanto editava. Retire a viatura ou consulte os dados atuais.',
          item.vehicleId,
          'expired',
        );
      }
      const name = checkSalePrice(
        item.vehicleId,
        vehicles.find(({ id }) => id === item.vehicleId),
        item.price,
      );
      const ongoing = previous && appliedCampaign(previous) && currentCampaign(previous, now);
      const startsAt = ongoing ? Date.parse(previous.startsAt) : now;
      if (ongoing && previous.price === item.price) {
        const endsAt = Date.parse(previous.startsAt) + item.durationDays * campaignDayMs;
        if (endsAt <= now) {
          throw new CampaignConflict(
            `${name}: a duração indicada já terminou. Use Retirar para terminar a campanha.`,
            item.vehicleId,
            'days',
          );
        }
        items.push({
          ...previous,
          durationDays: item.durationDays,
          endsAt: new Date(endsAt).toISOString(),
        });
        continue;
      }
      items.push({ ...previous, ...newCampaign(item, name, now, startsAt) });
    }
    const revision = randomUUID();
    // Preserve old metadata without reading, extending or recalculating price history.
    const value = { ...(setting?.value as Prisma.JsonObject | undefined), revision, items };
    await tx.appSetting.upsert({
      where: { key: campaignKey },
      create: { key: campaignKey, value },
      update: { value },
    });
    const active = existing.items.filter(
      (item) => appliedCampaign(item) && currentCampaign(item, now),
    );
    const removed = active.filter(
      (prev) => !items.some((item) => item.vehicleId === prev.vehicleId),
    );
    if (removed.length) {
      // A sold vehicle can still be present in the saved list. Its sale already has an event.
      const unsold = await tx.vehicle.findMany({
        where: {
          id: { in: removed.map((item) => item.vehicleId) },
          status: { in: ['AVAILABLE', 'RESERVED'] },
          soldDate: null,
          sale: { is: null },
        },
        select: campaignVehicle,
      });
      for (const previous of removed) {
        const vehicle = unsold.find(({ id }) => id === previous.vehicleId);
        if (vehicle) await recordCampaignChange(tx, actorId, vehicle, previous, undefined);
      }
    }
    for (const item of items) {
      if (!appliedCampaign(item)) continue;
      const previous = active.find(({ vehicleId }) => vehicleId === item.vehicleId);
      const vehicle = vehicles.find(({ id }) => id === item.vehicleId);
      if (vehicle) await recordCampaignChange(tx, actorId, vehicle, previous, item);
    }
    return { revision };
  });
}
