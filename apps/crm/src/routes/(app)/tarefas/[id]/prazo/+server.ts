import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { taskUpdateSchema } from '@anm/types';
import { tasksApi } from '$lib/server/tasks';
import { ApiError, rethrowAuthError } from '$lib/server/api';

// A calendar operation must not re-submit a stale title, assignee, status,
// recurrence, reminder or description. Identity always comes from the route.
const schedule = taskUpdateSchema
  .pick({ dueDate: true, dueTime: true, expectedVersion: true })
  .required({ expectedVersion: true, dueDate: true })
  .strict()
  .refine((fields) => !fields.dueTime || !!fields.dueDate);
export const PATCH: RequestHandler = async (event) => {
  const body: unknown = await event.request.json().catch(() => null);
  const fields = schedule.safeParse(body);
  if (!fields.success) return json({ error: 'Confirme o dia e a hora.' }, { status: 400 });
  try {
    await tasksApi.update(event, event.params.id, fields.data);
    return json({ ok: true });
  } catch (error) {
    rethrowAuthError(error);
    if (error instanceof ApiError) {
      const message =
        error.status === 409
          ? 'A tarefa mudou entretanto. Atualize a agenda antes de voltar a alterar o prazo.'
          : error.status === 404
            ? 'Esta tarefa já não está na sua agenda.'
            : error.status === 400
              ? 'Confirme o prazo e a recorrência da tarefa.'
              : 'Não foi possível confirmar o prazo.';
      return json({ error: message }, { status: error.status });
    }
    throw error;
  }
};
