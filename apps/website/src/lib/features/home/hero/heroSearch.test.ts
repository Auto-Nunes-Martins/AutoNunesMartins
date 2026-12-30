import { describe, expect, it } from 'vitest';
import { heroSearchUrl } from './heroSearch';
import { normalizeCatalogUi } from '$lib/catalogUiFilters';

const brands = [{ value: 'Audi', count: 2 }, { value: 'Land Rover', count: 1 }];
describe('home vehicle search', () => {
  it('omits empty fields, including native GET submissions', () => {
    expect(heroSearchUrl(' ', '', brands)).toBe('/viaturas');
    expect(normalizeCatalogUi(new URLSearchParams('q=&preco_max=')).toString()).toBe('');
    expect(normalizeCatalogUi(new URLSearchParams('q=&preco_max=20000')).toString()).toBe('preco_max=20000');
  });
  it('searches by exact brand, model, or a combination', () => {
    expect(heroSearchUrl('audi', '', brands)).toBe('/viaturas?marca=Audi');
    expect(heroSearchUrl(' A3 ', '15000', brands)).toBe('/viaturas?q=A3&preco_max=15000');
    expect(heroSearchUrl(' Audi   A3 ', '15000', brands)).toBe('/viaturas?marca=Audi&q=A3&preco_max=15000');
    expect(heroSearchUrl('land rover Discovery', '', brands)).toBe('/viaturas?marca=Land+Rover&q=Discovery');
    expect(heroSearchUrl('Audiovisual', '', brands)).toBe('/viaturas?q=Audiovisual');
  });
  it('uses the exact model option, preserving the make and budget without turning text into a model', () => {
    expect(heroSearchUrl({ brand: 'Audi', value: 'A3' }, '', brands)).toBe(
      '/viaturas?marca=Audi&modelo=A3',
    );
    expect(heroSearchUrl({ brand: 'Land Rover', value: 'Range Rover' }, '15000', brands)).toBe(
      '/viaturas?marca=Land+Rover&modelo=Range+Rover&preco_max=15000',
    );
    expect(heroSearchUrl('Audi A3', '', brands)).toBe('/viaturas?marca=Audi&q=A3');
  });
  it('supports just a budget and encodes free text safely', () => {
    expect(heroSearchUrl('', '20000', brands)).toBe('/viaturas?preco_max=20000');
    expect(heroSearchUrl('A+B & C', '', [])).toBe('/viaturas?q=A%2BB+%26+C');
  });
});
