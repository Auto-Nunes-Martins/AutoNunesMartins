import { error, json, type RequestHandler } from '@sveltejs/kit';
import { ApiError, apiJson, apiErrorMessage } from '$lib/server/api';
import { selectedVehicleIds, type CommercialVehicle } from '$lib/components/vehicle/stock';

export const GET: RequestHandler = async (event) => {
  const ids = selectedVehicleIds(event.url.searchParams);
  if (!ids?.length) error(400, 'Seleção inválida.');
  const query = new URLSearchParams();
  for (const id of ids) query.append('id', id);
  try {
    const result = await apiJson<{ items: CommercialVehicle[] }>(
      event,
      '/api/vehicles/selection/compare?' + query.toString(),
    );
    if (
      !Array.isArray(result.items) ||
      result.items.length !== ids.length ||
      result.items.some((item, i) => item.id !== ids[i])
    )
      error(409, 'O stock mudou.');
    return json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (cause) {
    if (!(cause instanceof ApiError)) throw cause;
    if (cause.status === 409) error(409, 'O stock mudou. Reveja a seleção.');
    const status = cause.status === 401 || cause.status === 403 ? cause.status : 503;
    error(status, apiErrorMessage(status));
  }
};
