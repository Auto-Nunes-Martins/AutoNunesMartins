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
import type { RequestEvent } from '@sveltejs/kit';

async function submitReservation(event: RequestEvent, cancel: boolean) {
  const form = await event.request.formData();
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const amount = normalizeDecimal(field('amount'));
  const id = field('reservationId');
  const body = cancel ? { reason: field('reason') } : {
    id, customerId: field('customerId'),
    ...(field('withSignal') && { signal: { amount, receivedOn: field('receivedOn'), method: field('method'), reference: field('reference') } }),
  };
  try {
    await apiJson(event, `/api/vehicles/${encodeURIComponent(event.params.id!)}/reservation${cancel ? '/' + encodeURIComponent(id) + '/cancel' : ''}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { reservationSaved: true };
  } catch (err) {
    rethrowAuthError(err);
    if (err instanceof ApiError) return fail(err.status, { reservationError: (err.body as { error?: string })?.error ?? 'Não foi possível guardar a reserva.' });
    throw err;
  }
}

export const load: PageServerLoad = async (event) => {
  try {
    const vehicle = await vehiclesApi.get(event, event.params.id, true);

    // Keep storage off the navigation's critical path.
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

    // Resolve both header reads before rendering the destination, so returning
    // from the editor cannot briefly show the wrong action or a partial badge.
    const homepageHighlight = dashboardApi
      .highlights(event)
      .then((selection) => homepageHighlightStatus(selection, vehicle.id))
      .catch((err) => {
        rethrowAuthError(err);
        return 'unknown' as HighlightStatus;
      });
    // The streamed result can reject before the header reads resolve.
    void signedPhotos.catch(() => {});

    const facebookHistory = (await event.parent()).access.socialPublishing ? apiJson<FacebookHistory>(event, `/api/vehicles/${vehicle.id}/facebook`).catch(() => null) : null;
    const [highlight, history] = await Promise.all([homepageHighlight, facebookHistory]);
    return { vehicle, signedPhotos, homepageHighlight: highlight, facebookHistory: history };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Viatura não encontrada');
    }
    rethrowAuthError(err);
    throw err;
  }
};

export const actions: Actions = {
  reserve: (event) => submitReservation(event, false),
  cancelReservation: (event) => submitReservation(event, true),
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
