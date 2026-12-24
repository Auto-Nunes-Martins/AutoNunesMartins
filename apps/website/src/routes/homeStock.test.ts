import { afterEach, expect, it, vi } from 'vitest';
import { filterHomeStock } from '$lib/features/home/filterHomeStock';
import { emptyStock, publicCard, type PublicVehicle } from '$lib/publicVehicles';
import { load } from './+page.server';

vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://backend.test' }));
afterEach(() => vi.unstubAllGlobals());

const vehicles = Array.from(
  { length: 6 },
  (_, index): PublicVehicle => ({
    slug: `test-${String(index).padStart(12, '0')}`,
    brand: index % 2 ? 'BMW' : 'Ford',
    model: 'Test',
    year: 2018 + index,
    fuel: 'DIESEL',
    mileage: index === 0 ? null : 10000 - index,
    price: index === 0 ? null : `${10000 + index}.00`,
    currency: 'EUR',
    description: null,
    transmission: null,
    availability: index === 0 ? 'RESERVED' : 'AVAILABLE',
    photos: [],
  }),
);

it('requests publication order on the homepage and links the first five in response order', async () => {
  const queries: URLSearchParams[] = [];
  vi.stubGlobal('fetch', async (url: URL) => {
    if (url.pathname !== '/api/public/vehicles') return new Response(null, { status: 404 });
    queries.push(url.searchParams);
    return Response.json({
      ...emptyStock('ready').catalog,
      items: vehicles,
      total: vehicles.length,
      totalPages: 1,
      pageSize: 30,
    });
  });
  const data = await load({ setHeaders: vi.fn() } as unknown as Parameters<typeof load>[0]);
  if (!data) throw new Error('Expected homepage data');
  expect(queries.map((params) => Object.fromEntries(params))).toEqual([
    { ordem: 'publicacao_desc', pageSize: '30' },
  ]);
  const cards = filterHomeStock(data.stock.catalog.items.map(publicCard), '', '', 'relevancia');
  expect(cards.map((card) => card.href)).toEqual(
    vehicles.slice(0, 5).map((vehicle) => `/viaturas/${vehicle.slug}`),
  );
});

it('applies local filters and explicit orders before taking five and restores publication order', () => {
  const cards = vehicles.map(publicCard);
  cards[4]!.promotion = {
    referencePrice: '12000.00',
    startsAt: '2026-01-01T00:00:00Z',
    endsAt: '2026-01-02T00:00:00Z',
  };
  expect(filterHomeStock(cards, 'BMW', '2020', 'relevancia')).toEqual([cards[3], cards[5]]);
  for (const order of ['preco_desc', 'ano', 'km'])
    expect(filterHomeStock(cards, '', '', order)[0]).toBe(cards[5]);
  expect(filterHomeStock(cards, '', '', 'preco_asc')[0]).toBe(cards[1]);
  expect(filterHomeStock(cards, '', '', 'desconto_desc')[0]).toBe(cards[4]);
  expect(filterHomeStock(cards, '', '', 'relevancia')[0]?.id).toBe(vehicles[0]!.slug);
});
