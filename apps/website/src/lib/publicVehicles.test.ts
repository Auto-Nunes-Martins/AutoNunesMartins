import { describe, expect, it } from 'vitest';
import { catalogPlaceholder } from './localAssets';
import {
  emptyStock,
  publicVehicleSchema,
  publicCatalogSchema,
  publicCard,
  publicCatalogSeo,
  formatVehiclePrice,
  promotionSaving,
  publicMileage,
  publicPhoto,
} from './publicVehicles';

export const vehicle = {
  slug: 'bmw-serie-1-2019-012345abcdef',
  brand: 'BMW',
  model: 'Série 1',
  year: 2019,
  fuel: 'DIESEL',
  mileage: 75000,
  price: '21900.25',
  currency: 'EUR',
  description: 'Descrição aprovada',
  transmission: null,
  availability: 'AVAILABLE',
  photos: ['/api/public/vehicles/bmw-serie-1-2019-012345abcdef/photos/0'],
};
describe('Public website projection', () => {
  it('shows the exact saving in euros, including cents, instead of a rounded percentage', () => {
    expect(promotionSaving('23900.00', '21510.00')).toBe(2390);
    expect(promotionSaving('100.10', '99.99')).toBe(0.11);
    expect(promotionSaving('23900.00', '21399.50')).toBe(2500.5);
    expect(promotionSaving('100.00', null)).toBe(0);
    expect(promotionSaving('100.00', '120.00')).toBe(0);
  });
  it('keeps an unknown odometer distinct from a recorded zero in cards', () => {
    const unknown = publicVehicleSchema.parse({ ...vehicle, mileage: null });
    const zero = publicVehicleSchema.parse({ ...vehicle, mileage: 0 });
    expect(publicMileage(publicCard(unknown).km)).toBe('Sob consulta');
    expect(publicMileage(publicCard(zero).km)).toBe('0 km');
  });
  it('uses fresh approved identities for the photo URL while keeping the vehicle address', () => {
    const first = publicVehicleSchema.parse({
      ...vehicle,
      photos: [vehicle.photos[0] + '?v=' + 'a'.repeat(64)],
    });
    const replaced = publicVehicleSchema.parse({
      ...vehicle,
      photos: [vehicle.photos[0] + '?v=' + 'b'.repeat(64)],
    });
    expect(publicPhoto(first, 0)).toBe(`/viaturas/${vehicle.slug}/photos/0?v=${'a'.repeat(64)}`);
    expect(publicCard(first).image).not.toBe(publicCard(replaced).image);
    expect(publicCard(first).href).toBe(publicCard(replaced).href);
    for (const suffix of [
      '?v=bad',
      '?v=' + 'a'.repeat(64) + '&token=secret',
      '?v=' + 'a'.repeat(64) + '&v=' + 'b'.repeat(64),
    ])
      expect(
        publicVehicleSchema.safeParse({ ...vehicle, photos: [vehicle.photos[0] + suffix] }).success,
      ).toBe(false);
  });
  it('keeps explicit version separate without guessing from existing model names', () => {
    const existing = publicCard(
      publicVehicleSchema.parse({ ...vehicle, model: 'A3 1.6 TDI S-line' }),
    );
    expect(existing.model).toBe('A3 1.6 TDI S-line');
    expect(existing.version).toBe('');
    const approved = publicCard(
      publicVehicleSchema.parse({ ...vehicle, specifications: { version: '  1.6 TDI S-line  ' } }),
    );
    expect(approved.version).toBe('1.6 TDI S-line');
    expect(approved.href).toBe(existing.href);
    expect(approved.model).toBe(vehicle.model);
    expect(
      publicVehicleSchema.safeParse({ ...vehicle, specifications: { version: 'x'.repeat(161) } })
        .success,
    ).toBe(false);
  });
  it('keeps unknown price distinct from zero and supports photo-free reserved listings', () => {
    const parsed = publicVehicleSchema.parse({
      ...vehicle,
      price: null,
      photos: [],
      availability: 'RESERVED',
    });
    expect(publicCard(parsed).price).toBeNull();
    expect(formatVehiclePrice(parsed.price)).toBe('Preço sob consulta');
    expect(publicCard(parsed).category).toBe('Reservada');
    expect(publicVehicleSchema.safeParse({ ...vehicle, price: '0.00' }).success).toBe(false);
    expect(publicCard(publicVehicleSchema.parse(vehicle)).category).toBe('');
  });
  it('strips private or future fields at both vehicle and list boundaries', () => {
    const parsed = publicVehicleSchema.parse({
      ...vehicle,
      vin: 'PRIVATE',
      purchasePrice: 1,
      customer: { nif: 'SECRET' },
    });
    expect(parsed).toEqual(vehicle);
    const list = publicCatalogSchema.parse({
      ...emptyStock('ready').catalog,
      items: [parsed],
      total: 1,
      privateNotes: 'SECRET',
    });
    expect(JSON.stringify(list)).not.toMatch(/PRIVATE|SECRET|purchasePrice|privateNotes/);
  });
  it.each([
    'https://storage.example/private?token=secret',
    '/api/vehicles/private',
    '//evil.example/a',
    '/api/public/vehicles/other/photos/0',
  ])('rejects non-allowlisted photo %s', (photo) => {
    expect(publicVehicleSchema.safeParse({ ...vehicle, photos: [photo] }).success).toBe(false);
  });
  it.each(['SOLD', 'DRAFT', 'DELIVERED', 'DOCS_PENDING'])(
    'rejects availability %s',
    (availability) => {
      expect(publicVehicleSchema.safeParse({ ...vehicle, availability }).success).toBe(false);
    },
  );
  it('uses stable detail/photo URLs, preserves cents and never invents equipment', () => {
    const card = publicCard(publicVehicleSchema.parse(vehicle));
    expect(card.href).toBe(`/viaturas/${vehicle.slug}`);
    expect(card.image).toBe(`${card.href}/photos/0`);
    expect(card).not.toHaveProperty('power');
    expect(card).not.toHaveProperty('transmission');
    expect(formatVehiclePrice(card.price)).toContain('900,25');
  });
  it('does not substitute a demo car for a missing approved photo', () => {
    const card = publicCard(
      publicVehicleSchema.parse({ ...vehicle, photos: [], availability: 'RESERVED' }),
    );
    expect(card.image).toBe(catalogPlaceholder);
    expect(card.category).toBe('Reservada');
  });
  it.each(['ready', 'invalid', 'unavailable'] as const)(
    'has no fallback stock and noindexes empty %s',
    (status) => {
      const stock = emptyStock(status);
      expect(stock.catalog.items).toEqual([]);
      expect(publicCatalogSeo(new URLSearchParams(), 'https://stand.example', stock).noindex).toBe(
        true,
      );
    },
  );
  it('uses API facets and totals for SEO without prototype brands', () => {
    const stock = emptyStock('ready');
    stock.catalog.items = [publicVehicleSchema.parse(vehicle)];
    stock.catalog.total = 2;
    stock.catalog.page = 2;
    stock.catalog.totalPages = 2;
    stock.catalog.facets.brands = [{ value: 'BMW', count: 1 }];
    stock.catalog.facets.models = [{ brand: 'BMW', value: 'Série 1', count: 1 }];
    const seo = publicCatalogSeo(
      new URLSearchParams('marca=BMW&modelo=Série+1&pagina=2'),
      'https://stand.example',
      stock,
    );
    expect(seo.heading).toBe('A nossa seleção BMW Série 1');
    expect(seo.title).toBe('BMW Série 1 usados em Castelo Branco · Página 2 — Auto Nunes Martins');
    expect(seo.description).toContain('Página 2. Procura um BMW Série 1 usado em Castelo Branco?');
    expect(seo.description).toContain('o ano, a quilometragem, o preço e as fotografias');
    expect(seo.description).not.toMatch(/\d+ resultado/);
    expect(seo.noindex).toBe(false);
    expect(seo.canonical).toContain('pagina=2');
    expect(
      publicCatalogSeo(new URLSearchParams('marca=Porsche'), 'https://stand.example', stock)
        .noindex,
    ).toBe(true);
  });
});

it('uses only the principal photo card crop, with an unchanged fallback for legacy detail coordinates', () => {
  const detail = { desktop: { x: 50, y: 90 }, mobile: { x: 50, y: 95 } },
    card = { desktop: { x: 50, y: 15 }, mobile: { x: 50, y: 25 } };
  const legacy = publicVehicleSchema.parse({ ...vehicle, galleryFraming: [detail] });
  expect(publicCard(legacy).cardFraming).toBeUndefined();
  const both = publicVehicleSchema.parse({ ...vehicle, galleryFraming: [{ ...detail, card }] });
  expect(publicCard(both).cardFraming).toEqual(card);
  expect(both.galleryFraming?.[0]?.desktop).toEqual(detail.desktop);
  expect(
    publicCard({ ...both, galleryFraming: [detail, { ...detail, card }] }).cardFraming,
  ).toBeUndefined();
  expect(
    publicCard({ ...both, galleryFraming: [{ ...detail, card: null }] }).cardFraming,
  ).toBeUndefined();
});
