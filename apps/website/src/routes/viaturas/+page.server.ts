import { loadPublicStock } from '$lib/server/publicVehicles';
import { loadPublicBrands } from '$lib/server/publicBrands';
import type { PageServerLoad } from './$types';
import { error, redirect } from '@sveltejs/kit';
import { normalizeCatalogUi, splitCatalogParams } from '$lib/catalogUiFilters';
import { catalogInputErrors } from '$lib/features/catalog/catalogFilters';
import { formatVehiclePrice, vehicleName } from '$lib/publicVehicles';

function suggestPrice(params: URLSearchParams) {
  const limit = params.get('preco_max');
  if (!limit || new Set(params.keys()).size !== params.size || catalogInputErrors(params).length)
    return;

  // Round down to cents so the increase never exceeds 10%.
  const cents = Math.round(Number(limit) * 100);
  const maximum = (cents + Math.floor(cents / 10)) / 100;
  if (maximum <= Number(limit) || maximum > 9999999999.99) return;

  const query = new URLSearchParams(params);
  query.set('preco_max', String(maximum));
  query.delete('pagina');
  query.set('pageSize', '1');
  return loadPublicStock(query)
    .then(({ status, catalog: { items, total } }) => {
      const first = items[0];
      if (status !== 'ready' || !total || !first?.price) return null;
      const price = Number(first.price);
      if (price <= Number(limit) || price > maximum) return null;
      const subject = params.has('marca')
        ? vehicleName(first.brand, params.has('modelo') ? first.model : '')
        : total === 1
          ? 'viatura'
          : 'viaturas';
      return {
        maximum,
        label: `Ver ${total.toLocaleString('pt-PT')} ${subject} até ${formatVehiclePrice(maximum)}`,
      };
    })
    .catch(() => null);
}

export const load: PageServerLoad = async ({ url, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  const normalized = normalizeCatalogUi(url.searchParams);
  if (normalized.toString() !== url.searchParams.toString()) {
    redirect(307, url.pathname + (normalized.size ? `?${normalized}` : ''));
  }
  const { filters: params } = splitCatalogParams(normalized);
  const yearParams = new URLSearchParams(params);
  yearParams.delete('ano_min');
  yearParams.delete('ano_max');
  yearParams.delete('pagina');
  const [stock, yearStock, brandDirectory] = await Promise.all([
    loadPublicStock(params),
    params.has('ano_min') ? loadPublicStock(yearParams) : Promise.resolve(null),
    loadPublicBrands(),
  ]);
  // An API outage is temporary, not an empty catalogue to remove from search.
  if (stock.status === 'unavailable') {
    setHeaders({ 'retry-after': '120' });
    error(503, 'Catálogo temporariamente indisponível.');
  }
  // Shared/outdated URLs must not land on an empty page beyond the current stock.
  if (
    stock.status === 'ready' &&
    stock.catalog.totalPages > 0 &&
    stock.catalog.page > stock.catalog.totalPages
  ) {
    const next = new URL(url);
    next.searchParams.set('pagina', String(stock.catalog.totalPages));
    redirect(307, next.pathname + next.search);
  }
  // Stream this optional check independently of the results and the arrival notice.
  const priceSuggestion =
    stock.status === 'ready' &&
    stock.catalog.total === 0 &&
    !stock.catalog.items.length &&
    (brandDirectory.status !== 'ready' || brandDirectory.brands.length)
      ? suggestPrice(params)
      : undefined;
  return {
    stock,
    catalogYearRange: (yearStock ?? stock).catalog.facets.year,
    brandDirectory,
    priceSuggestion,
  };
};
