import { fail } from '@sveltejs/kit';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

interface CampaignEditor {
  revision: string | null;
  hasExpired: boolean;
  items: {
    vehicleId: string;
    price: string;
    referencePrice: string | null;
    applied?: true;
    durationDays: number;
    startsAt: string;
    endsAt: string;
  }[];
  candidates: {
    id: string;
    brand: string;
    model: string;
    year: number;
    licensePlate: string | null;
    price: string;
  }[];
}

export const load: PageServerLoad = async (event) => {
  const editor = await apiJson<CampaignEditor>(event, '/api/vehicle-campaigns', {
    signal: AbortSignal.timeout(10_000),
  }).catch((error) => {
    rethrowAuthError(error);
    return null;
  });
  return { editor };
};

export const actions: Actions = {
  default: async (event) => {
    let input: unknown;
    let adding: boolean;
    try {
      const fields = await event.request.formData();
      adding = fields.has('addition');
      if (adding && fields.has('campaigns')) return fail(400, { error: 'Campanhas inválidas.' });
      const raw = fields.get(adding ? 'addition' : 'campaigns');
      if (typeof raw !== 'string' || raw.length > 5000)
        return fail(400, { error: 'Campanhas inválidas.' });
      input = JSON.parse(raw);
    } catch {
      return fail(400, { error: 'Campanhas inválidas.' });
    }
    try {
      await apiJson(event, adding ? '/api/vehicle-campaigns/add' : '/api/vehicle-campaigns', {
        method: adding ? 'POST' : 'PUT',
        body: JSON.stringify(input),
      });
      return { saved: true };
    } catch (error) {
      if (error instanceof ApiError) {
        const body = error.body as { error?: string; vehicleId?: string; field?: string } | null;
        return fail(error.status, {
          error: body?.error ?? 'Não foi possível guardar as campanhas.',
          vehicleId: body?.vehicleId,
          field: body?.field,
        });
      }
      return fail(503, { error: 'Não foi possível guardar. Pode voltar a tentar.' });
    }
  },
};
