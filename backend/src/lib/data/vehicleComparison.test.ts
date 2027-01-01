import { Prisma, type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  catalogueOffers,
  commercialVehicle,
  comparisonIds,
  vehicleComparison,
} from './vehicleComparison.js';

vi.mock('./storage.js', () => ({
  signedThumbnails: async () => ({ thumbnails: new Map(), originals: new Map() }),
}));
const row = {
  id: 'car1',
  brand: 'Marca',
  model: 'Modelo',
  year: 2021,
  fuel: 'HYBRID',
  mileage: null,
  publicTransmission: 'AUTOMATIC',
  publicSpecifications: { seats: 5, equipment: ['Cruise control'] as string[] },
  status: 'AVAILABLE',
  webPublished: true,
  publicSlug: 'car1',
  salePrice: new Prisma.Decimal('29000.50'),
  publicPriceOnRequest: false,
  photos: [],
  purchasePrice: 'privado',
  description: 'privado',
  licensePlate: 'privado',
  vin: 'privado',
  customer: { name: 'privado' },
} as const;
const vehicle = { ...row, photos: [] as string[] };
const now = Date.parse('2027-01-01T10:00:00Z');
const offers = [
  {
    vehicleId: 'car1',
    applied: true as const,
    price: '27600.40',
    referencePrice: null,
    durationDays: 1,
    startsAt: '2027-01-01T09:00:00Z',
    endsAt: '2027-01-02T09:00:00Z',
  },
];

describe('Customer-facing comparison', () => {
  it('only adds active offers for published stock and keeps the internal base unchanged', async () => {
    const base = { ...vehicle, salePrice: '29000.50', sale: null, soldDate: null };
    const listed = { ...base, id: 'car2', webPublished: false };
    const now = Date.now();
    const findUnique = vi.fn().mockResolvedValue({
      value: {
        revision: '37fa00af-c004-4281-af24-ea8712010001',
        items: [
          {
            ...offers[0]!,
            startsAt: new Date(now - 60000).toISOString(),
            endsAt: new Date(now + 60000).toISOString(),
          },
        ],
      },
    });
    const db = { appSetting: { findUnique } } as unknown as PrismaClient;
    expect(await catalogueOffers(db, [listed])).toEqual([listed]);
    expect(findUnique).not.toHaveBeenCalled();
    const result = await catalogueOffers(db, [listed, base]);
    expect(result[0]).toEqual(listed);
    expect(result[1]).toMatchObject({ salePrice: '29000.50', offer: { price: '27600.40' } });
    expect(base).not.toHaveProperty('offer');
    findUnique.mockResolvedValueOnce(null);
    expect(await catalogueOffers(db, [base])).toEqual([base]);
    findUnique.mockRejectedValueOnce(new Error('not available'));
    expect(await catalogueOffers(db, [base])).toEqual([{ ...base, basePriceOnly: true }]);
  });
  it('allows one to four distinct stock ids only', () => {
    expect(comparisonIds.parse('car1')).toEqual(['car1']);
    expect(comparisonIds.parse(['a', 'b', 'c', 'd'])).toHaveLength(4);
    for (const ids of [
      undefined,
      [],
      ['a', 'b', 'a'],
      ['a', 'b', 'c', 'd', 'e'],
      '',
      '../x',
      { id: 'x' },
    ])
      expect(comparisonIds.safeParse(ids).success).toBe(false);
  });
  it('does not pass through internal fields or turn missing data into a value', () => {
    expect(commercialVehicle(vehicle, offers, now)).toEqual({
      id: 'car1',
      brand: 'Marca',
      model: 'Modelo',
      year: 2021,
      fuel: 'HYBRID',
      mileage: null,
      transmission: 'AUTOMATIC',
      specifications: { seats: 5, equipment: ['Cruise control'] },
      status: 'AVAILABLE',
      price: '27600.40',
      validUntil: offers[0]!.endsAt,
      priceOnRequest: false,
    });
    expect(
      commercialVehicle(
        { ...vehicle, publicSpecifications: { seats: 5, notes: 'privado' } },
        offers,
        now,
      ).specifications,
    ).toBeNull();
    for (const salePrice of [null, new Prisma.Decimal(0)])
      expect(commercialVehicle({ ...vehicle, salePrice }, offers, now).price).toBeNull();
    expect(
      commercialVehicle({ ...vehicle, publicPriceOnRequest: true }, offers, now),
    ).toMatchObject({ price: null, validUntil: null, priceOnRequest: true });
  });
  it('uses the current base for expired, inactive, reserved and unlisted offers', () => {
    for (const data of [
      { ...vehicle, webPublished: false },
      { ...vehicle, publicSlug: null },
      { ...vehicle, status: 'RESERVED' as const },
    ]) {
      expect(commercialVehicle(data, offers, now).price).toBe('29000.50');
    }
    expect(commercialVehicle(vehicle, offers, Date.parse(offers[0]!.endsAt)).price).toBe(
      '29000.50',
    );
    expect(commercialVehicle(vehicle, [{ ...offers[0]!, applied: undefined }], now).price).toBe(
      '29000.50',
    );
  });
  it('keeps the selection order, rejects stale stock and never fills in a missing car', async () => {
    const findMany = vi.fn().mockResolvedValue([{ ...vehicle, id: 'car2' }, vehicle]);
    const tx = {
      vehicle: { findMany },
      appSetting: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const db = {
      $transaction: (fn: (obj: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaClient;
    const result = await vehicleComparison(db, ['car1', 'car2']);
    expect(result?.map((item) => item.id)).toEqual(['car1', 'car2']);
    expect(JSON.stringify(result)).not.toContain('privado');
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      id: { in: ['car1', 'car2'] },
      status: { in: ['AVAILABLE', 'RESERVED'] },
      soldDate: null,
      sale: { is: null },
    });
    findMany.mockResolvedValueOnce([vehicle]);
    expect(await vehicleComparison(db, ['car1', 'car2'])).toBeNull();
  });
});
