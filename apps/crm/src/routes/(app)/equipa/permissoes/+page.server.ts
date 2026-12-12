import { error, fail } from '@sveltejs/kit';
import { configurableRoles, type RoleAccess } from '@anm/types';
import { apiJson, ApiError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

type Policy = { role: string; label: string; revision: string | null; access: RoleAccess };
export const load: PageServerLoad = async (event) => {
  await event.parent();
  return apiJson<{ items: Policy[] }>(event, '/api/team/policies');
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const definition = configurableRoles.find((item) => item.role === form.get('role'));
    if (!definition) error(400, 'Perfil inválido.');
    try {
      await apiJson(event, '/api/team/policies/' + definition.role, {
        method: 'PUT',
        body: JSON.stringify({
          revision: form.get('revision') || null,
          access: {
            dashboard: form.get('dashboard'),
            createVehicle: form.has('createVehicle'),
            editCatalog: form.has('editCatalog'),
            socialPublishing: form.has('socialPublishing'),
          },
        }),
      });
      return { message: 'Permissões guardadas.' };
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      return fail(err.status, {
        message:
          err.status === 409
            ? 'O perfil mudou entretanto. Atualize a página.'
            : 'Não foi possível guardar as permissões.',
      });
    }
  },
};
