import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';

export function heroSearchUrl(query: string, maximum: string, brands: PublicBrandDirectory['brands']) {
  const text = query.trim().replace(/\s+/g, ' ');
  const lower = text.toLowerCase();
  // Search brand and model separately, even when the description omits the full name.
  const brand = brands.find(({ value }) =>
    lower === value.toLowerCase() || lower.startsWith(value.toLowerCase() + ' '),
  );
  const params = new URLSearchParams();
  if (brand) params.set('marca', brand.value);
  const remaining = brand ? text.slice(brand.value.length).trim() : text;
  if (remaining) params.set('q', remaining);
  if (maximum) params.set('preco_max', maximum);
  return params.size ? '/viaturas?' + params : '/viaturas';
}
