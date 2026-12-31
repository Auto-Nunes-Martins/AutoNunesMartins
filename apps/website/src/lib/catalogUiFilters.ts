/** Visible public catalog filters, kept in sync with the public API query contract. */
export const catalogUiLabels = {
  q: 'Pesquisa',
  marca: 'Marca',
  modelo: 'Modelo',
  preco_max: 'Preço máximo',
  ano_min: 'Ano mínimo',
  combustivel: 'Combustível',
} as const;

const catalogKeys = new Set([...Object.keys(catalogUiLabels), 'ordem', 'pagina', 'pageSize']);

// Keep attribution in the landing URL. Only catalogue fields belong in stock requests.
// Append every occurrence so the API can still reject duplicate filters.
export function splitCatalogParams(params: URLSearchParams) {
  const filters = new URLSearchParams();
  const extras = new URLSearchParams();
  for (const [key, value] of params) {
    const target = catalogKeys.has(key) ? filters : extras;
    target.append(key, value);
  }
  return { filters, extras };
}

/** Only count changes that clearing the current form would undo. */
export function canClearCatalog(filters: URLSearchParams) {
  for (const [key, value] of filters) {
    if (!catalogKeys.has(key)) continue;
    if (filters.getAll(key).length > 1) return true;
    if (key === 'ordem' && value === 'relevancia') continue;
    // Turning a page does not edit a filter.
    if (key === 'pagina' && /^[1-9]\d*$/.test(value)) continue;
    if (key === 'pageSize' && value === '9') continue;
    if (value.trim()) return true;
  }
  return false;
}

export function normalizeCatalogUi(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  let changed = false;
  // Native GET forms also submit the empty fields without JavaScript.
  for (const key of ['q', 'preco_max', 'marca', 'ano_min', 'combustivel', 'ordem']) {
    if (next.getAll(key).length === 1 && !next.get(key)?.trim()) {
      next.delete(key);
      changed = true;
    }
  }
  // A shared model URL is meaningful only in the context of its make.
  if (next.has('modelo') && (!next.get('marca')?.trim() || !next.get('modelo')?.trim())) {
    next.delete('modelo');
    changed = true;
  }
  for (const key of ['preco_min', 'km_min', 'km_max', 'transmissao']) {
    if (next.has(key)) {
      next.delete(key);
      changed = true;
    }
  }
  // The visible year selector is a lower bound; discard obsolete upper bounds.
  if (next.has('ano_max')) {
    next.delete('ano_max');
    changed = true;
  }
  if (changed) next.delete('pagina');
  return next;
}

export function catalogUiParams(params: URLSearchParams, key: string, value: string) {
  const next = normalizeCatalogUi(params);
  const clean = value.trim();
  if (clean && !(key === 'ordem' && clean === 'relevancia')) next.set(key, clean);
  else next.delete(key);
  if (key === 'marca') next.delete('modelo');
  if (key !== 'pagina') next.delete('pagina');
  return next;
}

export function catalogYearOptions(
  range: { min: number | null; max: number | null },
  selected = '',
) {
  const years: number[] = [];
  if (
    range.min !== null &&
    range.max !== null &&
    Number.isInteger(range.min) &&
    Number.isInteger(range.max)
  ) {
    for (let year = Math.min(2200, range.max); year >= Math.max(1950, range.min); year--)
      years.push(year);
  }
  if (
    /^\d{4}$/.test(selected) &&
    Number(selected) >= 1950 &&
    Number(selected) <= 2200 &&
    !years.includes(Number(selected))
  )
    years.push(Number(selected));
  return years.sort((a, b) => b - a).map((year) => ({ value: String(year), label: String(year) }));
}
