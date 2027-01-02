import { json } from '@sveltejs/kit';
import { apiFailure } from '$lib/server/api';
import { salesApi } from '$lib/server/sales';
import { saleState } from '$lib/components/sale/saleConfirmation';
import type { RequestHandler } from './$types';

// Read with the same authorisation as the sale. Never replay a payment or a
// delivery when only the response to the original action was lost.
const headers = { 'cache-control': 'private, no-store' };
export const GET: RequestHandler = async (event) => {
  try {
    return json(saleState(await salesApi.get(event, event.params.id)), { headers });
  } catch (error) {
    return json(null, { status: apiFailure(error)._status, headers });
  }
};
