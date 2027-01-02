import type { PageServerLoad } from './$types';
import { tasksApi, type TaskListParams } from '$lib/server/tasks';
import { activityApi } from '$lib/server/activity';
import { taskEventFilters, taskEventType } from './taskJournal';

export const load: PageServerLoad = async (event) => {
  event.depends?.('crm:overview');
  const sp = event.url.searchParams;
  const activityType = taskEventType(sp.get('activityType'));
  const requestedActivityPage = Number(sp.get('activityPage') ?? 1);
  const activityPage =
    Number.isSafeInteger(requestedActivityPage) && requestedActivityPage > 0
      ? requestedActivityPage
      : 1;
  const scopeRaw = sp.get('scope');
  const scope: TaskListParams['scope'] =
    scopeRaw === 'mine' || scopeRaw === 'general' ? scopeRaw : 'all';

  const attention = sp.get('attention');
  const params: TaskListParams = {
    attention: attention === 'due' || attention === 'reminders' ? attention : undefined,
    priority: (sp.get('priority') as TaskListParams['priority']) ?? undefined,
    q: sp.get('q') ?? undefined,
    scope,
    showScheduled: sp.get('showScheduled') === 'true' || undefined,
  };
  try {
    // Latest task events for the bottom feed — created, status changed,
    // completed. Filters by entityType too so backend can use its index.
    const [tasks, activity] = await Promise.all([
      tasksApi.list(event, { ...params, order: 'board' }),
      activityApi
        .list(event, {
          type:
            activityType ||
            taskEventFilters
              .map((filter) => filter.id)
              .filter(Boolean)
              .join(','),
          entityType: 'task',
          page: activityPage,
          pageSize: 14,
        })
        .catch(() => null), // Board operations remain available if only the journal fails.
    ]);
    return {
      tasks: tasks.items,
      filters: params,
      taskActivity: activity,
      activityType,
    };
  } catch (err) {
    return {
      tasks: [],
      filters: params,
      taskActivity: null,
      activityType,
      error: (err as Error).message,
    };
  }
};
