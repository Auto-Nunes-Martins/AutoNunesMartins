import type { Priority, TaskStatus } from '@anm/types';

const lisbon = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' });
export function agendaToday(now = new Date()) {
  return lisbon.format(now);
}
const weight: Record<Priority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

type Commitment = {
  id: string;
  priority: Priority;
  status: TaskStatus;
  dueDate: string | null;
  dueTime?: string | null;
};
export function agendaRows<T extends Commitment>(tasks: T[], today: string) {
  const groups = ['Dias anteriores', 'Hoje', 'Próximos dias', 'Sem prazo', 'Concluídas'];
  const result = tasks.map((task) => {
    // Due dates are calendar days stored at UTC midnight, including during DST.
    const day = task.dueDate?.slice(0, 10) ?? '';
    const index = task.status === 'DONE' ? 4 : !day ? 3 : day < today ? 0 : day === today ? 1 : 2;
    return { task, day, index, label: groups[index] };
  });
  return result.sort(
    (a, b) =>
      a.index - b.index ||
      (a.index === 4 ? -1 : 1) * a.day.localeCompare(b.day) ||
      (a.day && (a.task.dueTime ?? '99:99').localeCompare(b.task.dueTime ?? '99:99')) ||
      weight[a.task.priority] - weight[b.task.priority] ||
      a.task.id.localeCompare(b.task.id),
  );
}
