import { fail } from '@sveltejs/kit';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

type Pending = { items: { id: string; email: string; createdAt: number }[]; total: number };
export const load: PageServerLoad = async (event) => {
  await event.parent();
  const page = Math.min(10000, Math.max(1, Number(event.url.searchParams.get('pagina')) || 1));
  if (event.locals.accountNotice) return { page, pending: null };
  try {
    return {
      page,
      pending: await apiJson<Pending>(event, '/api/team/accounts/invitations?page=' + page),
    };
  } catch (err) {
    rethrowAuthError(err);
    return { page, pending: null };
  }
};
export const actions: Actions = {
  default: async (event) => {
    if (event.locals.accountNotice) return fail(503, { message: event.locals.accountNotice });
    const f = await event.request.formData();
    const mode = f.get('mode'),
      email = f.get('email');
    const base = '/api/team/accounts/';
    try {
      if (mode === 'direct') {
        await apiJson(event, base + 'members', {
          method: 'POST',
          body: JSON.stringify({ name: f.get('name'), email }),
        });
        return { message: 'Conta criada. A pessoa já pode entrar no CRM com o seu email.' };
      }
      if (mode === 'revoke') {
        await apiJson(
          event,
          base + 'invitations/' + encodeURIComponent(String(f.get('id'))) + '/revoke',
          { method: 'POST' },
        );
        return { message: 'Convite revogado.' };
      }
      if (mode !== 'email' && mode !== 'link')
        return fail(400, { message: 'Escolha o tipo de convite.' });
      const { link } = await apiJson<{ link: string | null }>(event, base + 'invitations', {
        method: 'POST',
        body: JSON.stringify({ email, delivery: mode }),
      });
      return {
        link,
        message: link
          ? 'Ligação criada. Partilhe-a apenas com a pessoa convidada.'
          : 'Convite enviado por email.',
      };
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      return fail(err.status, {
        message:
          (err.body as { error?: string })?.error ??
          'Não foi possível concluir o pedido. Consulte a equipa antes de repetir.',
      });
    }
  },
};
