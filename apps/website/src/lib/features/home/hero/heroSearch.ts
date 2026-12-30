import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';

export function heroSearchUrl(
  query: string | { brand: string; value: string },
  maximum: string,
  brands: PublicBrandDirectory['brands'],
) {
  const params = new URLSearchParams();
  if (typeof query !== 'string') {
    // Only an explicit model option identifies a specific make/model page.
    params.set('marca', query.brand);
    params.set('modelo', query.value);
  } else {
    const text = query.trim().replace(/\s+/g, ' ');
    const lower = text.toLowerCase();
    const brand =
      brands.find(({ value }) => lower === value.toLowerCase()) ??
      brands.find(({ value }) => lower.startsWith(value.toLowerCase() + ' '));
    if (brand) params.set('marca', brand.value);
    const remaining = brand ? text.slice(brand.value.length).trim() : text;
    if (remaining) params.set('q', remaining);
  }
  if (maximum) params.set('preco_max', maximum);
  return params.size ? '/viaturas?' + params : '/viaturas';
}
