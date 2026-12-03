import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocked = vi.hoisted(() => ({
  work: vi.fn(),
  update: vi.fn(),
  publication: vi.fn(),
  lock: vi.fn(),
  download: vi.fn(),
  dimensions: vi.fn(),
  queuePhotos: vi.fn(),
  campaignBase: vi.fn(),
}));
vi.mock('./photoLifecycleStore.js', () => ({
  retainStagedPhotos: vi.fn(async () => ({ adopted: [] })),
  assertStagedPhotos: vi.fn(),
  forgetAttachedPhotos: vi.fn(),
  queuePhotoRemovals: mocked.queuePhotos,
}));
vi.mock('./preparePhotoDimensions.js', () => ({ preparePhotoDimensions: mocked.dimensions }));
vi.mock('../../db.js', () => ({ prisma: {} }));
vi.mock('./saleFinancials.js', () => ({ saleMutation: mocked.work, lockVehicle: mocked.lock }));
vi.mock('./vehicleService.js', () => ({
  updateVehicleInTransaction: mocked.update,
  VehicleNotFound: class extends Error {},
  VehicleStateConflict: class extends Error {
    constructor(
      message: string,
      public readonly status = 409,
      public readonly field?: string,
    ) {
      super(message);
    }
  },
}));
vi.mock('./webPublicationService.js', () => ({
  applyWebPublication: mocked.publication,
  assertCampaignBasePrice: mocked.campaignBase,
  WebPublicationError: class extends Error {
    constructor(
      public status: number,
      message: string,
      public field?: string,
    ) {
      super(message);
    }
  },
}));
vi.mock('../data/storage.js', () => ({
  getBucketName: () => 'fixture',
  getSupabase: () => ({ storage: { from: () => ({ download: mocked.download }) } }),
}));
import { saveVehicleEdit, vehicleEditSchema } from './vehicleEditService.js';
import sharp from 'sharp';
const id = 'c' + '1'.repeat(24),
  a = `${id}/12345678-1234-1234-1234-123456789abc.jpg`,
  b = `${id}/12345678-1234-1234-1234-123456789abd.webp`;
let row: {
  updatedAt: Date;
  photos: string[];
  publicPhotoPaths: string[];
  brand: string;
  webPublished: boolean;
};
let tx: { vehicle: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> } };
const actor = { actorId: 'admin', actorName: 'Admin' };
const input = () =>
  vehicleEditSchema.parse({
    expectedUpdatedAt: '2026-10-17T10:00:00.000Z',
    data: { brand: 'Nissan' },
    photos: [a, b],
    publication: {
      published: true,
      description: 'Público',
      photoPaths: [b],
      transmission: null,
      specifications: {},
    },
  });
