import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { opportunityActionSchema, opportunityEmailSchema, opportunityListSchema } from '@anm/types';
import type { OpportunityEmailStatus } from '@anm/types';
import { ApiError, apiJson, rethrowAuthError } from '$lib/server/api';
import { opportunitiesApi } from '$lib/server/opportunities';
import { vehiclesApi } from '$lib/server/vehicles';
import { readTaskForm } from '$lib/server/taskForm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const params = event.url.searchParams;
  if (params.get('vista') === 'atividade' || params.has('contacto')) {
    const target = new URLSearchParams(params);
    if (params.get('vista') === 'atividade') {
      target.delete('antes');
      target.delete('mensagem');
    }
    target.delete('vista');
    target.delete('contacto');
    redirect(303, event.url.pathname + '?' + target.toString() + '#history-title');
  }
  const parsed = opportunityListSchema.safeParse({
    filter: params.get('filtro') ?? undefined,
    page: params.get('pagina') ?? undefined,
  });
  const { filter, page } = parsed.success ? parsed.data : { filter: 'abertas' as const, page: 1 };
  const id = params.get('id');
  const history = {
    vista: 'conversa' as const,
    antes: params.get('antes') ?? undefined,
    mensagem: params.get('mensagem') ?? undefined,
  };
  try {
    const [list, options, selected] = await Promise.all([
      opportunitiesApi.list(event, filter, page),
      opportunitiesApi.options(event),
      id ? opportunitiesApi.get(event, id, history) : null,
    ]);
    const vehicleQuery = params.get('viatura')?.trim().slice(0, 100) ?? '';
    const vehicles =
      selected?.state === 'OPEN' && !selected.vehicle && vehicleQuery
        ? (await vehiclesApi.list(event, { q: vehicleQuery, pageSize: 20 })).items.filter(
            (vehicle) => ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(vehicle.status),
          )
        : [];
    return {
      list,
      options,
      selected,
      filter,
      vehicleQuery,
      vehicles,
      draftId: randomUUID(),
      history,
      startReply: params.get('responder') === '1',
    };
  } catch (err) {
    rethrowAuthError(err);
    if (err instanceof ApiError && err.status === 404) error(404, 'Oportunidade indisponível.');
    error(503, 'Não foi possível carregar as oportunidades. Atualize a página.');
  }
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const id = event.url.searchParams.get('id');
    if (!id) return fail(400, { error: 'Selecione uma oportunidade.' });
    const data = Object.fromEntries(form);
    const action = String(data.action ?? '');
    const email = action === 'email';
    const fields: Record<string, string> = Object.fromEntries(
      Object.entries(data).filter(
        (entry): entry is [string, string] =>
          entry[0] !== 'attachments' && typeof entry[1] === 'string',
      ),
    );
    const retained = { action, fields };
    if (
      email &&
      (form.has('attachments') || [...form.values()].some((value) => typeof value !== 'string'))
    )
      return fail(400, { ...retained, error: 'O envio de anexos não está disponível.' });
    const parsed = email
      ? opportunityEmailSchema.safeParse({
          id: data.draftId,
          subject: data.subject,
          body: data.body,
          replyToEventId: data.replyToEventId || undefined,
        })
      : opportunityActionSchema.safeParse({
          ...data,
          ...(action === 'task' ? readTaskForm(form) : {}),
          action,
          revision: Number(data.revision),
          ownerId: data.ownerId || null,
        });
    if (!parsed.success)
      return fail(400, {
        ...retained,
        error:
          action === 'task' ? parsed.error.issues[0]?.message : 'Reveja os campos do formulário.',
        issues: parsed.error.issues,
      });

    try {
      const result = await apiJson<{ status?: OpportunityEmailStatus }>(
        event,
        '/api/opportunities/' + encodeURIComponent(id) + (email ? '/email' : ''),
        { method: email ? 'POST' : 'PATCH', body: JSON.stringify(parsed.data) },
      );
      return { action, saved: true, emailStatus: result.status };
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 503;
      const body =
        err instanceof ApiError
          ? (err.body as {
              error?: string;
              field?: string;
              issues?: { path: (string | number)[]; message: string }[];
            } | null)
          : null;
      return fail(status, {
        ...retained,
        field: body?.field,
        issues: body?.issues,
        error:
          body?.error ??
          (email
            ? 'O envio está por confirmar. Consulte o histórico antes de repetir.'
            : 'Não foi possível guardar. Atualize e tente novamente.'),
      });
    }
  },
};
