import { describe, expect, it } from 'vitest';
import {
  invoiceResult,
  matchingAreas,
  rememberSearchHit,
  safeSearchHit,
  searchDetail,
  searchShortcuts,
  vehicleResult,
} from './searchNavigation';
describe('search context', () => {
  it('separates the plate only in the invoice description and preserves the official number', () => {
    const hit = {
      id: 'one',
      href: '/vendas/one?secao=documentos#ficheiros',
      primary: 'FT 32-CL-15',
      secondary: 'Land Rover Range Rover Evoque XX-43-ZZ',
    };
    expect(invoiceResult(hit)).toEqual({
      model: 'Land Rover Range Rover Evoque',
      plate: 'XX-43-ZZ',
    });
    expect(invoiceResult({ ...hit, secondary: 'Peugeot 208 · 12-AB-34' })?.plate).toBe('12-AB-34');
    expect(invoiceResult({ ...hit, secondary: 'Mazda CX-30' })).toBeUndefined();
    expect(invoiceResult({ ...hit, href: '/clientes/one' })).toBeUndefined();
    expect(hit.primary).toBe('FT 32-CL-15');
  });
  it('distinguishes vehicle identity, multi-word makes and the VIN fallback from other results', () => {
    const bmw = {
      id: 'one',
      brand: 'BMW',
      primary: 'BMW Série 3',
      secondary: '2022 · Matrícula 52-PA-15 · AVAILABLE',
      href: '/viaturas/one',
    };
    expect(vehicleResult(bmw)).toMatchObject({
      brand: 'BMW',
      year: '2022',
      plate: '52-PA-15',
      label: 'Disponível',
    });
    expect(
      vehicleResult({
        ...bmw,
        brand: 'Land Rover',
        primary: 'Land Rover Discovery',
        secondary: '2020 · VIN ABC123 · RESERVED',
      }),
    ).toMatchObject({ brand: 'Land Rover', plate: '', vin: 'ABC123', label: 'Reservada' });
    expect(vehicleResult({ ...bmw, secondary: '52-PA-15' })).toBeUndefined();
    expect(vehicleResult({ ...bmw, href: '/vendas/one' })).toBeUndefined();
  });
  it('translates status codes only in the corresponding result type', () => {
    const hit = {
      id: 'one',
      primary: 'BMW Série 3',
      secondary: '2022 · Matrícula 52-PA-15 · AVAILABLE',
    };
    expect(searchDetail({ ...hit, href: '/viaturas/one' })).toBe(
      '2022 · Matrícula 52-PA-15 · Disponível',
    );
    expect(searchDetail({ ...hit, href: '/vendas/one' })).toBe(hit.secondary);
    expect(
      searchDetail({ ...hit, href: '/tarefas/one/editar', secondary: 'HIGH · IN PROGRESS' }),
    ).toBe('Em curso · Prioridade alta');
    expect(searchDetail({ ...hit, href: '/clientes/one', secondary: null })).toBe('');
  });
  it('offers real internal navigation without inventing records', () => {
    expect(searchShortcuts.length).toBeGreaterThan(0);
    expect(searchShortcuts.every(safeSearchHit)).toBe(true);
  });
  it('keeps the previous name discoverable through the normal, labelled destination', () => {
    for (const term of ['oportunidade', ' OPORTUNIDADES ', 'Pedidos']) {
      expect(matchingAreas(term)).toEqual([
        expect.objectContaining({ primary: 'Pedidos', href: '/oportunidades' }),
      ]);
    }
    expect(matchingAreas('oportunidade de compra')).toEqual([]);
    expect(matchingAreas('/viaturas')).toEqual([]);
  });
  it('rejects external, protocol-relative and backslash routes', () => {
    for (const href of ['https://outside.invalid', '//outside.invalid', '/viaturas\\other'])
      expect(safeSearchHit({ id: 'bad', primary: 'bad', secondary: null, href })).toBe(false);
  });
  it('deduplicates recent navigation and bounds the in-memory list', () => {
    let recent = [] as typeof searchShortcuts;
    for (let i = 0; i < 10; i++)
      recent = rememberSearchHit(recent, {
        id: String(i),
        primary: 'Fixture',
        secondary: null,
        href: `/viaturas/${i}`,
      });
    expect(recent).toHaveLength(6);
    recent = rememberSearchHit(recent, recent[3]!);
    expect(new Set(recent.map((hit) => hit.href)).size).toBe(6);
  });
});
