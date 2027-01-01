import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'https://api.test' }));
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  photos: vi.fn(),
  highlights: vi.fn(),
  api: vi.fn(),
}));
vi.mock('$lib/server/vehicles', () => ({
  vehiclesApi: { get: mocks.get, signedPhotos: mocks.photos },
}));
vi.mock('$lib/server/dashboard', () => ({ dashboardApi: { highlights: mocks.highlights } }));
vi.mock('$lib/server/api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  apiJson: mocks.api,
}));
import { ApiError } from './api';
import { load as detailLoad } from '../../routes/(app)/viaturas/[id]/+page.server';
import { load as layoutLoad } from '../../routes/(app)/+layout.server';
import { load as editLoad } from '../../routes/(app)/viaturas/[id]/editar/+page.server';
import { load as draftLoad } from '../../routes/(app)/viaturas/nova/+page.server';
const profile = {
  user: { id: 'user', clerkId: 'user', role: 'ADMIN' },
  access: { createVehicle: true, editCatalog: false, socialPublishing: false, dashboard: 'full' },
};
// Route identity is deliberately absent in this fixture shared by several loaders.
type EventFixture = Omit<Parameters<typeof detailLoad>[0], 'route'> & { route: never };
const event = {
  params: { id: 'car' },
  locals: { auth: () => ({ userId: 'user' }) },
  parent: async () => ({
    currentUser: { role: 'ADMIN' },
    access: { socialPublishing: true, editCatalog: true },
  }),
} as unknown as EventFixture;
async function details(request = event) {
  const result = await detailLoad(request);
  if (!result) throw new Error('Expected the vehicle details load result');
  return result;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.get.mockResolvedValue({ id: 'car', photos: ['car/a.jpg'] });
  mocks.api.mockResolvedValue(null);
  mocks.photos.mockResolvedValue({ photos: [] });
  mocks.highlights.mockResolvedValue({ items: [] });
});
describe('CRM load latency boundaries', () => {
  const draftId = 'c' + 'a'.repeat(24);
  const formEvent = {
    ...event,
    params: { id: draftId },
    url: new URL('http://crm.test/viaturas/nova?viatura=' + draftId),
  };
  it.each([
    ['edit', editLoad],
    ['draft', draftLoad],
  ] as const)(
    'starts independent photo and vehicle reads together for %s, retaining complete form data',
    async (_name, load) => {
      const vehicle = deferred<{ id: string }>();
      const gallery = deferred<{ photos: { path: string; url: string }[] }>();
      mocks.get.mockReturnValue(vehicle.promise);
      mocks.photos.mockReturnValue(gallery.promise);
      const pending = load(formEvent);
      await Promise.resolve();
      expect(mocks.get).toHaveBeenCalledOnce();
      expect(mocks.photos).toHaveBeenCalledWith(formEvent, draftId);
      let ready = false;
      void Promise.resolve(pending).then(() => {
        ready = true;
      });
      vehicle.resolve({ id: draftId });
      await Promise.resolve();
      expect(ready).toBe(false);
      gallery.resolve({ photos: [{ path: 'photo', url: 'signed' }] });
      expect(await pending).toMatchObject({
        vehicle: { id: draftId },
        signedPhotos: [{ path: 'photo', url: 'signed' }],
      });
    },
  );
  it.each([401, 403])(
    'preserves authorization failures in both parallel form loaders (%s)',
    async (status) => {
      mocks.photos.mockRejectedValue(new ApiError(status, null));
      await expect(editLoad(formEvent)).rejects.toMatchObject({ status });
      await expect(draftLoad(formEvent)).rejects.toMatchObject({ status });
    },
  );
  it('keeps the existing optional-photo failure fallback and avoids requests for an empty creation', async () => {
    mocks.photos.mockRejectedValue(new ApiError(503, null));
    expect(await editLoad(formEvent)).toMatchObject({ signedPhotos: [] });
    expect(await draftLoad(formEvent)).toMatchObject({ signedPhotos: [] });
    mocks.photos.mockClear();
    mocks.get.mockClear();
    expect(
      await draftLoad({ ...formEvent, url: new URL('http://crm.test/viaturas/nova') }),
    ).toMatchObject({ vehicle: null, signedPhotos: [] });
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.photos).not.toHaveBeenCalled();
  });
  it('resolves both header reads before rendering, while the gallery can still be pending', async () => {
    const gallery = deferred<{ photos: { path: string; url: string }[] }>();
    const highlights = deferred<{ items: { id: string }[] }>();
    const facebook = deferred<{ posts: { kind: string; state: string }[] }>();
    mocks.photos.mockReturnValue(gallery.promise);
    mocks.highlights.mockReturnValue(highlights.promise);
    mocks.api.mockReturnValue(facebook.promise);
    const pending = Promise.resolve(detailLoad(event));
    let ready = false;
    void pending.then(() => {
      ready = true;
    });
    await vi.waitFor(() => {
      expect(mocks.photos).toHaveBeenCalledOnce();
      expect(mocks.highlights).toHaveBeenCalledOnce();
      expect(mocks.api).toHaveBeenCalledWith(event, '/api/vehicles/car/facebook');
    });
    highlights.resolve({ items: [{ id: 'car' }] });
    await Promise.resolve();
    expect(ready).toBe(false);
    const history = { posts: [{ kind: 'arrival', state: 'published' }] };
    facebook.resolve(history);
    const result = await pending;
    if (!result) throw new Error('Expected the vehicle details load result');
    expect(result.vehicle.id).toBe('car');
    expect(result.homepageHighlight).toBe('live');
    expect(result.facebookHistory).toEqual(history);
    gallery.resolve({ photos: [{ path: 'car/a.jpg', url: 'signed' }] });
    expect(await result.signedPhotos).toHaveLength(1);
  });
  it('keeps a persisted but hidden selection distinct from live and from a failed read', async () => {
    mocks.highlights.mockResolvedValueOnce({ items: [], configuredVehicleIds: ['car'] });
    const hidden = await details();
    expect(await hidden.homepageHighlight).toBe('hidden');
    mocks.highlights.mockRejectedValueOnce(new ApiError(503, null));
    const failed = await details();
    expect(await failed.homepageHighlight).toBe('unknown');
  });
  it.each([401, 403])('retains gallery access failures (%s) as streamed errors', async (status) => {
    mocks.photos.mockRejectedValue(new ApiError(status, null));
    const result = await details();
    await expect(result.signedPhotos).rejects.toMatchObject({ status });
  });
  it('keeps missing vehicles as a page 404', async () => {
    mocks.get.mockRejectedValue(new ApiError(404, null));
    await expect(detailLoad(event)).rejects.toMatchObject({ status: 404 });
    expect(mocks.photos).not.toHaveBeenCalled();
  });
  it('reads publication history only with social publishing access and keeps vehicle details available if the queue is unavailable', async () => {
    const viewer = {
      ...event,
      parent: async () => ({
        currentUser: { role: 'MANAGER' },
        access: { socialPublishing: false, editCatalog: false },
      }),
    };
    expect(await (await details(viewer as unknown as typeof event)).facebookHistory).toBeNull();
    expect(mocks.api).not.toHaveBeenCalled();
    mocks.api.mockRejectedValueOnce(new ApiError(503, null));
    const result = await details();
    expect(result.vehicle.id).toBe('car');
    expect(await result.facebookHistory).toBeNull();
    expect(mocks.api).toHaveBeenCalledWith(event, '/api/vehicles/car/facebook');
  });
  it('starts both badge reads before /me resolves and preserves a successful badge on partial failure', async () => {
    const me = deferred<typeof profile>();
    mocks.api.mockImplementation((_event: unknown, path: string) => {
      if (path === '/api/me') return me.promise;
      if (path === '/api/vehicles/stats') return Promise.resolve({ active: 12 });
      return Promise.reject(new ApiError(503, null));
    });
    const pending = layoutLoad(event as unknown as Parameters<typeof layoutLoad>[0]);
    expect(mocks.api).toHaveBeenCalledTimes(3);
    me.resolve(profile);
    expect(await pending).toMatchObject({
      currentUser: { id: 'user' },
      vehicleStats: { active: 12 },
      taskStats: null,
    });
  });
  it.each([401, 403])(
    'does not hide authorization failures in sidebar badges (%s)',
    async (status) => {
      mocks.api.mockImplementation((_event: unknown, path: string) =>
        path === '/api/me' ? Promise.resolve(profile) : Promise.reject(new ApiError(status, null)),
      );
      await expect(
        layoutLoad(event as unknown as Parameters<typeof layoutLoad>[0]),
      ).rejects.toMatchObject({ status });
    },
  );
});
