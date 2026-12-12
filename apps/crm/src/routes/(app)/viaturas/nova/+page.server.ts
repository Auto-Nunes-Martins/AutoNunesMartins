import { crmPath } from '$lib/paths';
import { fail, error, redirect, isRedirect } from '@sveltejs/kit';
import { vehicleCreateSchema } from '@anm/types';
import { vehiclesApi } from '$lib/server/vehicles';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import { webPublicationAction } from '$lib/server/webPublication';
import { parseFormToVehicleCreate } from '$lib/server/vehicleCreation';
import type { Actions, PageServerLoad } from './$types';
import { z } from 'zod';

export const load: PageServerLoad = async (event) => {
  const draftOwner = event.locals.auth().userId;
  const id = event.url.searchParams.get('viatura');
  if (!id)
    return { vehicle: null, signedPhotos: [], intendedStatus: 'AVAILABLE' as const, draftOwner };
  if (!/^c[a-z0-9]{24}$/.test(id)) error(400, 'Viatura inválida.');
  if (!(await event.parent()).access.editCatalog) redirect(303, crmPath(`/viaturas/${id}`));
  const [vehicle, signedPhotos] = await Promise.all([
    vehiclesApi.get(event, id),
    vehiclesApi
      .signedPhotos(event, id)
      .then((result) => result.photos)
      .catch((err) => {
        rethrowAuthError(err);
        return [];
      }),
  ]);
  const requested = event.url.searchParams.get('estado');
  const intendedStatus: 'AVAILABLE' | 'RESERVED' | 'DOCS_PENDING' =
    requested === 'RESERVED' || requested === 'DOCS_PENDING' ? requested : 'AVAILABLE';
  return { vehicle, signedPhotos, intendedStatus, draftOwner };
};


export const actions: Actions = {
  webPublication: (event) =>
    webPublicationAction(event, event.url.searchParams.get('viatura') ?? ''),
  submit: async (event) => {
    const formData = await event.request.formData();
    const raw = parseFormToVehicleCreate(formData);
    const requestKey = z.string().uuid().safeParse(formData.get('creationRequestKey'));
    if (!requestKey.success) return fail(400, { error: 'Reabra a criação para preparar um pedido seguro.' });

    const parsed = vehicleCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        issues: parsed.error.issues,
      });
    }

    try {
      const { access } = await apiJson<{ access: { editCatalog: boolean } }>(event, '/api/me');
      const { id, status } = await vehiclesApi.create(event, access.editCatalog ? { ...parsed.data, status: 'DRAFT' } : parsed.data, requestKey.data);
      if (!access.editCatalog) redirect(303, crmPath(`/viaturas/${id}`));
      // An old, safely replayed request may now belong to a completed/sold vehicle.
      if (status && status !== 'DRAFT') redirect(303, crmPath(`/viaturas/${id}`));
      redirect(303, crmPath(`/viaturas/nova?viatura=${id}&estado=${parsed.data.status}`));
    } catch (err) {
      if (isRedirect(err)) throw err;
      if (err instanceof ApiError) {
        const body = err.body as { error?: string } | null;
        const feedback = err.body as {
          outcomeUnknown?: boolean;
          field?: string;
          issues?: { path: (string | number)[]; message: string }[];
        } | null;
        return fail(err.status, {
          creationConflict: err.status === 409 && feedback?.outcomeUnknown,
          outcomeUnknown: err.status >= 500 || feedback?.outcomeUnknown,
          field: feedback?.field,
          issues: feedback?.issues,
          error: body?.error ?? 'Falha ao criar viatura.',
        });
      }
      // A transport failure may happen after the transaction committed. Never replay here.
      return fail(503, { outcomeUnknown: true, error: 'Não foi possível confirmar a criação. Os dados continuam neste ecrã.' });
    }
  },
};
