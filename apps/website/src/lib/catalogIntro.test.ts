import { describe, expect, it } from 'vitest';
import { catalogSummary } from './catalogIntro';
import { emptyStock, publicCatalogSeo, type PublicVehicle } from './publicVehicles';

const a3: PublicVehicle = {
  slug: 'audi-a3-2014-012345abcdef',
  brand: 'Audi',
  model: 'A3',
  year: 2014,
  fuel: 'DIESEL',
  mileage: 166000,
  price: '11950.00',
  photos: ['photo'],
  transmission: 'MANUAL',
  currency: 'EUR',
  availability: 'AVAILABLE',
  description: null,
};
const newer = { ...a3, year: 2015, mileage: 199000 };
const a1 = { ...a3, model: 'A1' };
function view(query: string, items: PublicVehicle[], total = items.length) {
  const stock = emptyStock('ready');
  Object.assign(stock.catalog, { items, total, totalPages: total > items.length ? 2 : 1 });
  stock.catalog.facets.brands = items.map(({ brand }) => ({ value: brand, count: 1 }));
  stock.catalog.facets.models = items.map(({ brand, model }) => ({ brand, value: model, count: 1 }));
  const params = new URLSearchParams(query);
  const seo = publicCatalogSeo(params, 'https://stand.example', stock);
  return { ...seo, summary: catalogSummary(params, stock, seo.label) };
}

describe('catalogue introduction and search metadata', () => {
  it('separates the visible selection from local search titles', () => {
    const all = view('', [a3, a1, newer]);
    const brand = view('marca=audi', [a3, a1, newer]);
    const model = view('marca=Audi&modelo=A3', [newer, a3]);
    expect(all.heading).toBe('Viaturas disponíveis');
    expect(all.title).toBe('Carros usados em Castelo Branco — Auto Nunes Martins');
    expect(brand.heading).toBe('A nossa seleção Audi');
    expect(brand.title).toBe('Audi usados em Castelo Branco — Auto Nunes Martins');
    expect(brand.summary).toContain('o A1 e o A3');
    expect(model.heading).toBe('A nossa seleção Audi A3');
    expect(model.title).toBe('Audi A3 usados em Castelo Branco — Auto Nunes Martins');
    expect(model.summary.replace(/\s/g, ' ')).toBe(
      'O exemplar de 2014 tem 166 000 km e o de 2015 tem 199 000 km.',
    );
    expect(new Set([all.description, brand.description, model.description]).size).toBe(3);
    for (const meta of [all, brand, model]) {
      expect(meta.description).toContain('Castelo Branco');
      expect(meta.heading).not.toContain('usados');
      expect(meta.noindex).toBe(false);
    }
  });

  it('uses the facet spelling and avoids repeated makes in models', () => {
    const meta = view('marca=citroën&modelo=citroën+C4', [
      { ...a3, brand: 'Citroën', model: 'Citroën C4' },
    ]);
    expect(meta.label).toBe('Citroën C4');
    expect(meta.canonical).toContain('marca=citro%C3%ABn&modelo=citro%C3%ABn+C4');
    expect(meta.summary).toContain('Citroën C4 de 2014');
  });

  it('never extrapolates from an incomplete page or promises missing facts', () => {
    expect(view('marca=Audi', [a1, a3], 12).summary).not.toMatch(/A1|A3/);
    const single = view('marca=Audi&modelo=A3&preco_max=12500', [
      { ...a3, availability: 'RESERVED', mileage: null, price: null, photos: [] },
    ]);
    expect(single.summary).toContain('reservada');
    expect(single.description).not.toMatch(/preço|quilometragem|fotografias/);
    expect(single.noindex).toBe(true);
  });

  it('keeps free text and unknown models out of copy and search metadata', () => {
    const search = view('q=privado', [a3]);
    const empty = view('marca=Audi&modelo=privado', []);
    for (const meta of [search, empty]) {
      expect([meta.heading, meta.summary, meta.title, meta.description].join(' ')).not.toContain('privado');
      expect(meta.noindex).toBe(true);
    }
    expect(empty.heading).toBe('Sem resultados');
    expect(empty.title).toContain('Pesquisa sem resultados');
  });
});
