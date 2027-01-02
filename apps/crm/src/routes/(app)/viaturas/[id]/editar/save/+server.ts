import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiJson, ApiError } from '$lib/server/api';
import { vehiclesApi } from '$lib/server/vehicles';

export const GET: RequestHandler = async (event) => {
  try {
    const vehicle = await vehiclesApi.get(event, event.params.id, true);
    const { photos: signedPhotos } = await vehiclesApi.signedPhotos(event, event.params.id);
    return json({ vehicle, signedPhotos }, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    return json(
      { error: 'Não foi possível confirmar a versão atual da viatura.' },
      {
        status: error instanceof ApiError ? error.status : 503,
        headers: { 'cache-control': 'private, no-store' },
      },
    );
  }
};
export const POST: RequestHandler = async (event) => {
  try {
    const { facebook, ...edit } = await event.request.json();
    const result = await apiJson<{ ok: boolean }>(event, `/api/vehicles/${event.params.id}/edit`, {
      method: 'PUT',
      body: JSON.stringify(edit),
    });
    // Save the vehicle and any Website changes before enqueuing Facebook.
    if (result.ok && facebook) {
      let facebookOutcome: 'accepted' | 'rejected' | 'unknown' = 'accepted';
      let facebookNotice = 'Facebook · pedido registado. Acompanhe os posts na ficha.';
      try {
        await apiJson(event, `/api/vehicles/${event.params.id}/facebook`, {
          method: 'POST',
          body: JSON.stringify({ action: 'enqueue', selection: facebook }),
        });
      } catch (error) {
        facebookOutcome = error instanceof ApiError && error.status === 409 ? 'rejected' : 'unknown';
        facebookNotice =
          'Facebook · ' +
          (error instanceof ApiError && error.status === 409
            ? ((error.body as { error?: string })?.error ?? 'Reveja o pedido na ficha.')
            : 'Pedido por confirmar. Consulte o estado antes de repetir.');
      }
      return json(
        { ...result, facebookNotice, facebookOutcome },
        { headers: { 'cache-control': 'private, no-store' } },
      );
    }
    return json(result, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    const body =
      error instanceof ApiError
        ? (error.body as {
            error?: string;
            field?: string;
            issues?: { path: (string | number)[]; message: string }[];
          })
        : null;
    return json(
      {
        error:
          body?.error ??
          'Não foi possível confirmar a gravação. Recarregue e confirme a ficha antes de repetir.',
        ...(body?.field ? { field: body.field } : {}),
        ...(body?.issues
          ? { issues: body.issues.map((issue) => ({ path: issue.path, message: issue.message })) }
          : {}),
        ...(!(error instanceof ApiError) || error.status >= 500 ? { outcomeUnknown: true } : {}),
      },
      {
        status: error instanceof ApiError ? error.status : 503,
        headers: { 'cache-control': 'private, no-store' },
      },
    );
  }
};