it('rejects a formatted description with no visible text when publishing, but permits it in a private draft', () => {
  const value = input();
  value.publication!.description = '<!--anm:rich-description:v1--><p><br></p>';
  expect(vehicleEditSchema.safeParse(value).success).toBe(false);
  value.publication!.published = false;
  expect(vehicleEditSchema.safeParse(value).success).toBe(true);
});
it('rejects a separate publication price; only the vehicle sale price can be edited', () => {
  const value = input();
  expect(vehicleEditSchema.safeParse({ ...value, publication: { ...value.publication, price: '20000' } }).success).toBe(false);
  expect(vehicleEditSchema.safeParse({ ...value, data: { ...value.data, salePrice: '20000' } }).success).toBe(true);
});
it('saves gallery positions with the same edit transaction and validates ownership', async () => {
  const value = input();
  value.galleryFraming = { [a]: { desktop: { x: 50, y: 75 }, mobile: { x: 50, y: 80 } } };
  await saveVehicleEdit(id, value, actor);
  expect(tx.vehicle.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ galleryFraming: value.galleryFraming }),
    }),
  );
  value.expectedUpdatedAt = row.updatedAt.toISOString();
  value.galleryFraming = { 'foreign/photo.jpg': value.galleryFraming[a]! };
  await expect(saveVehicleEdit(id, value, actor)).rejects.toThrow('Enquadramento');
});
it('preserves card coordinates when an older edit only updates detail coordinates', async () => {
  const detail = { desktop: { x: 50, y: 70 }, mobile: { x: 50, y: 80 } },
    card = { desktop: { x: 50, y: 20 }, mobile: { x: 50, y: 30 } };
  tx.vehicle.findUnique.mockResolvedValue({ ...row, galleryFraming: { [a]: { ...detail, card } } });
  const value = input();
  value.galleryFraming = { [a]: detail };
  await saveVehicleEdit(id, value, actor);
  expect(tx.vehicle.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        galleryFraming: { [a]: { ...detail, card } },
        photos: { set: [a, b] },
      }),
    }),
  );
});
beforeEach(() => {
  vi.clearAllMocks();
  row = {
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
    photos: [a, b],
    publicPhotoPaths: [a],
    brand: 'Original',
    webPublished: true,
  };
  tx = {
    vehicle: {
      findUnique: vi.fn(async () => structuredClone(row)),
      update: vi.fn(async ({ data }) => {
        if (data.photos) row.photos = data.photos.set;
        if (data.publicPhotoPaths)
          row.publicPhotoPaths = data.publicPhotoPaths.set ?? data.publicPhotoPaths;
        if (data.updatedAt) row.updatedAt = data.updatedAt;
        return row;
      }),
    },
  };
  mocked.work.mockImplementation(async (work) => {
    const before = structuredClone(row);
    try {
      return await work(tx);
    } catch (error) {
      row = before;
      throw error;
    }
  });
  mocked.update.mockImplementation(async (_tx, _id, data) => {
    row.brand = data.brand;
  });
  mocked.publication.mockImplementation(async (_tx, _id, publication) => {
    row.webPublished = publication.published;
    if (publication.published) row.publicPhotoPaths = publication.photoPaths;
  });
});
describe('single vehicle edit transaction', () => {
  it('validates the base even when saving an unpublished draft and rolls back a conflict', async () => {
    const value = input();
    value.publication!.published = false;
    mocked.update.mockRejectedValueOnce(new Error('O preço base tem de ser superior'));
    await expect(saveVehicleEdit(id, value, actor)).rejects.toThrow('preço base');
    expect(mocked.update).toHaveBeenCalledWith(tx, id, value.data, actor);
    expect(row.brand).toBe('Original');
    expect(mocked.work.mock.calls[0]?.[1]).toEqual({ isolationLevel: 'Serializable' });
  });

  it('returns a recoverable conflict when concurrent pricing changes abort the transaction', async () => {
    mocked.work.mockRejectedValueOnce({ code: 'P2034' });
    await expect(saveVehicleEdit(id, input(), actor)).rejects.toThrow('simultâneo');
  });
  it('ignores a legacy subset and publishes the complete current list atomically', async () => {
    await saveVehicleEdit(id, input(), actor);
    expect(row.photos).toEqual([a, b]);
    expect(row.publicPhotoPaths).toEqual([a, b]);
    expect(mocked.publication.mock.calls[0]?.[2].photoPaths).toEqual([a, b]);
  });
  it('rejects clearing the now-required plate and accepts clearing an optional VIN', async () => {
    expect(vehicleEditSchema.safeParse({ ...input(), data: { licensePlate: null } }).success).toBe(
      false,
    );
    const value = vehicleEditSchema.parse({
      ...input(),
      publication: undefined,
      data: { vin: '' },
    });
    await saveVehicleEdit(id, value, actor);
    expect(mocked.update.mock.calls[0]?.[2]).toEqual({ vin: null });
  });
  it('commits internal fields, chosen order and explicit approval through one transaction', async () => {
    const value = input();
    value.photos = [b, a];
    await saveVehicleEdit(id, value, actor);
    expect(mocked.work).toHaveBeenCalledTimes(1);
    expect(mocked.dimensions).toHaveBeenCalledWith({}, id, [b, a]);
    expect(mocked.dimensions.mock.invocationCallOrder[0]).toBeLessThan(
      mocked.work.mock.invocationCallOrder[0]!,
    );
    expect(row.brand).toBe('Nissan');
    expect(row.photos).toEqual([b, a]);
    expect(row.publicPhotoPaths).toEqual([b, a]);
    expect(mocked.update.mock.calls[0]?.[0]).toBe(tx);
    expect(mocked.publication.mock.calls[0]?.[0]).toBe(tx);
  });
  it('saves a sold vehicle’s characteristics without removing its publication history', async () => {
    row.webPublished = true;
    tx.vehicle.findUnique.mockResolvedValue({ ...row, status: 'SOLD' });
    const value = input();
    value.publication!.published = undefined;

    await saveVehicleEdit(id, value, actor);

    expect(mocked.publication).not.toHaveBeenCalled();
    expect(row.webPublished).toBe(true);
    expect(tx.vehicle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ publicSpecifications: value.publication!.specifications }),
      }),
    );
  });
  it('rolls back internal fields and order when public approval fails', async () => {
    mocked.publication.mockRejectedValueOnce(new Error('Publication rejected'));
    await expect(saveVehicleEdit(id, { ...input(), photos: [b] }, actor)).rejects.toThrow(
      'Publication rejected',
    );
    expect(row.brand).toBe('Original');
    expect(row.photos).toEqual([a, b]);
    expect(row.publicPhotoPaths).toEqual([a]);
  });
  it('rejects a stale revision before any mutation or approval', async () => {
    row.updatedAt = new Date('2026-10-17T10:00:01Z');
    await expect(saveVehicleEdit(id, input(), actor)).rejects.toMatchObject({
      message: expect.stringContaining('alterada entretanto'),
      status: 409,
      field: 'expectedUpdatedAt',
    });
    expect(mocked.update).not.toHaveBeenCalled();
    expect(mocked.publication).not.toHaveBeenCalled();
  });
  it('cannot attach an undeclared or other-vehicle path', async () => {
    await expect(
      saveVehicleEdit(id, { ...input(), photos: ['other/private.jpg'] }, actor),
    ).rejects.toThrow('não pertence');
    await expect(
      saveVehicleEdit(id, { ...input(), uploadedPhotos: ['other/private.jpg'] }, actor),
    ).rejects.toThrow('preparada inválida');
    expect(mocked.download).not.toHaveBeenCalled();
    expect(mocked.update).not.toHaveBeenCalled();
  });
  it('reorders every photo on an already published vehicle without requiring publication edits', async () => {
    await saveVehicleEdit(id, { ...input(), photos: [b, a], publication: undefined }, actor);
    expect(row.photos).toEqual([b, a]);
    expect(row.publicPhotoPaths).toEqual([b, a]);
    expect(row.webPublished).toBe(true);
    expect(mocked.publication).not.toHaveBeenCalled();
  });
  it('removes a photo and its public approval together', async () => {
    row.publicPhotoPaths = [a, b];
    const result = await saveVehicleEdit(
      id,
      { ...input(), photos: [b], publication: undefined },
      actor,
    );
    expect(result.removedPhotos).toEqual([a]);
    expect(row.publicPhotoPaths).toEqual([b]);
  });
  it('attaches a verified image while keeping an unpublished vehicle unpublished', async () => {
    row.webPublished = false;
    const path = `${id}/12345678-1234-1234-1234-123456789abe.webp`;
    const buffer = await sharp({ create: { width: 8, height: 12, channels: 3, background: 'red' } })
      .webp()
      .toBuffer();
    mocked.download.mockResolvedValueOnce({
      data: new Blob([buffer], { type: 'image/webp' }),
      error: null,
    });
    await saveVehicleEdit(
      id,
      { ...input(), photos: [path, a], uploadedPhotos: [path], publication: undefined },
      actor,
    );
    expect(row.photos).toEqual([path, a]);
    expect(row.publicPhotoPaths).toEqual([path, a]);
    expect(row.webPublished).toBe(false);
    expect(mocked.publication).not.toHaveBeenCalled();
  });
  it('rejects unavailable or non-image staged objects before any transaction', async () => {
    mocked.download.mockResolvedValueOnce({
      data: new Blob(['html'], { type: 'text/html' }),
      error: null,
    });
    await expect(saveVehicleEdit(id, { ...input(), uploadedPhotos: [b] }, actor)).rejects.toThrow(
      'já não está disponível',
    );
    expect(mocked.work).not.toHaveBeenCalled();
  });
});

it('persists revoked photo cleanup through the same edit transaction and rolls back if persistence fails', async () => {
  const value = input();
  value.photos = [a];
  await saveVehicleEdit(id, value, actor);
  expect(mocked.queuePhotos).toHaveBeenCalledWith(tx, id, [b]);
  row.photos = [a, b];
  row.updatedAt = new Date(value.expectedUpdatedAt);
  mocked.queuePhotos.mockRejectedValueOnce(new Error('outbox unavailable'));
  await expect(saveVehicleEdit(id, value, actor)).rejects.toThrow('outbox unavailable');
  expect(row.photos).toEqual([a, b]);
});
