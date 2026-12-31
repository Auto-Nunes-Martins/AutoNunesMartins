import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicRead } from './publicRead';

const preview = vi.hoisted(() => ({ VERCEL: '1' }));
vi.mock('$env/dynamic/private', () => ({ env: preview }));
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://public-backend.test:3001' }));

const cards = [
  '/api/public/vehicles/homepage-highlights',
  '/api/public/vehicles?pageSize=30',
  '/api/public/vehicles/campaigns',
  '/api/public/vehicles/brands',
  '/api/public/reviews',
  '/api/public/vehicles/car-012345abcdef/photos/0?w=800',
] as const;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  preview.VERCEL = '1';
});

describe('Vercel homepage requests', () => {
  it('reserves the first slots for highlights and stock and frees them even after an error', async () => {
    const finish: Array<() => void> = [];
    const read = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve, reject) => {
          const first = finish.length === 0;
          finish.push(() => (first ? reject(new Error('offline')) : resolve(new Response())));
        }),
    );
    vi.stubGlobal('fetch', read);
    const results = Promise.allSettled(cards.map((path) => publicRead(path)));
    expect(read).toHaveBeenCalledTimes(2);
    for (let i = 0; i < cards.length; i++) {
      finish[i]!();
      await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(Math.min(cards.length, i + 3)), {
        interval: 1,
      });
    }
    expect((await results).map((item) => item.status)).toEqual([
      'rejected',
      'fulfilled',
      'fulfilled',
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ]);
    expect(read.mock.calls.map((args) => String(args[0]))).toEqual(
      cards.map((path) => 'http://public-backend.test:3001' + path),
    );
  });

  it('drops an expired read before sending it, without blocking the next one', async () => {
    const timers: AbortController[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const controller = new AbortController();
      timers.push(controller);
      return controller.signal;
    });
    let release!: () => void;
    const pending = new Promise<Response>((resolve) => {
      release = () => resolve(new Response());
    });
    const read = vi.fn<typeof fetch>(() => pending);
    vi.stubGlobal('fetch', read);
    const [first, second, expired, last] = cards.slice(0, 4).map((path) => publicRead(path));
    timers[2]!.abort(new Error('expired'));
    await expect(expired).rejects.toThrow('expired');
    release();
    await Promise.all([first, second, last]);
    expect(read).toHaveBeenCalledTimes(3);
    expect(String(read.mock.calls[2]![0])).toContain('/brands');
  });

  it('gives a queued cover its transfer window without extending the queue deadline', async () => {
    const timers: AbortController[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const controller = new AbortController();
      timers.push(controller);
      return controller.signal;
    });
    const read = vi.fn<typeof fetch>(async () => new Response());
    vi.stubGlobal('fetch', read);
    await Promise.all([publicRead(cards[0]), publicRead(cards[1]), publicRead(cards[5])]);
    timers[2]!.abort();
    const transfer = read.mock.calls[2]![1]!.signal;
    expect(transfer?.aborted).toBe(false);
    timers[3]!.abort();
    expect(transfer?.aborted).toBe(true);
  });

  it('leaves other gallery photos, access checks and non-Vercel requests unqueued', async () => {
    const read = vi.fn(async () => new Response());
    vi.stubGlobal('fetch', read);
    const pending = (
      [
        cards[0],
        cards[1],
        '/api/public/vehicles/car/photos/1',
        '/api/public/vehicles/car/photos/access',
      ] as const
    ).map((path) => publicRead(path));
    preview.VERCEL = '0';
    pending.push(...cards.map((path) => publicRead(path)));
    expect(read).toHaveBeenCalledTimes(pending.length);
    await Promise.all(pending);
  });
});
