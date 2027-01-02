import { randomUUID } from 'node:crypto';
import { error, fail, isRedirect, redirect } from '@sveltejs/kit';
import {
  inboxDecisionSchema,
  inboxQuerySchema,
  opportunityActionSchema,
  opportunityEmailSchema,
  opportunityListSchema,
  type OpportunityEmailStatus,
  type OpportunityList,
  type MailboxStatus,
} from '@anm/types';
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
  event.setHeaders({ 'cache-control': 'private, no-store' });
  const parsed = opportunityListSchema.safeParse({
    owner: params.get('responsavel') || undefined,
    order: params.get('ordem') === 'recentes' ? 'recent' : 'priority',
    filter: params.get('filtro') ?? undefined,
    page: params.get('pagina') ?? undefined,
    q: params.get('q')?.slice(0, 100),
  });
  const { filter, page, q, order, owner } = parsed.success
    ? parsed.data
    : { filter: 'abertas' as const, page: 1, q: '', order: 'priority' as const, owner: undefined };
  const id = params.get('id');
  const folder = params.get('caixa') === 'arquivo' ? 'archived' : 'pending';
  const inMailbox = ['entrada', 'arquivo'].includes(params.get('caixa') ?? '');
  const history = {
    vista: 'conversa' as const,
    conversa: params.get('conversa') ?? undefined,
    antes: params.get('antes') ?? undefined,
    mensagem: params.get('mensagem') ?? undefined,
  };
  const inboxQuery = inboxQuerySchema.safeParse({
    folder,
    q,
    page,
    thread: params.get('email') ?? undefined,
  });
  if (inMailbox && !inboxQuery.success) error(404, 'Conversa indisponível.');
  const logs = params.get('registos');
  try {
    const [options, listing, inbox, selected, activity] = await Promise.all([
      opportunitiesApi.options(event),
      !inMailbox ? opportunitiesApi.list(event, filter, page, q, order, owner, !id) : null,
      inMailbox && inboxQuery.success ? opportunitiesApi.inbox(event, inboxQuery.data) : null,
      !inMailbox && id ? opportunitiesApi.get(event, id, history) : null,
      !inMailbox && id && logs
        ? opportunitiesApi.get(event, id, {
            vista: 'atividade',
            ...(logs !== 'recentes' && { antes: logs }),
          })
        : null,
    ]);
    if (inbox?.selected?.opportunityId)
      redirect(
        303,
        event.url.pathname +
          '?id=' +
          encodeURIComponent(inbox.selected.opportunityId) +
          '&conversa=' +
          encodeURIComponent(inbox.selected.id) +
          '#history-title',
      );
    const list: OpportunityList = listing ?? { items: [], total: 0, page: 1, pageSize: 25 };
    const vehicleQuery = params.get('viatura')?.trim().slice(0, 100) ?? '';
    const vehicles =
      selected?.state === 'OPEN' && !selected.vehicle && vehicleQuery
        ? (await vehiclesApi.list(event, { q: vehicleQuery, pageSize: 20 })).items.filter(
            (vehicle) => ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(vehicle.status),
          )
        : [];
    return {
      list,
      inbox,
      archived: folder === 'archived',
      q,
      options,
      selected,
      filter,
      owner,
      order,
      vehicleQuery,
      vehicles,
      draftId: randomUUID(),
      history,
      startReply: params.get('responder') === '1',
      activity: activity && {
        events: activity.events,
        before: activity.historyBefore,
        older: logs !== 'recentes',
      },
      outcome: params.get('feito'),
    };
  } catch (err) {
    if (isRedirect(err)) throw err;
    rethrowAuthError(err);
    if (err instanceof ApiError && err.status === 404)
      error(404, 'Oportunidade ou conversa indisponível.');
    error(503, 'Não foi possível carregar as oportunidades. Atualize a página.');
  }
};

