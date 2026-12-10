import { error, fail } from '@sveltejs/kit';
import { RoleEnum, type Role } from '@anm/types';
import { apiJson, ApiError, apiErrorMessage } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

type Member = {
  id: string;
  name: string;
  email: string;
  imageUrl: string | null;
  role: Role;
  createdAt: string;
  deactivatedAt: string | null;
  sales: number;
  completions: number;
  vehicles: number;
};

export const load: PageServerLoad = async (event) => {
  await event.parent();
  try {
    return await apiJson<{ items: Member[] }>(event, '/api/team');
  } catch (err) {
    if (err instanceof ApiError) error(err.status, apiErrorMessage(err.status));
    throw err;
  }
};

export const actions: Actions = {
  role: async (event) => {
    const form = await event.request.formData();
    const id = form.get('id');
    const role = RoleEnum.safeParse(form.get('role'));
    const previous = RoleEnum.safeParse(form.get('previous'));
    if (typeof id !== 'string' || !id || !role.success || !previous.success)
      return fail(400, { message: 'Escolha um membro e um perfil.' });
    try {
      await apiJson(event, '/api/team/' + encodeURIComponent(id) + '/role', {
        method: 'PATCH',
        body: JSON.stringify({ role: role.data, previous: previous.data }),
      });
      return { id, message: 'Perfil atualizado.' };
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      return fail(err.status, {
        id,
        message:
          err.status === 409
            ? 'Este perfil mudou. Atualize a página antes de tentar novamente.'
            : err.status === 400
              ? 'Escolha outro membro para alterar o perfil.'
              : apiErrorMessage(err.status),
      });
    }
  },
};
