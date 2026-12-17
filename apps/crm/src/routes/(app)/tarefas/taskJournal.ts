import { TASK_STATUS_LABELS } from '$lib/components/task/presentation';
import type { ActivityRow } from '$lib/server/activity';

export const taskEventFilters = [
  { id: '', label: 'Tudo' },
  { id: 'TASK_CREATED', label: 'Criações' },
  { id: 'TASK_STATUS_CHANGED', label: 'Alterações' },
  { id: 'TASK_COMPLETED', label: 'Conclusões' },
] as const;

export function taskEventType(value: string | null) {
  return taskEventFilters.find((filter) => filter.id === value)?.id ?? '';
}

// The same event type covers edits, moves and removals. Only split the
// messages produced by taskService. Keep historic free text intact.
export function describeTaskEvent({ type, message }: Pick<ActivityRow, 'type' | 'message'>) {
  const change =
    type === 'TASK_STATUS_CHANGED' &&
    /^Estado alterado: (TODO|IN_PROGRESS|DONE) → (TODO|IN_PROGRESS|DONE) \(([\s\S]+)\)$/.exec(
      message,
    );
  if (change) {
    const [, from, to, title] = change;
    const label = (state: string) => TASK_STATUS_LABELS[state as keyof typeof TASK_STATUS_LABELS];
    return { action: label(from!) + ' → ' + label(to!), title, removed: false };
  }
  const prefixes =
    type === 'TASK_CREATED'
      ? ['Tarefa criada', 'Próxima ocorrência agendada']
      : type === 'TASK_COMPLETED'
        ? ['Tarefa concluída']
        : ['Tarefa editada', 'Tarefa eliminada', 'Tarefa devolvida a Geral', 'Tarefa atualizada'];
  const prefix = prefixes.find((value) => message.startsWith(value + ': '));
  const action =
    prefix ??
    (type === 'TASK_CREATED'
      ? 'Tarefa criada'
      : type === 'TASK_COMPLETED'
        ? 'Tarefa concluída'
        : 'Tarefa atualizada');
  return {
    action,
    title: prefix ? message.slice(prefix.length + 2) : message,
    removed: prefix === 'Tarefa eliminada',
  };
}
