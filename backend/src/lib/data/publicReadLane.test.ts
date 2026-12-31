import type { PrismaClient } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPublicReadLane, publicCatalogRead } from './publicReadLane.js';
import { getPublicPhotoPath, getPublicPhotoVersions, publicVehicleWhere } from './publicVehicle.js';

const id = 'clabcdefghijklmnopqrstuvw';
const cover = `${id}/12345678-1234-1234-1234-123456789abc.jpg`;
const second = `${id}/12345678-1234-1234-1234-123456789abd.jpg`;
const row = { publicSlug: 'one', id, photos: [cover, second] };

function mockClient() {
  const findMany = vi.fn();
  const db = { vehicle: { findMany } } as unknown as PrismaClient;
  return { db, findMany };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('public requests on one Vercel worker', () => {
  it('limits concurrency, bounds the queue and releases the turn after failure', async () => {
    const run = createPublicReadLane();
    const order: number[] = [];
    let release!: () => void;
    const wait = new Promise<void>((done) => { release = done; });
    const first = run(async () => {
      await wait;
      order.push(0);
      throw new Error('offline');
    });
    const rest = Array.from({ length: 31 }, (_, i) => run(async () => order.push(i + 1)));
    await expect(run(async () => null)).rejects.toThrow('queue full');
    expect(order).toEqual([]);
    release();
    await expect(first).rejects.toThrow('offline');
    await Promise.all(rest);
    expect(order).toEqual(Array.from({ length: 32 }, (_, i) => i));
  });

  it('skips expired work before issuing a query', async () => {
    vi.useFakeTimers();
    const run = createPublicReadLane();
    const read = vi.fn(async () => 1);
    const queued = run(read);
    vi.setSystemTime(Date.now() + 7000);
    await expect(queued).rejects.toThrow('queue expired');
    expect(read).not.toHaveBeenCalled();
    await expect(run(read)).resolves.toBe(1);
  });

  it('joins distinct queued covers, checks publication and applies revocation immediately', async () => {
    vi.stubEnv('VERCEL', '1');
    const { db, findMany } = mockClient();
    findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    const covers = await Promise.all([
      getPublicPhotoPath(db, 'one', 0),
      getPublicPhotoPath(db, 'gone', 0),
      getPublicPhotoPath(db, 'one', 1),
    ]);
    expect(covers).toEqual([cover, null, second]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { ...publicVehicleWhere(), publicSlug: { in: ['one', 'gone'] } },
      select: { id: true, photos: true, publicSlug: true },
    });
    expect(await getPublicPhotoVersions(db, 'one')).toBeNull();
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('never attaches later slugs to SQL already in flight or reuses a failed batch', async () => {
    vi.stubEnv('VERCEL', '1');
    const { db, findMany } = mockClient();
    let later!: Promise<string | null>;
    findMany.mockImplementationOnce(async () => {
      later = getPublicPhotoPath(db, 'two', 0);
      throw new Error('busy');
    }).mockResolvedValueOnce([{ ...row, publicSlug: 'two' }]).mockResolvedValueOnce([row]);
    await expect(getPublicPhotoPath(db, 'one', 0)).rejects.toThrow('busy');
    expect(await later).toBe(cover);
    expect(await getPublicPhotoPath(db, 'one', 0)).toBe(cover);
    expect(findMany).toHaveBeenCalledTimes(3);
  });

  it('keeps batches small while another public read occupies the worker', async () => {
    vi.stubEnv('VERCEL', '1');
    const { db, findMany } = mockClient();
    findMany.mockResolvedValue([]);
    let release!: () => void;
    const wait = new Promise<void>((done) => { release = done; });
    const first = publicCatalogRead(() => wait);
    const requests = Array.from({ length: 25 }, (_, i) => getPublicPhotoPath(db, 'slug-' + i, 0));
    await Promise.resolve();
    expect(findMany).not.toHaveBeenCalled();
    release();
    await first;
    expect(await Promise.all(requests)).toEqual(Array(25).fill(null));
    expect(findMany.mock.calls.map(([args]) => args.where.publicSlug.in.length)).toEqual([12, 12, 1]);
  });
});
