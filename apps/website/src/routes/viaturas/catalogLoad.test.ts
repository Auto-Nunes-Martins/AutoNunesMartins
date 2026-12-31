import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyStock, type PublicVehicle } from '$lib/publicVehicles';
vi.mock('$lib/server/publicVehicles', () => ({ loadPublicStock: vi.fn() }));
vi.mock('$lib/server/publicBrands', () => ({ loadPublicBrands: vi.fn() }));
import { loadPublicStock } from '$lib/server/publicVehicles';
import { loadPublicBrands } from '$lib/server/publicBrands';
import { load } from './+page.server';
const run = (query: string) =>
  load({
    url: new URL(`https://example.test/viaturas${query}`),
    setHeaders: vi.fn(),
  } as unknown as Parameters<typeof load>[0]);
const brandDirectory = {
  status: 'ready' as const,
  brands: [
    { value: 'Audi', count: 2 },
    { value: 'Volkswagen', count: 1 },
  ],
};
beforeEach(() => {
  vi.mocked(loadPublicStock).mockReset();
  vi.mocked(loadPublicBrands).mockReset().mockResolvedValue(brandDirectory);
});
describe('catalogue URL restoration', () => {
  it.each([
    [
      'preco_max=10000&gad_source=1&gad_campaignid=42&gbraid=example',
      'preco_max=10000',
      'preco_max=11000&pageSize=1',
    ],
    ['utm_source=google&future_tag=x&future_tag=y&extra%5B%5D=1', ''],
    [
      'marca=Audi&fbclid=example&ordem=preco_asc&pagina=2&pageSize=9',
      'marca=Audi&ordem=preco_asc&pagina=2&pageSize=9',
    ],
    ['marca=Audi&modelo=A3&tracking=site', 'marca=Audi&modelo=A3'],
    ['marca=Audi&modelo=A3&modelo=A1', 'marca=Audi&modelo=A3&modelo=A1'],
    ['tag=x&q=BMW&combustivel=DIESEL&tag=y', 'q=BMW&combustivel=DIESEL'],
    ['preco_max=bad&tracking=1&preco_max=10000', 'preco_max=bad&preco_max=10000'],
  ])('passes only catalogue fields to stock without redirecting %s', async (query, ...expected) => {
    vi.mocked(loadPublicStock).mockResolvedValue(emptyStock('ready'));
    await run('?' + query);
    expect(vi.mocked(loadPublicStock).mock.calls.map(([params]) => params.toString())).toEqual(
      expected,
    );
  });

  it('keeps campaign parameters on a necessary pagination redirect', async () => {
    const stock = emptyStock('ready');
    Object.assign(stock.catalog, { page: 8, totalPages: 2, total: 14 });
    vi.mocked(loadPublicStock).mockResolvedValue(stock);
    await expect(run('?marca=Audi&tracking=one&pagina=8&tracking=two')).rejects.toMatchObject({
      status: 307,
      location: '/viaturas?marca=Audi&tracking=one&pagina=2&tracking=two',
    });
  });
  it('loads year choices without the selected year so the dropdown can change directly to another year', async () => {
    const selected = emptyStock('ready');
    selected.catalog.facets.year = { min: 2022, max: 2022 };
    const choices = emptyStock('ready');
    choices.catalog.facets.year = { min: 2020, max: 2024 };
    vi.mocked(loadPublicStock).mockResolvedValueOnce(selected).mockResolvedValueOnce(choices);
    expect(await run('?marca=Audi&ano_min=2022&new_campaign=1')).toEqual({
      stock: selected,
      catalogYearRange: { min: 2020, max: 2024 },
      brandDirectory,
    });
    expect(vi.mocked(loadPublicStock).mock.calls[0]?.[0].toString()).toBe(
      'marca=Audi&ano_min=2022',
    );
    expect(vi.mocked(loadPublicStock).mock.calls[1]?.[0].toString()).toBe('marca=Audi');
  });
  it('restores old exact-year links as minimum-year links without an obsolete upper bound', async () => {
    await expect(run('?marca=Audi&ano_min=2022&ano_max=2022&pagina=2')).rejects.toMatchObject({
      status: 307,
      location: '/viaturas?marca=Audi&ano_min=2022',
    });
    expect(loadPublicStock).not.toHaveBeenCalled();
  });
  it('normalizes orphan model URLs without querying independent models', async () => {
    await expect(run('?modelo=A3&pagina=2&preco_max=30000')).rejects.toMatchObject({
      status: 307,
      location: '/viaturas?preco_max=30000',
    });
    expect(loadPublicStock).not.toHaveBeenCalled();
  });
  it('restores a page beyond stock to the last existing page', async () => {
    const stock = emptyStock('ready');
    Object.assign(stock.catalog, { page: 8, totalPages: 2, total: 14 });
    vi.mocked(loadPublicStock).mockResolvedValue(stock);
    await expect(run('?marca=Audi&pagina=8')).rejects.toMatchObject({
      status: 307,
      location: '/viaturas?marca=Audi&pagina=2',
    });
  });
  it('returns a temporary failure instead of an indexable HTTP 200 during an API outage', async () => {
    vi.mocked(loadPublicStock).mockResolvedValue(emptyStock('unavailable'));
    const setHeaders = vi.fn();
    await expect(
      load({ url: new URL('https://example.test/viaturas'), setHeaders } as unknown as Parameters<
        typeof load
      >[0]),
    ).rejects.toMatchObject({ status: 503 });
    expect(setHeaders).toHaveBeenCalledWith({ 'retry-after': '120' });
  });
  it.each(['invalid', 'ready'] as const)(
    'does not redirect an empty %s result in a loop',
    async (status) => {
      const stock = emptyStock(status);
      vi.mocked(loadPublicStock).mockResolvedValue(stock);
      expect(await run('?marca=Audi')).toEqual({
        stock,
        catalogYearRange: stock.catalog.facets.year,
        brandDirectory,
      });
    },
  );
  it('keeps global available brands when the current filtered page has no results', async () => {
    const stock = emptyStock('ready');
    vi.mocked(loadPublicStock).mockResolvedValue(stock);
    const result = await run('?marca=Audi&combustivel=DIESEL&preco_max=10000&pagina=2');
    expect(result).toMatchObject({ stock, brandDirectory });
    expect(loadPublicBrands).toHaveBeenCalledTimes(1);
    expect(loadPublicBrands).toHaveBeenCalledWith();
  });
});

