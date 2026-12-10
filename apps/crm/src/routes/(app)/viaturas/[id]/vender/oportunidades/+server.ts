import { json } from '@sveltejs/kit';
import { opportunitiesApi } from '$lib/server/opportunities';
import { ApiError, rethrowAuthError } from '$lib/server/api';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  const customerId = event.url.searchParams.get('cliente');
  if (!customerId) return json({ items: [] });
  try {
    const result = await opportunitiesApi.saleMatches(event, event.params.id, customerId, event.url.searchParams.get('venda') || undefined);
    return json(result, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    rethrowAuthError(error);
    if (error instanceof ApiError && error.status === 400)
      return json({ error: 'Dados de pesquisa inválidos.' }, { status: 400 });
    throw error;
  }
};
