import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$lib/server/publicVehicles', () => ({
  loadPublicVehicle: vi.fn(),
  loadRelatedVehicles: vi.fn(),
}));
import { loadPublicVehicle, loadRelatedVehicles } from '$lib/server/publicVehicles';
import { load } from './+page.server';
const event = () =>
  ({ params: { slug: 'dacia-jogger-abcdef123456' }, setHeaders: vi.fn() }) as unknown as Parameters<
    typeof load
  >[0];
beforeEach(() => vi.resetAllMocks());
describe('public vehicle critical path', () => {
  it('returns fast suggestions as a concrete list for server rendering', async () => {
    const vehicle = { slug: 'dacia-jogger-abcdef123456' };
    vi.mocked(loadPublicVehicle).mockResolvedValue({ status: 200, vehicle } as Awaited<
      ReturnType<typeof loadPublicVehicle>
    >);
    vi.mocked(loadRelatedVehicles).mockResolvedValue([]);
    expect((await load(event()))?.relatedVehicles).toEqual([]);
    expect(loadRelatedVehicles).toHaveBeenCalledOnce();
  });
  it('keeps the detail when suggestions fail', async () => {
    const vehicle = { slug: 'dacia-jogger-abcdef123456' };
    vi.mocked(loadPublicVehicle).mockResolvedValue({ status: 200, vehicle } as Awaited<
      ReturnType<typeof loadPublicVehicle>
    >);
    vi.mocked(loadRelatedVehicles).mockRejectedValue(new Error('offline'));
    expect(await load(event())).toEqual({ vehicle, relatedVehicles: [] });
  });
  it('streams the original result after the bounded wait without a second request', async () => {
    const vehicle = { slug: 'dacia-jogger-abcdef123456' };
    vi.mocked(loadPublicVehicle).mockResolvedValue({ status: 200, vehicle } as Awaited<
      ReturnType<typeof loadPublicVehicle>
    >);
    let resolve!: (vehicles: []) => void;
    const related = new Promise<[]>((done) => (resolve = done));
    vi.mocked(loadRelatedVehicles).mockReturnValue(related);
    vi.useFakeTimers();
    try {
      const firstResponse = load(event());
      await vi.advanceTimersByTimeAsync(120);
      const result = await firstResponse;
      expect(result).toMatchObject({ vehicle });
      expect(result?.relatedVehicles).toBeInstanceOf(Promise);
      resolve([]);
      expect(await result?.relatedVehicles).toEqual([]);
      expect(loadRelatedVehicles).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it.each([404, 503] as const)(
    'preserves %i instead of streaming a missing vehicle',
    async (status) => {
      vi.mocked(loadPublicVehicle).mockResolvedValue({ status, vehicle: null });
      vi.mocked(loadRelatedVehicles).mockResolvedValue([]);
      await expect(load(event())).rejects.toMatchObject({ status });
    },
  );
});