const path = '/api/opportunities';
const failure = (err: unknown, fallback: string) => {
  const status = err instanceof ApiError ? err.status : 503;
  const body =
    err instanceof ApiError
      ? (err.body as {
          error?: string;
          field?: string;
          issues?: { path: (string | number)[]; message: string }[];
        } | null)
      : null;
  return { status, error: body?.error ?? fallback, field: body?.field, issues: body?.issues };
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const params = event.url.searchParams;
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
    if (action === 'refresh') {
      try {
        const status = await apiJson<MailboxStatus>(event, path + '/inbox/refresh', {
          method: 'POST',
        });
        return { action, saved: true, partial: status.partial, unavailable: status.unavailable };
      } catch (err) {
        const problem = failure(err, 'Não foi possível atualizar o email. Tente novamente.');
        return fail(problem.status, { ...retained, ...problem });
      }
    }
    if (action === 'triage') {
      const thread = params.get('email');
      const decision = inboxDecisionSchema.safeParse({
        ...data,
        action: data.decision,
        revision: Number(data.revision),
      });
      if (!decision.success || !thread || !/^[a-f0-9-]{36}$/i.test(thread))
        return fail(400, { ...retained, error: 'Reveja a conversa e a ação escolhida.' });
      let result: { opportunityId: string | null };
      try {
        result = await apiJson(event, path + '/inbox/' + encodeURIComponent(thread), {
          method: 'POST',
          body: JSON.stringify(decision.data),
        });
      } catch (err) {
        const problem = failure(err, 'Não foi possível guardar a decisão. Atualize a conversa.');
        return fail(problem.status, { ...retained, ...problem });
      }
      // Keep the search and page when archiving from a filtered inbox.
      // Restoring opens a different folder and selects the restored thread.
      const current = inboxQuerySchema.safeParse({
        q: params.get('q') ?? undefined,
        page: params.get('pagina') ?? undefined,
      });
      const target = result.opportunityId
        ? new URLSearchParams({ id: result.opportunityId, feito: decision.data.action })
        : new URLSearchParams({
            caixa: 'entrada',
            feito: decision.data.action,
            ...(decision.data.action === 'archive' &&
              current.success && {
                ...(current.data.q && { q: current.data.q }),
                ...(current.data.page > 1 && { pagina: String(current.data.page) }),
              }),
            ...(decision.data.action === 'restore' && { email: thread }),
          });
      redirect(303, event.url.pathname + '?' + target);
    }
    const id = params.get('id');
    if (!id) return fail(400, { error: 'Selecione uma oportunidade.' });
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
          ...(action === 'create-customer' && {
            customer: { name: fields.name?.trim(), phone: fields.phone, nif: fields.nif },
          }),
          action,
          ...(action === 'follow-up' && {
            version: data.version === '' ? undefined : Number(data.version),
            deadline: data.deadline || undefined,
          }),
          revision: Number(data.revision),
          ownerId: data.ownerId || null,
          customerId: data.customerId || null,
        });
    if (!parsed.success)
      return fail(400, {
        ...retained,
        error: ['task', 'create-customer'].includes(action)
          ? parsed.error.issues[0]?.message
          : 'Reveja os campos do formulário.',
        issues: parsed.error.issues,
      });
    const files = email
      ? form
          .getAll('attachments')
          .filter((file): file is File => typeof file !== 'string' && !!file.name)
      : [];
    if (
      files.length > 5 ||
      files.some((file) => !file.size || file.size > 4194304) ||
      files.reduce((total, file) => total + file.size, 0) > 8388608
    )
      return fail(400, {
        ...retained,
        error: 'Escolha até 5 imagens ou PDF, com 4 MB por ficheiro e 8 MB no total.',
      });
    const attachments = await Promise.all(
      files.map(async (file) => ({
        filename: file.name,
        content: Buffer.from(await file.arrayBuffer()).toString('base64'),
      })),
    );
    try {
      const result = await apiJson<{ status?: OpportunityEmailStatus }>(
        event,
        path + '/' + encodeURIComponent(id) + (email ? '/email' : ''),
        {
          method: email ? 'POST' : 'PATCH',
          body: JSON.stringify({ ...parsed.data, ...(attachments.length && { attachments }) }),
        },
      );
      if (result.status === 'FAILED')
        return fail(422, {
          ...retained,
          fields: { ...fields, draftId: randomUUID() },
          error: 'O email não foi enviado. Confirme os dados e volte a tentar.',
        });
      return { action, saved: true, emailStatus: result.status };
    } catch (err) {
      const problem = failure(
        err,
        email
          ? 'O envio está por confirmar. Consulte o histórico antes de repetir.'
          : 'Não foi possível guardar. Atualize e tente novamente.',
      );
      return fail(problem.status, { ...retained, ...problem });
    }
  },
};
