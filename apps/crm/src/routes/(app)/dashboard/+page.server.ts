import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { layoutCookie, resolveLayout } from '$lib/components/dashboard/layouts';
import { crmPath } from '$lib/paths';
import { apiFailure, rethrowAuthError } from '$lib/server/api';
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
  const { access, currentUser, clerkUserId } = await event.parent();
  if (access.dashboard === 'off') redirect(303, crmPath('/viaturas'));
  const overview = (
    access.dashboard === 'personal'
      ? dashboardApi
          .personal(event)
          .then((payload): DashboardResult => ({ kind: 'personal', payload }))
      : dashboardApi.get(event).then((payload): DashboardResult => ({ kind: 'ok', payload }))
  ).catch((err): DashboardResult => {
    rethrowAuthError(err);
    return { kind: 'error', message: apiFailure(err)._error };
  });
  const showcase = dashboardApi
    .highlights(event)
    .then(({ items }) => ({ highlights: items, highlightsUnavailable: false }))
    .catch((err) => {
      rethrowAuthError(err);
      return { highlights: [] as DashboardHighlight[], highlightsUnavailable: true };
    });
  // Both determine the layout. Start them together and render the overview in one pass.
  const priorities = dashboardApi.workday(event).catch((err) => {
    rethrowAuthError(err);
    return null;
  });
  const [dashboard, publication, workday] = await Promise.all([overview, showcase, priorities]);
  const preference = event.cookies?.get(layoutCookie(currentUser?.id ?? clerkUserId));
  return {
    dayStart: Date.now(),
    dashboard,
    workday,
    ...publication,
    initialLayout: resolveLayout(preference).id,
  };
};
