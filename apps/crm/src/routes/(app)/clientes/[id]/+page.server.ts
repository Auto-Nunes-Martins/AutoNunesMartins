import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { customersApi } from '$lib/server/customers';
import { ApiError, rethrowAuthError } from '$lib/server/api';

export const load: PageServerLoad = async (event) => {
  try {
    const customer = await customersApi.get(event, event.params.id, true);
    return { customer };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Cliente não encontrado');
    }
    rethrowAuthError(err);
    throw err;
  }
};
