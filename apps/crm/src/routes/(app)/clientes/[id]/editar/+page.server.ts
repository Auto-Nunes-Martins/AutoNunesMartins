import { crmPath } from '$lib/paths';
import { error, fail, redirect } from '@sveltejs/kit';
import { customerCreateSchema } from '@anm/types';
import { customersApi } from '$lib/server/customers';
import { ApiError, rethrowAuthError } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  try {
    const customer = await customersApi.get(event, event.params.id);
    return { customer };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Cliente não encontrado');
    }
    rethrowAuthError(err);
    throw err;
  }
};

function parseForm(fd: FormData) {
  const get = (k: string) => (fd.get(k) ?? '').toString().trim();
  const opt = (k: string) => {
    const v = get(k);
    return v === '' ? undefined : v;
  };
  return {
    name: get('name'),
    phone: get('phone'),
    email: opt('email'),
    address: opt('address'),
    nif: get('nif'),
    notes: opt('notes'),
  };
}

export const actions: Actions = {
  submit: async (event) => {
    const fd = await event.request.formData();
    const parsed = customerCreateSchema.safeParse(parseForm(fd));
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        issues: parsed.error.issues,
      });
    }
    try {
      // Missing inputs and empty fields that were empty on entry are not
      // instructions to remove information another editor may have added.
      const fields = { ...parsed.data } as Omit<import('@anm/types').CustomerUpdate, 'id'>;
      for (const field of ['email', 'address', 'notes'] as const) {
        if (fd.get('had-' + field) === '1' && fd.has(field) && !parsed.data[field])
          fields[field] = null;
      }
      await customersApi.update(event, event.params.id, fields);
      return { id: event.params.id };
    } catch (err) {
      if (err instanceof ApiError) {
        const feedback = err.body as {
          field?: string;
          issues?: { path: (string | number)[]; message: string }[];
        } | null;
        return fail(err.status, {
          field: feedback?.field,
          issues: feedback?.issues,
          error:
            (err.body as { error?: string } | null)?.error ?? 'Não foi possível guardar a ficha.',
        });
      }
      throw err;
    }
  },
  delete: async (event) => {
    try {
      await customersApi.delete(event, event.params.id);
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha ao eliminar.',
        });
      }
      throw err;
    }
    throw redirect(302, crmPath('/clientes'));
  },
};
