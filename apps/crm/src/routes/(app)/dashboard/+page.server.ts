import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { crmPath } from '$lib/paths';
import { rethrowAuthError } from '$lib/server/api';
import {
  dashboardApi,
  type DashboardPayload,
  type DashboardHighlight,
} from '$lib/server/dashboard';
type DashboardResult =
  | { kind: 'ok'; payload: DashboardPayload }
  | { kind: 'personal'; payload: Awaited<ReturnType<typeof dashboardApi.personal>> }
  | { kind: 'error'; message: string };
export const load: PageServerLoad = async (event) => {
  event.depends?.('crm:overview');
  const { access } = await event.parent();
  if (access.dashboard === 'off') redirect(303, crmPath('/viaturas'));
  const overview = (access.dashboard === 'personal'
    ? dashboardApi.personal(event).then((payload): DashboardResult => ({kind: 'personal', payload}))
    : dashboardApi.get(event).then((payload): DashboardResult => ({ kind: 'ok', payload })))
    .catch((err): DashboardResult => ({ kind: 'error', message: (err as Error).message }));
  const showcase = dashboardApi
    .highlights(event)
    .then((result) => result.items)
    .catch((err) => {
      rethrowAuthError(err);
      return [] as DashboardHighlight[];
    });
  // Both determine the layout. Start them together and render the overview in one pass.
  const [dashboard, highlights] = await Promise.all([overview, showcase]);
  return { dashboard, highlights };
};
