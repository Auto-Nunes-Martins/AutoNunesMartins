import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  campaignAddition,
  campaignInput,
  eligibleCampaign,
  campaignComparisonPrice,
  parseCampaigns,
} from '../data/campaignPricing.js';
import {
  addCampaign,
  CampaignConflict,
  readCampaignEditor,
  saveCampaigns,
} from './vehicleCampaigns.js';

const car = {
  id: 'vehicle',
  brand: 'BMW',
  model: '320d',
  year: 2021,
  licensePlate: 'AA-01-AA',
  status: 'AVAILABLE',
  salePrice: new Prisma.Decimal(25000),
};
const offer = {
  vehicleId: car.id,
  price: '21900.00',
  durationDays: 7,
};

function fixture(hasHistory = true, initialValue?: unknown) {
  let value = initialValue;
  const tx = {
    vehicle: { findMany: vi.fn(async () => [car]) },
    appSetting: {
      findUnique: vi.fn(async () => (value === undefined ? null : { value })),
      upsert: vi.fn(async (args) => {
        value = args.update.value;
      }),
    },
    activityLog: {
      create: vi.fn(),
      findMany: vi.fn(async () =>
        hasHistory
          ? [
              {
                entityId: car.id,
                createdAt: new Date(),
                metadata: { publicPriceHistory: '25000.00' },
              },
              {
                entityId: car.id,
                createdAt: new Date(Date.now() - 31 * 86_400_000),
                metadata: { publicPriceHistory: '23900.00' },
              },
            ]
          : [],
      ),
    },
  };
  const $transaction = vi.fn(async (run: (client: typeof tx) => unknown, _options: unknown) =>
    run(tx),
  );
  return {
    db: { ...tx, $transaction } as unknown as PrismaClient,
    tx,
    $transaction,
    setting: () => parseCampaigns(value),
    storedValue: () => value,
  };
}

