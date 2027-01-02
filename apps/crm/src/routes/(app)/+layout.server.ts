import type { RoleAccess } from '@anm/types';
import { env } from '$env/dynamic/private';
import { crmPath } from '$lib/paths';
import { redirect, error } from '@sveltejs/kit';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import type { LayoutServerLoad } from './$types';

interface MeResponse {
  access: Omit<RoleAccess, 'dashboard'> & { dashboard: 'full' | RoleAccess['dashboard'] };
  user: { id: string; clerkId: string; email: string; name: string; role: 'ADMIN' | 'MANAGER' };
}

interface VehicleStatsResponse {
  active: number;
  available: number;
  reserved: number;
  docsPending: number;
  sold: number;
  delivered: number;
  total: number;
}

interface TaskStatsResponse {
  appointments?: boolean;
  showScheduled?: boolean;
  /** Tasks assigned to the current user OR unassigned ("general"), not DONE. */
  mineActive: number;
}

// The root error page must never include a response body, token, or provider error.
async function readProfile(event: Parameters<LayoutServerLoad>[0]) {
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      const me = await apiJson<MeResponse>(event, '/api/me');
      if (
        !me?.user?.id ||
        me.user.clerkId !== event.locals.auth().userId ||
        !['ADMIN', 'MANAGER'].includes(me.user.role) ||
        !['full', 'personal', 'off'].includes(me.access?.dashboard) ||
        typeof me.access.createVehicle !== 'boolean' ||
        typeof me.access.editCatalog !== 'boolean' ||
        typeof me.access.socialPublishing !== 'boolean'
      )
        throw new SyntaxError();
      return me;
    } catch (err) {
      rethrowAuthError(err);
      const http = err instanceof ApiError ? err : null;
      const transient = http
        ? http.source === 'api' && [502, 503, 504].includes(http.status)
        : err instanceof TypeError;
      // One short retry for the profile GET only, before any dashboard fan-out.
      if (env.VERCEL === '1' && transient && attempt === 0 && Date.now() - started < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      const reason = http
        ? http.source === 'api'
          ? 'api-' + http.status
          : http.source
        : err instanceof SyntaxError
          ? 'response'
          : 'connection';
      console.error('[crm/profile]', reason);
      const message =
        reason === 'session'
          ? 'Não foi possível obter a sessão do Clerk.'
          : 'Não foi possível carregar o seu perfil no CRM.';
      error(
        503,
        message + ' Tente novamente dentro de instantes. (CRM-' + reason.toUpperCase() + ')',
      );
    }
  }
}

export const load: LayoutServerLoad = async (event) => {
  const { userId } = event.locals.auth();
  if (!userId) {
    throw redirect(302, crmPath('/'));
  }

  // On Vercel each read starts a separate service request and checks the same
  // local account. Complete first sign-in before requesting optional data.
  const profile = readProfile(event);
  if (env.VERCEL === '1') await profile;
  const optionalStats = <T>(path: string) =>
    apiJson<T>(event, path).catch((err) => {
      rethrowAuthError(err);
      return null;
    });
  const [me, vehicleStats, taskStats] = await Promise.all([
    profile,
    optionalStats<VehicleStatsResponse>('/api/vehicles/stats'),
    optionalStats<TaskStatsResponse>('/api/tasks/stats?showScheduled=false'),
  ]);
  return {
    accountNotice: event.locals.accountNotice,
    clerkUserId: userId,
    currentUser: me.user,
    access: me.access,
    vehicleStats,
    // Earlier services always counted scheduled repetitions. When the old
    // counter is displayed, open the agenda with those occurrences visible.
    taskStats: taskStats && {
      ...taskStats,
      path:
        taskStats.mineActive > 0 && taskStats.showScheduled !== false
          ? '/tarefas?showScheduled=true'
          : '/tarefas',
    },
  };
};
