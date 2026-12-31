import { describe, expect, it } from 'vitest';
import { canClearCatalog, catalogUiParams, catalogYearOptions, normalizeCatalogUi, splitCatalogParams } from './catalogUiFilters';

describe('visible public catalog filters', () => {
  it('offers clear only for non-default stock parameters, including edits and invalid values', () => {
    const defaults = new URLSearchParams('ref=home&ordem=relevancia&pagina=1&pageSize=9&q=');
    expect(canClearCatalog(defaults)).toBe(false);
    expect(canClearCatalog(new URLSearchParams('pagina=2'))).toBe(false);
    for (const change of ['marca=Audi&modelo=A3', 'ordem=km', 'q=Fiat', 'pagina=2&marca=Audi', 'pagina=invalid', 'pageSize=12',
      'ano_min=2018', 'preco_max=-1', 'combustivel=DIESEL', 'marca=&marca=']) {
      expect(canClearCatalog(new URLSearchParams(change))).toBe(true);
    }
    const edit = catalogUiParams(defaults, 'preco_max', '15000');
    expect(canClearCatalog(edit)).toBe(true);
    expect(canClearCatalog(catalogUiParams(edit, 'preco_max', ''))).toBe(false);
    expect(canClearCatalog(splitCatalogParams(edit).extras)).toBe(false);
  });
  it('accepts empty native form fields without concealing repeated filters', () => {
    const params = new URLSearchParams('q=&marca=Audi&ano_min=&combustivel=&ordem=&preco_max=15000');
    expect(normalizeCatalogUi(params).toString()).toBe('marca=Audi&preco_max=15000');
    expect(normalizeCatalogUi(new URLSearchParams('marca=&marca=Audi')).getAll('marca')).toEqual(['', 'Audi']);
  });
  it('changes discount ordering while retaining filters and resetting pagination', () => {
    const selected = catalogUiParams(new URLSearchParams('marca=Audi&pagina=3'), 'ordem', 'desconto_desc');
    expect(selected.toString()).toBe('marca=Audi&ordem=desconto_desc');
    expect(normalizeCatalogUi(selected).toString()).toBe(selected.toString());
  });
  it('keeps arbitrary campaign data separate when editing and clearing filters', () => {
    const original = new URLSearchParams('tag=a&preco_max=10000&tag=b&new%5B%5D=x&pagina=2');
    const changed = catalogUiParams(original, 'marca', 'Audi');
    const { filters, extras } = splitCatalogParams(changed);
    expect(filters.toString()).toBe('preco_max=10000&marca=Audi');
    expect(extras.toString()).toBe('tag=a&tag=b&new%5B%5D=x');
    expect(splitCatalogParams(extras).filters.size).toBe(0);
    expect(original.toString()).toBe('tag=a&preco_max=10000&tag=b&new%5B%5D=x&pagina=2');
  });
  it('removes invisible filters and resets the page while keeping extra URL parameters', () => {
    const clean = normalizeCatalogUi(
      new URLSearchParams(
        'marca=Audi&modelo=A3&preco_min=1000&preco_max=30000&km_min=1&km_max=50000&transmissao=MANUAL&combustivel=DIESEL&pagina=2&unknown=x',
      ),
    );
    expect(clean.toString()).toBe('marca=Audi&modelo=A3&preco_max=30000&combustivel=DIESEL&unknown=x');
  });
  it('keeps a model on refinement but not after changing or removing the make', () => {
    const current = new URLSearchParams('marca=Audi&modelo=A3&pagina=2&ref=home');
    const refined = catalogUiParams(current, 'preco_max', '12500');
    expect(splitCatalogParams(refined).filters.toString()).toBe('marca=Audi&modelo=A3&preco_max=12500');
    expect(splitCatalogParams(refined).extras.toString()).toBe('ref=home');
    expect(catalogUiParams(current, 'marca', 'BMW').toString()).toBe('marca=BMW&ref=home');
    expect(catalogUiParams(current, 'marca', '').toString()).toBe('ref=home');
  });
  it('sets only the inclusive minimum year and clears it through the single chip', () => {
    const selected = catalogUiParams(new URLSearchParams('marca=Audi&pagina=2'), 'ano_min', '2022');
    expect(selected.toString()).toBe('marca=Audi&ano_min=2022');
    expect(catalogUiParams(selected, 'ano_min', '').toString()).toBe('marca=Audi');
  });
  it.each(['ano_min=2020&ano_max=2024', 'ano_min=2020&ano_max=2020'])(
    'retains the minimum and removes obsolete upper bounds: %s',
    (query) => {
      expect(normalizeCatalogUi(new URLSearchParams(query + '&pagina=3')).toString()).toBe(
        'ano_min=2020',
      );
    },
  );
  it('retains minimum years and pagination without normalization loops', () => {
    const params = new URLSearchParams('ano_min=2023&pagina=2');
    expect(normalizeCatalogUi(params).toString()).toBe(params.toString());
  });
  it('removes an upper-bound-only legacy filter without inventing a lower bound', () => {
    expect(normalizeCatalogUi(new URLSearchParams('ano_max=2024&pagina=2')).toString()).toBe('');
  });
  it('offers descending years within API bounds and keeps the selected year visible on empty results', () => {
    expect(catalogYearOptions({ min: 2021, max: 2023 }).map((x) => x.value)).toEqual([
      '2023',
      '2022',
      '2021',
    ]);
    expect(catalogYearOptions({ min: null, max: null }, '2020')).toEqual([
      { value: '2020', label: '2020' },
    ]);
    expect(catalogYearOptions({ min: null, max: null })).toEqual([]);
  });
});
