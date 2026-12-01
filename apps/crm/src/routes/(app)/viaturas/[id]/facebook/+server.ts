import { json, type RequestHandler } from '@sveltejs/kit';
import { apiJson, ApiError } from '$lib/server/api';

const relay: RequestHandler = async (event) => {
  try {
    const data = await apiJson(
      event,
      `/api/vehicles/${event.params.id}/facebook`,
      event.request.method === 'POST' ? { method: 'POST', body: await event.request.text() } : {},
    );
    return json(data, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    return json(
      {
        error:
          error instanceof ApiError && error.status === 409
            ? (error.body as { error?: string })?.error
            : 'Não foi possível confirmar o estado no Facebook. Consulte as publicações antes de repetir.',
      },
      {
        status: error instanceof ApiError ? error.status : 503,
        headers: { 'cache-control': 'private, no-store' },
      },
    );
  }
};
export const GET = relay;
export const POST = relay;
