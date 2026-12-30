import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://public-backend.test:3001' }));
import {
  loadPublicCampaigns,
  loadPublicStock,
  loadPublicVehicle,
  loadRelatedVehicles,
  publicRequest,
} from './publicVehicles';
import { emptyStock, type PublicVehicle } from '../publicVehicles';

afterEach(() => vi.unstubAllGlobals());
describe('Public BFF without CRM authentication', () => {
  it('accepts only the minimal archived identity on a real 404, without stale fallback', async () => {
    const slug = 'bmw-2019-012345abcdef';
    const unavailableVehicle = {
      slug,
      brand: 'BMW',
      model: 'Série 1',
      year: 2019,
      photo: `/viaturas/${slug}/indisponivel/foto`,
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { unavailableVehicle: { ...unavailableVehicle, vin: 'PRIVATE', price: 'PRIVATE' } },
            { status: 404 },
          ),
        )
        .mockResolvedValueOnce(Response.json({ unavailableVehicle }, { status: 503 }))
        .mockResolvedValueOnce(Response.json({}, { status: 404 })),
    );
    expect(await loadPublicVehicle(slug)).toEqual({
      status: 404,
      vehicle: null,
      unavailableVehicle,
    });
    expect(await loadPublicVehicle(slug)).toEqual({ status: 503, vehicle: null });
    expect(await loadPublicVehicle(slug)).toEqual({ status: 404, vehicle: null });
  });
  it.each(['https://private.test/photo', '/viaturas/another-012345abcdef/indisponivel/foto'])(
    'rejects a substituted unavailableVehicle photo address %s',
    async (photo) => {
      const slug = 'bmw-2019-012345abcdef';
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            Response.json(
              { unavailableVehicle: { slug, brand: 'BMW', model: 'Série 1', year: 2019, photo } },
              { status: 404 },
            ),
          ),
      );
      expect(await loadPublicVehicle(slug)).toEqual({ status: 404, vehicle: null });
    },
  );
  it.each([0, 1, 3, 5])(
    'accepts %i real related vehicles without filling empty slots',
    async (count) => {
      const rows = Array.from({ length: count }, (_, i) => ({
        slug: `car-${String(i).padStart(12, 'a')}`,
        brand: 'Marca',
        model: 'Modelo',
        year: 2023,
        fuel: 'GASOLINE',
        mileage: 20000,
        price: '20000.00',
        currency: 'EUR',
        description: null,
        transmission: null,
        availability: 'AVAILABLE',
        photos: [],
      }));
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(rows)));
      expect(await loadRelatedVehicles('source-012345abcdef')).toEqual(rows);
    },
  );
  it('rejects a model without a brand before fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await loadPublicStock(new URLSearchParams('modelo=A3'))).status).toBe('invalid');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('requests only the public API with no forwarded cookies or authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    await publicRequest('?marca=BMW');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('http://public-backend.test:3001/api/public/vehicles?marca=BMW');
    expect(init.headers).toEqual({ accept: 'application/json' });
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('error');
    expect(init.cache).toBe('no-store');
  });
  it.each([400, 404, 500, 503])('does not substitute mock inventory on HTTP %i', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })));
    const result = await loadPublicStock(new URLSearchParams());
    expect(result.catalog.items).toEqual([]);
    expect(result.status).toBe(status === 400 ? 'invalid' : 'unavailable');
  });
  it('preserves repeated and unknown filters for rejection by the API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 400 }));
    vi.stubGlobal('fetch', fetchMock);
    await loadPublicStock(new URLSearchParams('marca=BMW&marca=Audi&vin=not-allowed'));
    expect(String(fetchMock.mock.calls[0]![0])).toContain('marca=BMW&marca=Audi&vin=not-allowed');
  });
  it('preserves catalogue pagination and page size', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(emptyStock('ready').catalog));
    vi.stubGlobal('fetch', fetchMock);
    expect(
      (await loadPublicStock(new URLSearchParams('marca=BMW&pagina=8&pageSize=30'))).status,
    ).toBe('ready');
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain('pageSize=30');
    expect(url).toContain('pagina=8');
  });
  it('treats network failure and malformed public responses as unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect((await loadPublicStock(new URLSearchParams())).status).toBe('unavailable');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ items: [{ vin: 'PRIVATE' }] })),
    );
    expect((await loadPublicStock(new URLSearchParams())).status).toBe('unavailable');
  });
  it('rejects legacy/demo identifiers before making a backend request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await loadPublicVehicle('demo-bmw-serie-1')).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('distinguishes not-published from unavailable details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    expect((await loadPublicVehicle('bmw-2019-012345abcdef')).status).toBe(404);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    expect((await loadPublicVehicle('bmw-2019-012345abcdef')).status).toBe(503);
  });
});

describe('homepage campaigns', () => {
  const offer = (from = -60000, to = 60000): PublicVehicle => ({
    slug: 'example-012345abcdef',
    brand: 'Marca',
    model: 'Modelo',
    year: 2020,
    fuel: 'GASOLINE',
    mileage: 45000,
    price: '19000.00',
    currency: 'EUR',
    description: null,
    transmission: null,
    availability: 'AVAILABLE',
    photos: [],
    promotion: {
      referencePrice: '20000.00',
      startsAt: new Date(Date.now() + from).toISOString(),
      endsAt: new Date(Date.now() + to).toISOString(),
    },
  });
  const stock = (...items: PublicVehicle[]) => {
    const snapshot = emptyStock('ready');
    snapshot.catalog.items = items;
    return Promise.resolve(snapshot);
  };

  it('keeps only ongoing discounts in the public catalogue if the campaign service fails', async () => {
    const live = offer();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    const snapshot = stock(
      live,
      offer(-90000, -1000),
      offer(20000, 30000),
      { ...live, promotion: undefined },
      { ...live, availability: 'RESERVED' },
    );
    expect(await loadPublicCampaigns(snapshot)).toEqual({ items: [live], selection: [] });
  });

  it('never restores a campaign the service has removed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ items: [] })));
    expect(await loadPublicCampaigns(stock(offer()))).toEqual({ items: [], selection: [] });
  });

  it('protects the stand order and the live offers even if the separate selection is malformed', async () => {
    const first = offer();
    const second = { ...offer(), slug: 'second-012345abcdef' };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({
            items: [second, first, offer(-20000, -1000)],
            selection: [{ broken: true }],
          }),
        ),
    );
    expect(await loadPublicCampaigns(stock(first))).toEqual({
      items: [second, first],
      selection: [],
    });
  });
});
