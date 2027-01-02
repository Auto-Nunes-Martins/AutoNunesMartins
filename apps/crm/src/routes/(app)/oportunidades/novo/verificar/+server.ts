import { json } from '@sveltejs/kit';
import { customerCreateSchema, type IntakeMatches } from '@anm/types';
import { apiFailure, apiJson } from '$lib/server/api';
import { vehiclesApi } from '$lib/server/vehicles';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'private, no-store' };
// Do not put a telephone number into a URL, log or saved search.
export const POST: RequestHandler = async (event) => {
  const body = await event.request.json().catch(() => null);
  const phone = customerCreateSchema.shape.phone.safeParse(body?.phone);
  if (!phone.success) return json({ error: 'Confirme o número.' }, { status: 400, headers });
  try {
    return json(
      await apiJson<IntakeMatches>(event, '/api/opportunities/manual/check', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.data }),
      }),
      { headers },
    );
  } catch (e) {
    return json(
      { error: 'Não foi possível confirmar o número.' },
      { status: apiFailure(e)._status, headers },
    );
  }
};
export const GET: RequestHandler = async (event) => {
  const q = event.url.searchParams.get('q')?.trim().slice(0, 100);
  if (!q) return json([], { headers });
  try {
    const { items } = await vehiclesApi.list(event, { q, pageSize: 100, notStatus: 'DRAFT' });
    return json(
      items
        .filter(
          (car) =>
            ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(car.status) &&
            !car.soldDate &&
            !car.sale,
        )
        .slice(0, 12)
        .map(({ id, brand, model, licensePlate, status, thumbnailUrl, year }) => ({
          id,
          brand,
          model,
          licensePlate,
          status,
          thumbnailUrl,
          year,
        })),
      { headers },
    );
  } catch (e) {
    return json(
      { error: 'Não foi possível consultar o stock.' },
      { status: apiFailure(e)._status, headers },
    );
  }
};
