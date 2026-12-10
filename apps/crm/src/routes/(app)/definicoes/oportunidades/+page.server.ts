import { fail, error } from '@sveltejs/kit';
import { opportunityRoutingSchema } from '@anm/types';
import { ApiError, apiJson, rethrowAuthError } from '$lib/server/api';
import { opportunitiesApi } from '$lib/server/opportunities';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  try {
    const settings = await opportunitiesApi.settings(event);
    const options = await opportunitiesApi.options(event);
    return { settings, email: options.email };
  } catch (err) {
    rethrowAuthError(err);
    error(503, 'Não foi possível carregar as definições comerciais.');
  }
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const ids = form.getAll('stageId');
    const names = form.getAll('stageName');
    const stages = names.map((name, i) => ({ id: ids[i] || undefined, name }));
    const mode = form.get('mode');
    const users = form.getAll('sellerOrder');
    const included = form.getAll('sellers');
    const sellers =
      mode === 'fixed'
        ? [form.get('fixedSeller')]
        : mode === 'rotation'
          ? users.filter((id) => included.includes(id))
          : [];
    const paused = form.getAll('paused').filter((id) => sellers.includes(id));
    const input = {
      revision: Number(form.get('revision')),
      mode,
      sellers,
      paused,
      stages,
    };
    const parsed = opportunityRoutingSchema.safeParse(input);
    if (!parsed.success)
      return fail(400, { error: 'Reveja as etapas, os vendedores selecionados e as pausas.' });
    try {
      await apiJson(event, '/api/opportunities/settings', {
        method: 'PUT',
        body: JSON.stringify(parsed.data),
      });
      return { saved: true };
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 503;
      const body = err instanceof ApiError ? (err.body as { error?: string } | null) : null;
      return fail(status, { error: body?.error ?? 'Não foi possível guardar as definições.' });
    }
  },
};
