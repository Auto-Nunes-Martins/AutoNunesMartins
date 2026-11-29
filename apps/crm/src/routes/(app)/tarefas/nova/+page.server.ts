import { error, fail } from '@sveltejs/kit';
import { taskCreateSchema } from '@anm/types';
import { tasksApi, usersApi } from '$lib/server/tasks';
import { notificationsApi } from '$lib/server/notifications';
import { ApiError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const contactKey = event.url.searchParams.get('contacto');
  if (contactKey !== null && !/^[a-f0-9]{64}$/.test(contactKey))
    error(404, 'Referência de contacto inválida.');
  const noticeId = event.url.searchParams.get('aviso');
  if (noticeId !== null && !/^contact:[a-f0-9]{64}$/.test(noticeId))
    error(404, 'Referência de aviso inválida.');
  const [users, draft] = await Promise.all([
    usersApi.list(event),
    contactKey
      ? tasksApi.draft(event, contactKey).catch((err) => {
          if (err instanceof ApiError && err.status === 404)
            error(404, 'Este pedido já foi utilizado ou expirou.');
          throw err;
        })
      : noticeId
        ? notificationsApi.get(event).then(({ contacts }) => {
            const item = contacts?.items.find((notice) => notice.id === noticeId);
            return item ? { title: (item.subject + ' · ' + item.name).slice(0, 160), description: '', vehicle: null } : null;
          })
        : null,
  ]);
  return { users: users.items, draft, contactKey, noticeId };
};

function parseForm(fd: FormData) {
  const get = (k: string) => (fd.get(k) ?? '').toString().trim();
  const opt = (k: string) => {
    const v = get(k);
    return v === '' ? undefined : v;
  };
  return {
    contactKey: opt('contactKey'),
    title: get('title'),
    description: opt('description'),
    status: get('status') || 'TODO',
    priority: get('priority') || 'MEDIUM',
    assigneeId: opt('assigneeId'),
    startDate: opt('startDate'),
    dueDate: opt('dueDate'),
    reminderDate: opt('reminderDate'),
    recurrence: get('recurrence') || 'NONE',
  };
}

export const actions: Actions = {
  submit: async (event) => {
    const fd = await event.request.formData();
    const parsed = taskCreateSchema.safeParse(parseForm(fd));
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        issues: parsed.error.issues,
      });
    }
    try {
      const { id } = await tasksApi.create(event, parsed.data);
      return { id };
    } catch (err) {
      if (err instanceof ApiError) {
        const feedback = err.body as {
          field?: string;
          issues?: { path: (string | number)[]; message: string }[];
        } | null;
        return fail(err.status, {
          field: feedback?.field,
          issues: feedback?.issues,
          error: (err.body as { error?: string } | null)?.error ?? 'Falha ao criar tarefa.',
        });
      }
      throw err;
    }
  },
};
