import { crmPath } from '$lib/paths';
import { error, fail, redirect } from '@sveltejs/kit';
import { taskCreateSchema } from '@anm/types';
import { tasksApi, usersApi } from '$lib/server/tasks';
import { ApiError, rethrowAuthError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  try {
    const [task, users] = await Promise.all([
      tasksApi.get(event, event.params.id),
      usersApi.list(event),
    ]);
    return { task, users: users.items };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Tarefa não encontrada');
    }
    rethrowAuthError(err);
    throw err;
  }
};

function parseForm(fd: FormData) {
  const get = (k: string) => (fd.get(k) ?? '').toString().trim();
  const opt = (k: string) => {
    const v = get(k);
    return v === '' ? undefined : v;
  };
  return {
    title: get('title'),
    description: opt('description'),
    status: get('status') || 'TODO',
    priority: get('priority') || 'MEDIUM',
    assigneeId: opt('assigneeId'),
    startDate: opt('startDate'),
    dueDate: opt('dueDate'),
    dueTime: opt('dueTime'),
    reminderDate: opt('reminderDate'),
    recurrence: get('recurrence') || 'NONE',
  };
}

export const actions: Actions = {
  submit: async (event) => {
    const fd = await event.request.formData();
    const parsed = taskCreateSchema.safeParse(parseForm(fd));
    const version = fd.get('expectedVersion');
    if (version !== null && !/^\d+$/.test(String(version)))
      return fail(400, { error: 'Confirme a versão da tarefa.' });
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        issues: parsed.error.issues,
      });
    }
    try {
      // This form is a complete edit, so an empty field explicitly clears it.
      await tasksApi.update(event, event.params.id, {
        ...parsed.data,
        ...(version !== null && { expectedVersion: Number(version) }),
        description: parsed.data.description ?? '',
        assigneeId: parsed.data.assigneeId ?? '',
        startDate: parsed.data.startDate ?? null,
        dueDate: parsed.data.dueDate ?? null,
        ...(fd.has('dueTime') && { dueTime: parsed.data.dueTime ?? null }),
        reminderDate: parsed.data.reminderDate ?? null,
      });
      return { id: event.params.id };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409)
          return fail(409, {
            error:
              'Esta tarefa mudou enquanto a editava. As suas alterações continuam aqui. Consulte a versão mais recente antes de substituir dados.',
          });
        const feedback = err.body as {
          field?: string;
          issues?: { path: (string | number)[]; message: string }[];
        } | null;
        return fail(err.status, {
          field: feedback?.field,
          issues: feedback?.issues,
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
        });
      }
      throw err;
    }
  },
  delete: async (event) => {
    try {
      await tasksApi.delete(event, event.params.id);
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
        });
      }
      throw err;
    }
    throw redirect(302, crmPath('/tarefas'));
  },
};