describe('optional price suggestion', () => {
  const matches = (total = 1, price: string | null = '21500.00') => {
    const stock = emptyStock('ready');
    stock.catalog.total = total;
    stock.catalog.items = [{ brand: 'BMW', model: 'BMW 320d', price } as PublicVehicle];
    return stock;
  };
  beforeEach(() => {
    vi.mocked(loadPublicStock).mockResolvedValueOnce(emptyStock('ready'));
  });

  it('returns the original result before the extra request and checks just the first match', async () => {
    let finish!: (value: ReturnType<typeof matches>) => void;
    vi.mocked(loadPublicStock).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const query = 'marca=BMW&preco_max=20000&combustivel=DIESEL&ordem=km&pagina=4&pageSize=9';
    const data = await run('?' + query + '&utm_source=one&utm_source=two');
    expect(data?.stock.catalog.total).toBe(0);
    expect(loadPublicStock).toHaveBeenCalledTimes(2);
    expect(vi.mocked(loadPublicStock).mock.calls.map(([params]) => params.toString())).toEqual([
      query,
      'marca=BMW&preco_max=22000&combustivel=DIESEL&ordem=km&pageSize=1',
    ]);
    finish(matches(3));
    const suggestion = await data?.priceSuggestion;
    expect(suggestion.maximum).toBe(22000);
    expect(suggestion.label.replaceAll('\u00a0', ' ')).toBe('Ver 3 BMW até 22 000 €');
  });

  it.each([
    ['', 1, 'Ver 1 viatura até 22 000,09 €'],
    ['', 3, 'Ver 3 viaturas até 22 000,09 €'],
    ['&marca=BMW&modelo=320d', 1, 'Ver 1 BMW 320d até 22 000,09 €'],
  ] as const)('uses the right subject for %s with %i results', async (filters, total, expected) => {
    vi.mocked(loadPublicStock).mockResolvedValueOnce(matches(total));
    const data = await run('?preco_max=20000.09' + filters);
    const suggestion = await data?.priceSuggestion;
    expect(suggestion.label.replaceAll('\u00a0', ' ')).toBe(expected);
  });

  it.each([
    'marca=BMW',
    'preco_max=0',
    'preco_max=-1',
    'preco_max=9999999999.99',
    'preco_max=10000&preco_max=15000',
    'preco_max=20000&marca=BMW&marca=Audi',
  ])('skips a missing, invalid or unusable limit on %s', async (query) => {
    expect((await run('?' + query))?.priceSuggestion).toBeUndefined();
    expect(loadPublicStock).toHaveBeenCalledTimes(1);
  });
  it.each(['1000', '2020'])('keeps the year selector independent for ano_min=%s', async (year) => {
    vi.mocked(loadPublicStock)
      .mockResolvedValueOnce(emptyStock('ready'))
      .mockResolvedValueOnce(matches());
    const data = await run('?preco_max=20000&ano_min=' + year);
    const queries = vi.mocked(loadPublicStock).mock.calls.map(([params]) => params.toString());
    expect(queries.slice(0, 2)).toEqual(['preco_max=20000&ano_min=' + year, 'preco_max=20000']);
    if (year === '1000') {
      expect(data?.priceSuggestion).toBeUndefined();
      expect(queries).toHaveLength(2);
    } else {
      expect((await data?.priceSuggestion).maximum).toBe(22000);
      expect(queries.slice(2)).toEqual(['preco_max=22000&ano_min=2020&pageSize=1']);
    }
  });
  it.each([emptyStock('invalid'), matches()])(
    'skips invalid or nonempty results',
    async (stock) => {
      vi.mocked(loadPublicStock).mockReset().mockResolvedValue(stock);
      expect((await run('?preco_max=20000'))?.priceSuggestion).toBeUndefined();
      expect(loadPublicStock).toHaveBeenCalledTimes(1);
    },
  );
  it('skips a catalogue known to be empty', async () => {
    vi.mocked(loadPublicBrands).mockResolvedValueOnce({ status: 'ready', brands: [] });
    expect((await run('?preco_max=20000'))?.priceSuggestion).toBeUndefined();
    expect(loadPublicStock).toHaveBeenCalledTimes(1);
  });
  it.each([
    emptyStock('unavailable'),
    emptyStock('invalid'),
    emptyStock('ready'),
    matches(1, null),
    matches(1, '19000.00'),
    matches(1, '22000.01'),
  ])('hides an unconfirmed suggestion', async (stock) => {
    vi.mocked(loadPublicStock).mockResolvedValueOnce(stock);
    expect(await (await run('?preco_max=20000'))?.priceSuggestion).toBeNull();
  });
  it('keeps the original empty result if the optional lookup rejects', async () => {
    vi.mocked(loadPublicStock).mockRejectedValueOnce(new Error('offline'));
    const data = await run('?preco_max=20000');
    expect(data?.stock).toEqual(emptyStock('ready'));
    expect(await data?.priceSuggestion).toBeNull();
  });
});