describe('public campaigns', () => {
  it.each(['25000.00', '128995.47'])(
    'refuses a campaign at or above the base price (%s) without writing',
    async (price) => {
      const { db, tx } = fixture(false);
      await expect(
        saveCampaigns(db, { revision: null, items: [{ ...offer, price }] }, 'admin'),
      ).rejects.toThrow(/inferior/);
      await expect(
        addCampaign(db, { revision: null, item: { ...offer, price } }, 'admin'),
      ).rejects.toThrow(/inferior/);
      expect(tx.appSetting.upsert).not.toHaveBeenCalled();
      expect(tx.activityLog.create).not.toHaveBeenCalled();
    },
  );
  it('persists reordered campaigns without restarting their timers or changing their prices', async () => {
    const { db, tx, setting } = fixture(false);
    tx.vehicle.findMany.mockResolvedValue([car, { ...car, id: 'second' }]);
    const second = { ...offer, vehicleId: 'second', price: '20000.00' };
    const { revision } = await saveCampaigns(
      db,
      { revision: null, items: [offer, second] },
      'admin',
    );
    const original = setting().items;
    await saveCampaigns(db, { revision, items: [second, offer] }, 'admin');
    expect(setting().items).toEqual([original[1], original[0]]);
    expect(tx.activityLog.create).toHaveBeenCalledTimes(2);
    expect(tx.activityLog.create.mock.calls.map(([event]) => event.data.entityId)).toEqual([
      car.id,
      'second',
    ]);
  });

  it('always compares 5000 then 4000 with the current base of 8450, never with a previous campaign', async () => {
    const { db, tx, setting } = fixture(false);
    const vehicle = { ...car, salePrice: new Prisma.Decimal('8450') };
    tx.vehicle.findMany.mockResolvedValue([vehicle]);
    const { revision } = await saveCampaigns(
      db,
      { revision: null, items: [{ ...offer, price: '5000.00' }] },
      'admin',
    );
    expect(campaignComparisonPrice(vehicle.salePrice, setting().items[0])).toBe('8450.00');
    await saveCampaigns(db, { revision, items: [{ ...offer, price: '4000.00' }] }, 'admin');
    const campaign = setting().items[0]!;
    expect(campaignComparisonPrice(vehicle.salePrice, campaign)).toBe('8450.00');
    expect(campaignComparisonPrice(new Prisma.Decimal('9000'), campaign)).toBe('9000.00');
    expect(campaignComparisonPrice(new Prisma.Decimal('4000'), campaign)).toBeNull();
    expect(
      campaignComparisonPrice(vehicle.salePrice, {
        ...campaign,
        applied: undefined,
        referencePrice: '5000.00',
      }),
    ).toBe('8450.00');
    expect(setting().recent).toEqual([]);
  });

  it('preserves legacy metadata without accumulating or using history when an offer changes', async () => {
    const revision = randomUUID();
    const recent = [
      { vehicleId: car.id, price: '1000.00', endedAt: new Date().toISOString(), note: 'preserve' },
    ];
    const previous = {
      ...offer,
      referencePrice: '23000.00',
      evidence: 'Legacy record',
      startsAt: new Date(Date.now() - 1000).toISOString(),
      endsAt: new Date(Date.now() + 86400000).toISOString(),
    };
    const { db, storedValue } = fixture(false, {
      revision,
      items: [previous],
      recent,
      metadata: { preserve: true },
    });
    await saveCampaigns(db, { revision, items: [{ ...offer, price: '20000.00' }] }, 'admin');
    expect(storedValue()).toMatchObject({ recent, metadata: { preserve: true } });
  });
  it('accepts an empty campaign and rejects duplicates, excess rows and supplied reference prices', () => {
    expect(campaignInput.safeParse({ revision: null, items: [] }).success).toBe(true);
    for (const items of [
      [offer, offer],
      Array.from({ length: 5 }, (_, i) => ({ ...offer, vehicleId: String(i) })),
      [{ ...offer, referencePrice: '26000.00' }],
    ]) {
      expect(campaignInput.safeParse({ revision: null, items }).success).toBe(false);
    }
  });
  it('applies a temporary selling price, keeps the original, and stops on expiry or removal', async () => {
    const { db, tx, setting, $transaction } = fixture();
    const { revision } = await saveCampaigns(db, { revision: null, items: [offer] }, 'admin');
    const item = setting().items[0]!;
    expect(Date.parse(item.endsAt) - Date.parse(item.startsAt)).toBe(7 * 86_400_000);
    expect(eligibleCampaign(car, setting().items, Date.parse(item.startsAt))).toMatchObject({
      price: offer.price,
      applied: true,
      referencePrice: null,
    });
    expect(eligibleCampaign(car, setting().items, Date.parse(item.endsAt))).toBeUndefined();
    expect(
      eligibleCampaign({ ...car, status: 'RESERVED' }, setting().items, Date.parse(item.startsAt)),
    ).toBeUndefined();
    expect((await readCampaignEditor(db)).candidates[0]?.price).toBe('25000.00');
    expect($transaction.mock.calls[0]?.[1]).toEqual({ isolationLevel: 'Serializable' });
    await expect(saveCampaigns(db, { revision: null, items: [] }, 'admin')).rejects.toThrow(
      CampaignConflict,
    );
    await saveCampaigns(db, { revision, items: [] }, 'admin');
    expect(setting().items).toEqual([]);
    expect(eligibleCampaign(car, setting().items, Date.now())).toBeUndefined();
    expect(setting().recent).toEqual([]);
    expect(tx.activityLog.findMany).not.toHaveBeenCalled();
  });
  it('adds a selling price without history and preserves its start on repeated edits', async () => {
    const { db, tx, setting } = fixture(false);
    const { revision } = await addCampaign(db, { revision: null, item: offer }, 'admin');
    const original = setting().items[0]!;
    const result = await saveCampaigns(
      db,
      { revision, items: [{ ...offer, price: '22000.00' }] },
      'admin',
    );
    await saveCampaigns(
      db,
      { revision: result.revision, items: [{ ...offer, price: '22000.00' }] },
      'admin',
    );
    expect(setting().items[0]).toEqual({
      ...original,
      price: '22000.00',
      applied: true,
      referencePrice: null,
    });
    expect(tx.activityLog.findMany).not.toHaveBeenCalled();
  });
  it('retains an unchanged legacy offer without publishing it', async () => {
    const revision = randomUUID();
    const previous = {
      ...offer,
      referencePrice: null,
      startsAt: '2025-10-01T00:00:00.000Z',
      endsAt: '2025-10-08T00:00:00.000Z',
    };
    const { db, setting } = fixture(false, { revision, items: [previous] });
    await saveCampaigns(db, { revision, items: [offer] }, 'admin');
    expect(setting().items).toEqual([previous]);
    expect(eligibleCampaign(car, setting().items, Date.now())).toBeUndefined();
    expect((await readCampaignEditor(db)).items).toEqual([previous]);
  });
  it('starts the full duration only when an older draft is explicitly applied', async () => {
    const revision = randomUUID();
    const { db, setting } = fixture(true, {
      revision,
      items: [
        {
          ...offer,
          referencePrice: null,
          startsAt: '2025-10-01T00:00:00.000Z',
          endsAt: '2025-10-08T00:00:00.000Z',
        },
      ],
    });
    expect((await readCampaignEditor(db)).items).toHaveLength(1);
    const before = Date.now();
    await saveCampaigns(db, { revision, items: [{ ...offer, recheck: true }] }, 'admin');
    const item = setting().items[0]!;
    expect(item.referencePrice).toBeNull();
    expect(item.applied).toBe(true);
    expect(Date.parse(item.startsAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(item.endsAt) - Date.parse(item.startsAt)).toBe(7 * 86_400_000);
  });
  it('rejects unavailable vehicles and prices at or above the base', async () => {
    const { db, tx } = fixture();
    await expect(
      saveCampaigns(db, { revision: null, items: [{ ...offer, price: '25000.00' }] }, 'admin'),
    ).rejects.toThrow(CampaignConflict);
    await expect(
      saveCampaigns(db, { revision: null, items: [{ ...offer, price: '26000.00' }] }, 'admin'),
    ).rejects.toThrow(CampaignConflict);
    tx.vehicle.findMany.mockResolvedValueOnce([]);
    await expect(saveCampaigns(db, { revision: null, items: [offer] }, 'admin')).rejects.toThrow(
      /disponível/,
    );
    expect(tx.appSetting.upsert).not.toHaveBeenCalled();
  });
});

describe('single campaign addition', () => {
  const previous = {
    ...offer,
    vehicleId: 'existing-vehicle',
    referencePrice: '24500.00',
    startsAt: '2025-10-01T00:00:00.000Z',
    endsAt: '2025-10-08T00:00:00.000Z',
    evidence: 'Registo original',
  };
  const original = {
    revision: randomUUID(),
    items: [previous],
    recent: [
      { vehicleId: 'older-vehicle', price: '20500.00', endedAt: previous.endsAt, extra: true },
    ],
    metadata: { preserve: true },
  };
  const addition = { revision: original.revision, item: offer };

  it('rejects replacement, edits, removals and user-supplied history', () => {
    expect(campaignAddition.safeParse(addition).success).toBe(true);
    for (const payload of [
      { revision: original.revision, items: [] },
      { ...addition, items: [offer] },
      { ...addition, remove: [previous.vehicleId] },
      { ...addition, item: { ...offer, recheck: true } },
      { ...addition, item: { ...offer, referencePrice: '26000.00' } },
      { ...addition, item: { ...offer, price: '0.00' } },
    ])
      expect(campaignAddition.safeParse(payload).success).toBe(false);
  });

  it('appends exactly one row and preserves original records and history', async () => {
    const { db, setting, storedValue, $transaction } = fixture(true, original);
    const { revision } = await addCampaign(db, addition, 'admin');
    expect(revision).not.toBe(original.revision);
    expect(storedValue()).toEqual({
      ...original,
      revision,
      items: [previous, expect.objectContaining({ ...offer, referencePrice: null, applied: true })],
    });
    expect(setting().items).toHaveLength(2);
    expect($transaction.mock.calls[0]?.[1]).toEqual({ isolationLevel: 'Serializable' });
  });

  it('blocks duplicates, stale revisions, invalid prices and an exhausted limit', async () => {
    const { db, tx, storedValue } = fixture(true, original);
    for (const invalid of [
      { ...addition, revision: null },
      { ...addition, item: { ...offer, vehicleId: previous.vehicleId } },
      { ...addition, item: { ...offer, price: '25000.00' } },
    ])
      await expect(addCampaign(db, invalid, 'admin')).rejects.toThrow(CampaignConflict);
    expect(tx.appSetting.upsert).not.toHaveBeenCalled();
    expect(storedValue()).toEqual(original);
    const full = {
      ...original,
      items: Array.from({ length: 4 }, (_, index) => ({
        ...previous,
        vehicleId: 'existing-' + index,
      })),
    };
    const limited = fixture(true, full);
    await expect(addCampaign(limited.db, addition, 'admin')).rejects.toThrow(/limite/);
    expect(limited.storedValue()).toEqual(full);
  });
});

describe('manual campaign activity', () => {
  afterEach(() => vi.useRealTimers());

  it('records who started, edited and stopped a promotion on the actual vehicle, with the original deadline', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-01T10:30:00Z'));
    const { db, tx } = fixture(false);
    const log = tx.activityLog.create;
    const created = await addCampaign(db, { revision: null, item: offer }, 'first');
    const start = log.mock.calls[0]![0].data;
    expect(start).toMatchObject({
      actorId: 'first',
      type: 'VEHICLE_UPDATED',
      entityType: 'vehicle',
      entityId: car.id,
      metadata: {
        setting: 'publicVehicleCampaigns',
        action: 'started',
        before: null,
        vehicle: {
          brand: car.brand,
          model: car.model,
          year: car.year,
          licensePlate: car.licensePlate,
        },
        after: {
          price: offer.price,
          durationDays: 7,
          startsAt: '2026-07-01T10:30:00.000Z',
          endsAt: '2026-07-08T10:30:00.000Z',
        },
      },
    });
    expect(start.message).toMatch(/BMW 320d · AA-01-AA.*21\s900\s€.*7 dias.*08\/07\/2026.*11:30/);
    vi.setSystemTime(new Date('2026-07-02T10:30:00Z'));
    const modified = { ...offer, price: '20500.00', durationDays: 10 };
    const edited = await saveCampaigns(
      db,
      { revision: created.revision, items: [modified] },
      'second',
    );
    const edit = log.mock.calls[1]![0].data;
    expect(edit).toMatchObject({
      actorId: 'second',
      entityId: car.id,
      metadata: {
        action: 'updated',
        before: start.metadata.after,
        after: {
          price: '20500.00',
          durationDays: 10,
          startsAt: start.metadata.after.startsAt,
          endsAt: '2026-07-11T10:30:00.000Z',
        },
      },
    });
    expect(edit.message).toMatch(/21\s900\s€ para 20\s500\s€.*7 dias para 10 dias.*11\/07\/2026/);
    const again = await saveCampaigns(
      db,
      { revision: edited.revision, items: [modified] },
      'second',
    );
    expect(log).toHaveBeenCalledTimes(2);
    await saveCampaigns(db, { revision: again.revision, items: [] }, 'last');
    const removed = log.mock.calls[2]![0].data;
    expect(removed).toMatchObject({
      actorId: 'last',
      entityId: car.id,
      metadata: { action: 'removed', before: edit.metadata.after, after: null },
    });
    expect(removed.message).toMatch(/Retirou BMW 320d.*fim previsto.*11\/07\/2026/);
    expect(log).toHaveBeenCalledTimes(3);
  });

  it('distinguishes a duration-only adjustment from a price-only adjustment', async () => {
    const { db, tx } = fixture(false);
    const first = await saveCampaigns(
      db,
      { revision: null, items: [{ ...offer, durationDays: 1 }] },
      'admin',
    );
    const second = await saveCampaigns(db, { revision: first.revision, items: [offer] }, 'admin');
    await saveCampaigns(
      db,
      { revision: second.revision, items: [{ ...offer, price: '20999.50' }] },
      'admin',
    );
    const text = tx.activityLog.create.mock.calls.map(([event]) => event.data.message);
    expect(text[0]).toContain('por 1 dia,');
    expect(text[1]).toContain('de 1 dia para 7 dias');
    expect(text[1]).not.toContain('€');
    expect(text[2]).toMatch(/21\s900\s€ para 20\s999,50\s€/);
    expect(text[2]).not.toContain('dias');
  });

  it('never restarts an unchanged offer that expired while the editor was open', async () => {
    vi.useFakeTimers();
    const { db, tx } = fixture(false);
    const { revision } = await addCampaign(db, { revision: null, item: offer }, 'admin');
    vi.setSystemTime(Date.now() + 7 * 86400000);
    await expect(
      saveCampaigns(db, { revision, items: [{ ...offer, recheck: false }] }, 'admin'),
    ).rejects.toThrow(CampaignConflict);
    expect(tx.appSetting.upsert).toHaveBeenCalledTimes(1);
    expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'rejects a submitted row even when the offer expires during the vehicle read (changed: %s)',
    async (edited) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2027-01-02T18:20:00Z'));
      const { db, tx, setting } = fixture(false);
      const { revision } = await addCampaign(db, { revision: null, item: offer }, 'admin');
      const original = setting().items[0]!;
      const end = Date.parse(original.endsAt);
      vi.setSystemTime(end - 1);
      expect((await readCampaignEditor(db)).items).toHaveLength(1);
      tx.vehicle.findMany.mockImplementationOnce(async () => {
        vi.setSystemTime(end);
        return [car];
      });
      const updated = edited ? { ...offer, price: '19750.00', durationDays: 15 } : offer;
      await expect(
        saveCampaigns(db, { revision, items: [{ ...updated, recheck: edited }] }, 'admin'),
      ).rejects.toMatchObject({
        vehicleId: car.id,
        field: 'expired',
      });
      expect(setting().items).toEqual([original]);
      expect(tx.appSetting.upsert).toHaveBeenCalledTimes(1);
      expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
      // Removing an expired entry does not add a second end-of-offer event.
      const empty = await saveCampaigns(db, { revision, items: [] }, 'admin');
      expect(setting().items).toHaveLength(0);
      expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
      await saveCampaigns(db, { revision: empty.revision, items: [updated] }, 'admin');
      expect(setting().items[0]?.startsAt).toBe(original.endsAt);
      expect(tx.activityLog.create).toHaveBeenCalledTimes(2);
    },
  );

  it('associates a price or deadline refusal with the submitted unit, including identical models', async () => {
    vi.useFakeTimers();
    const { db, tx, setting } = fixture(false);
    const second = { ...offer, vehicleId: 'second' };
    tx.vehicle.findMany.mockResolvedValue([car, { ...car, id: second.vehicleId }]);
    const created = await saveCampaigns(db, { revision: null, items: [offer, second] }, 'admin');
    vi.setSystemTime(Date.now() + 2 * 86400000);
    for (const [field, changes] of [
      ['price', { price: '25000.00' }],
      ['days', { durationDays: 1 }],
    ] as const) {
      await expect(
        saveCampaigns(
          db,
          {
            revision: created.revision,
            items: [
              { ...offer, price: '20000.00', recheck: true },
              { ...second, ...changes, recheck: true },
            ],
          },
          'admin',
        ),
      ).rejects.toMatchObject({ field, vehicleId: 'second' });
    }
    expect(setting().items.map((i) => i.price)).toEqual([offer.price, offer.price]);
    expect(tx.appSetting.upsert).toHaveBeenCalledTimes(1);
    expect(tx.activityLog.create).toHaveBeenCalledTimes(2);
  });

  it('ignores all four expired entries on a new save, including a new offer for the same car', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-30T20:30:00Z'));
    const revision = randomUUID();
    const expired = {
      ...offer,
      durationDays: 15,
      referencePrice: null,
      applied: true,
      startsAt: '2026-12-15T20:30:00.000Z',
      endsAt: '2026-12-30T20:30:00.000Z',
    };
    const { db, tx, setting } = fixture(false, {
      revision,
      items: [expired, ...['b', 'c', 'd'].map((vehicleId) => ({ ...expired, vehicleId }))],
    });
    expect(await readCampaignEditor(db)).toMatchObject({ items: [], hasExpired: true });
    expect(tx.activityLog.create).not.toHaveBeenCalled();
    await saveCampaigns(db, { revision, items: [offer] }, 'admin');
    expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
    expect(tx.activityLog.create.mock.calls[0]![0].data.metadata).toMatchObject({
      action: 'started',
      before: null,
    });
    expect(setting().items).toHaveLength(1);
    expect((await readCampaignEditor(db)).hasExpired).toBe(false);
  });

  it('does not record another removal after a sale, or on a rejected save', async () => {
    const { db, tx } = fixture(false);
    const { revision } = await addCampaign(db, { revision: null, item: offer }, 'admin');
    await expect(saveCampaigns(db, { revision: null, items: [] }, 'admin')).rejects.toThrow(
      CampaignConflict,
    );
    tx.vehicle.findMany.mockResolvedValue([]);
    await saveCampaigns(db, { revision, items: [] }, 'admin');
    expect(tx.vehicle.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: [car.id] },
          soldDate: null,
          sale: { is: null },
          status: { in: ['AVAILABLE', 'RESERVED'] },
        }),
      }),
    );
    expect(tx.activityLog.create).toHaveBeenCalledTimes(1);
  });
});
