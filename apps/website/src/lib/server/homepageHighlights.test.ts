import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://backend.test' }));
import { loadHomepageHighlights } from './homepageHighlights';
import { featuredItems, highlightSlides, publicHighlightsSchema } from '../homepageHighlights';
const slug = 'bmw-serie-3-123456abcdef';
const vehicle = {
  slug,
  brand: 'BMW',
  model: 'Série 3',
  year: 2022,
  fuel: 'DIESEL',
  mileage: 30000,
  price: '20000.00',
  currency: 'EUR',
  description: 'Approved',
  transmission: null,
  availability: 'AVAILABLE',
  photos: [`/api/public/vehicles/${slug}/photos/0`, `/api/public/vehicles/${slug}/photos/1`],
};
afterEach(() => vi.unstubAllGlobals());
describe('homepage highlights BFF', () => {
  it('uses the chosen photo and the real public detail route', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ configured: true, items: [{ vehicle, photoIndex: 1 }] }),
        ),
    );
    const slides = highlightSlides(await loadHomepageHighlights());
    expect(slides[0]).toMatchObject({
      href: `/viaturas/${slug}`,
      image: `/viaturas/${slug}/photos/1`,
      illustrative: false,
    });
  });
  it.each([
    { items: [] },
    { items: [{ vehicle, photoIndex: 20 }] },
    { items: [{ vehicle, photoIndex: 2 }] },
  ])('does not invent demo slides for empty or invalid results', async ({ items }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ configured: true, items })));
    expect(highlightSlides(await loadHomepageHighlights())).toEqual([]);
  });
  it('does not restore demos on a backend outage', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await loadHomepageHighlights()).toEqual({ configured: true, items: [] });
  });
});

describe('the stand selection in the homepage carousel', () => {
  const highlights = publicHighlightsSchema.parse({
    configured: true, items: [{ vehicle, photoIndex: 1 }],
  }).items;
  const selected = {
    ...highlights[0]!.vehicle, price: '19900.00', priceValidUntil: '2027-01-21T18:00:00.000Z',
  };
  const second = { ...selected, slug: 'mini-one-0123456789ab', photos: ['/api/public/vehicles/mini-one-0123456789ab/photos/0'] };

  it('keeps the existing order and photo, includes each selection once and retains its price term', () => {
    const items = featuredItems(highlights, [second, selected, second]);
    expect(items.map(i => [i.vehicle.slug, i.photoIndex])).toEqual([[slug, 1], [second.slug, 0]]);
    expect(items[0]!.vehicle).toMatchObject({ price: selected.price, priceValidUntil: selected.priceValidUntil });
    expect(highlights[0]!.vehicle.price).toBe(vehicle.price);
  });

  it('uses the selection on its own and leaves empty and unphotographed inventories alone', () => {
    expect(featuredItems([], [selected])[0]).toMatchObject({ vehicle: selected, photoIndex: 0 });
    expect(featuredItems(highlights, [])).toBe(highlights);
    expect(featuredItems([], [{ ...selected, photos: [] }])).toEqual([]);
  });
});
