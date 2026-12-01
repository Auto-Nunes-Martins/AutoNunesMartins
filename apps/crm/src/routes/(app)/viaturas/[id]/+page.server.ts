import { error, fail } from '@sveltejs/kit';
import { vehicleExpenseCreateSchema, vehicleExpenseUpdateSchema, type FacebookHistory } from '@anm/types';
import { vehiclesApi } from '$lib/server/vehicles';
import { expensesApi } from '$lib/server/vehicleExpenses';
import { dashboardApi } from '$lib/server/dashboard';
import { homepageHighlightStatus, type HighlightStatus } from '$lib/highlights/highlightStatus';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import { normalizeDecimal } from '$lib/forms/numericField';
import { calculateInvoiceVat } from '$lib/vehicles/invoiceVat';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  try {
    const vehicle = await vehiclesApi.get(event, event.params.id);

    // Only the vehicle is required to render the page. Start independent
    // lookups together and stream them so storage cannot block its details.
    const signedPhotos =
      vehicle.photos.length > 0
        ? vehiclesApi
            .signedPhotos(event, event.params.id)
            .then(({ photos }) => photos)
            .catch((err) => {
              rethrowAuthError(err);
              throw error(
                503,
                'Não foi possível carregar as fotografias. Atualize a página para tentar novamente.',
              );
            })
        : Promise.resolve([]);

    // Persisted carousel membership and public eligibility come from the same
    // authoritative read as the homepage, never from contextual editor drafts.
    const homepageHighlight = dashboardApi
      .highlights(event)
      .then((selection) => homepageHighlightStatus(selection, vehicle.id))
      .catch((err) => {
        rethrowAuthError(err);
        return 'unknown' as HighlightStatus;
      });
    const isFeatured = homepageHighlight.then((status) => status === 'live');
    // SvelteKit owns delivery of streamed rejections. Attach handlers now as
    // either lookup can fail before the initial response has been serialized.
    void signedPhotos.catch(() => {});
    void isFeatured.catch(() => {});

    const facebookHistory = event.parent().then(({currentUser}) =>
      currentUser?.role === 'ADMIN' ? apiJson<FacebookHistory>(event, `/api/vehicles/${vehicle.id}/facebook`) : null
    ).catch(() => null);
    return { vehicle, signedPhotos, isFeatured, homepageHighlight, facebookHistory };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Viatura não encontrada');
    }
    rethrowAuthError(err);
    throw err;
  }
};

export const actions: Actions = {
  addExpense: async (event) => {
    const fd = await event.request.formData();
    const get = (k: string) => (fd.get(k) ?? '').toString();
    const date = get('date');
    const amount = normalizeDecimal(get('amount'));
    const vatAmount = calculateInvoiceVat(amount);
    if (vatAmount === null) return fail(400, { error: 'Indique um total válido para a fatura.' });
    const raw = {
      vehicleId: event.params.id,
      category: get('category'),
      description: get('description'),
      amount,
      vatAmount,
      vatDate: get('vatDate') || date || null,
      date,
      confirmedOnSold: fd.get('confirmedOnSold') === 'true',
    };
    const parsed = vehicleExpenseCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
      });
    }
    try {
      await expensesApi.create(event, parsed.data, raw.confirmedOnSold);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.body as { error?: string; message?: string } | null;
        if (body?.error === 'SaleExistsConfirmationRequired') {
          return fail(409, {
            error: body.message ?? 'Esta viatura já está vendida.',
            soldConfirmRequired: true,
          });
        }
      }
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
        });
      }
      throw err;
    }
  },
  updateExpense: async (event) => {
    const fd = await event.request.formData();
    const get = (k: string) => (fd.get(k) ?? '').toString();
    const expenseId = get('expenseId');
    if (!expenseId) return fail(400, { error: 'expenseId em falta' });
    const confirmedOnSold = fd.get('confirmedOnSold') === 'true';
    const date = get('date');
    const amount = normalizeDecimal(get('amount'));
    const vatAmount = calculateInvoiceVat(amount);
    if (vatAmount === null) {
      return fail(400, { error: 'Indique um total válido para a fatura.', expenseId });
    }
    const raw = {
      id: expenseId,
      category: get('category'),
      description: get('description'),
      amount,
      vatAmount,
      vatDate: get('vatDate') || date || null,
      date: get('recordedDate') || date,
      confirmedOnSold,
    };
    const parsed = vehicleExpenseUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return fail(400, {
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        expenseId,
      });
    }
    const { id: _id, ...patch } = parsed.data;
    try {
      await expensesApi.update(event, expenseId, patch, confirmedOnSold);
      return { ok: true, expenseId };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return fail(409, {
          error:
            (err.body as { message?: string } | null)?.message ?? 'Esta viatura já está vendida.',
          soldConfirmRequired: true,
          expenseId,
        });
      }
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
          expenseId,
        });
      }
      throw err;
    }
  },
  deleteExpense: async (event) => {
    const fd = await event.request.formData();
    const expenseId = (fd.get('expenseId') ?? '').toString();
    const confirmedOnSold = fd.get('confirmedOnSold') === 'true';
    if (!expenseId) return fail(400, { error: 'expenseId em falta' });
    try {
      await expensesApi.delete(event, expenseId, confirmedOnSold);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return fail(409, {
          error:
            (err.body as { message?: string } | null)?.message ?? 'Esta viatura já está vendida.',
          soldConfirmRequired: true,
        });
      }
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
        });
      }
      throw err;
    }
  },
};
