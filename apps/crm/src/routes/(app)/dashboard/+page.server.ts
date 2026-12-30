import { env } from '$env/dynamic/private';
import type { PageServerLoad } from './$types';
import { rethrowAuthError } from '$lib/server/api';
import {
  dashboardApi,
  type DashboardPayload,
  type DashboardHighlight,
} from '$lib/server/dashboard';
type DashboardResult =
  | { kind: 'ok'; payload: DashboardPayload }
  | { kind: 'error'; message: string };
export const load: PageServerLoad = async (event) => {
  event.depends?.('crm:overview');
  // Avoid racing the layout for the first five authenticated reads on a cold service.
  if (env.VERCEL === '1') await event.parent();
  const overview = dashboardApi
    .get(event)
    .then((payload): DashboardResult => ({ kind: 'ok', payload }))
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
