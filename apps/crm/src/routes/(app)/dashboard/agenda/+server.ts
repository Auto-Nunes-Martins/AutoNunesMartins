import { json, type RequestHandler } from '@sveltejs/kit';
import { tasksApi } from '$lib/server/tasks';
import { orderedAppointments, upcomingWeek, type DueEntry } from '$lib/components/dashboard/week';

// Scope 'all' is the same inbox as the task board (own + unassigned).
// The authenticated API enforces visibility. Never forward task descriptions
// or assignee records to the date navigator.
export const GET: RequestHandler = async (event) => {
  const week = upcomingWeek(new Date());
  const start = week[1]!.day;
  const end = week[6]!.day;
  const { items } = await tasksApi.list(event, {
    scope: 'all',
    dueAfter: start + 'T00:00:00Z',
    dueBefore: end + 'T23:59:59.999Z',
    showScheduled: true,
    order: 'priority',
  });
  const upcoming: DueEntry[] = [];
  for (const task of items) {
    const day = task.dueDate?.slice(0, 10);
    if (!day || day < start || day > end || task.status === 'DONE') continue;
    upcoming.push({
      id: task.id,
      title: task.title,
      day,
      ...(task.dueTime ? { time: task.dueTime } : {}),
      shared: !task.assigneeId,
    });
  }
  return json(
    { upcoming: orderedAppointments(upcoming) },
    { headers: { 'cache-control': 'private, no-store' } },
  );
};
