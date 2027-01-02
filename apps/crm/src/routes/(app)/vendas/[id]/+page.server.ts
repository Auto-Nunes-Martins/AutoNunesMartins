import { deliveryDateError } from '@anm/types/sale';
import { crmPath } from '$lib/paths';
import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import {
  saleDocumentTaskSchema,
  saleAttributionSchema,
  DeliveryStatusEnum,
  saleCancellationDecisionSchema,
  saleCancellationSchema,
  saleCommissionSchema,
} from '@anm/types';
import { salesApi } from '$lib/server/sales';
import { vehiclesApi } from '$lib/server/vehicles';
import { activityApi, type ActivityListParams, type ActivityListResult } from '$lib/server/activity';
import { ApiError, rethrowAuthError, apiFailure, apiJson } from '$lib/server/api';
import type { RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  try {
    const [sale, resolutionContext] = await Promise.all([
      salesApi.get(event, event.params.id),
      salesApi.resolutionContext(event, event.params.id),
    ]);

    // Build the timeline by asking the activity log for every event whose
    // entity is either *this sale* or *the vehicle linked to the sale*. The
    // vehicle half is what surfaces things like "documento marcado em falta"
    // or "viatura adicionada", since the doc-checklist lives on the Vehicle
    // model (pendingDocFlags), not on the Sale. Streamed so the rest of the
    // page renders immediately.
    const requestedPage = Number(event.url.searchParams.get('activityPage') ?? 1);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const timelineParams: ActivityListParams = {
      scope: [
        { type: 'sale', id: sale.id },
        { type: 'vehicle', id: sale.vehicle.id },
      ],
      pageSize: 100,
    };
    const timeline: Promise<ActivityListResult & { _error?: string; _status?: number }> =
      activityApi
        .list(event, { ...timelineParams, page })
        .then((result) =>
          page > result.pageCount
            ? activityApi.list(event, { ...timelineParams, page: result.pageCount })
            : result,
        )
        .catch((err) => ({
          items: [],
          total: 0,
          page: 1,
          pageSize: 100,
          pageCount: 1,
          ...apiFailure(err),
        }));

    // Resolve only the cover in the authenticated vehicle gallery. A missing
    // file or a slow storage response must never hold up the actual record.
    const coverPath = sale.vehicle.photos?.[0];
    const coverPhoto = coverPath
      ? vehiclesApi.signedPhotos(event, sale.vehicle.id)
          .then(({ photos }) => photos.find(photo => photo.path === coverPath) ?? null)
          .catch(() => null)
      : null;

    return { sale, timeline, resolutionContext, coverPhoto };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Venda não encontrada');
    }
    rethrowAuthError(err);
    throw err;
  }
};

const deliverySchema = z.object({
  deliveryStatus: DeliveryStatusEnum,
  deliveryDate: z.string().optional(),
});

async function saveAccountChange(event: RequestEvent, path: string, init: RequestInit) {
  try {
    await apiJson(event, '/api/sales/' + encodeURIComponent(event.params.id!) + '/' + path, { method: 'POST', ...init });
    return { accountSaved: true };
  } catch (err) {
    if (err instanceof ApiError) return fail(err.status, {
      accountError: (err.body as { error?: string })?.error ?? 'Não foi possível guardar. Tente novamente.',
    });
    throw err;
  }
}

export const actions: Actions = {
  receipt: async event => {
    const data = Object.fromEntries(await event.request.formData());
    return saveAccountChange(event, 'receipts', { body: JSON.stringify(data) });
  },
  finance: async event => {
    const data = await event.request.formData();
    return saveAccountChange(event, 'finance-expected', { body: JSON.stringify({
      amount: data.get('amount') || null, previous: data.get('previous') || null,
    }) });
  },
  voidReceipt: async event => {
    const data = await event.request.formData();
    return saveAccountChange(event, 'receipts/' + encodeURIComponent(String(data.get('id'))) + '/void', {
      body: JSON.stringify({ reason: data.get('reason') }),
    });
  },
  invoice: async event => {
    const data = await event.request.formData();
    const pdf = data.get('pdf');
    if (!pdf || typeof pdf === 'string' || !pdf.size || pdf.size > 4 * 1024 * 1024)
      return fail(400, { accountError: 'Escolha o PDF da fatura, até 4 MB.' });
    return saveAccountChange(event, 'invoice', {
      headers: { 'Content-Type': 'application/pdf', 'x-invoice-number': encodeURIComponent(String(data.get('number') ?? '')) },
      body: await pdf.arrayBuffer(),
    });
  },
  attribution: async (event) => {
    const fields = await event.request.formData();
    const input = saleAttributionSchema.safeParse({
      origin: fields.get('origin') || undefined,
      opportunityId: fields.get('opportunityId') || undefined,
      expectedOrigin: fields.get('expectedOrigin'),
      expectedOpportunityId: fields.get('expectedOpportunityId') || null,
    });
    if (!input.success) return fail(400, { attributionError: 'Reveja a origem do negócio.' });
    try {
      await salesApi.updateAttribution(event, event.params.id, input.data);
      return { attributionSaved: true };
    } catch (err) {
      if (err instanceof ApiError)
        return fail(err.status, {
          attributionError:
            (err.body as { error?: string })?.error ?? 'Não foi possível guardar a origem.',
        });
      throw err;
    }
  },
  documentTask: async (event) => {
    const fields = await event.request.formData();
    const dates = saleDocumentTaskSchema.safeParse({
      dueDate: fields.get('dueDate'),
      reminderDate: fields.get('reminderDate') || undefined,
    });
    if (!dates.success)
      return fail(400, { documentTaskError: dates.error.issues[0]?.message ?? 'Reveja as datas.' });
    try {
      await salesApi.createDocumentTask(event, event.params.id, dates.data);
      return { documentTaskSaved: true };
    } catch (err) {
      if (err instanceof ApiError)
        return fail(err.status, {
          documentTaskError:
            (err.body as { error?: string })?.error ?? 'Não foi possível criar a tarefa.',
        });
      throw err;
    }
  },
  commission: async (event) => {
    const fd = await event.request.formData();
    const preserveLegacy = fd.get('commission') === '' && fd.has('legacyNet');
    const value = preserveLegacy ? fd.get('legacyNet') : fd.get('commission');
    const parsed = saleCommissionSchema.safeParse(value === '' ? '0' : value);
    if (!parsed.success) {
      return fail(400, { commissionError: 'Indique um valor de comissão válido em euros.' });
    }
    try {
      await salesApi.updateCommission(event, event.params.id, parsed.data, {
        gross: !preserveLegacy && fd.get('gross') === 'true',
      });
      return { commissionSaved: true };
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, {
          commissionError:
            (err.body as { error?: string } | null)?.error ?? 'Falha ao guardar a comissão.',
          commissionInput: parsed.data,
        });
      }
      throw err;
    }
  },
  reviewCancellation: async (event) => {
    const fd = await event.request.formData();
    const parsed = saleCancellationDecisionSchema.safeParse({
      reason: fd.get('reason'),
      operation: fd.get('operation') || undefined,
      tradeInAction: fd.get('tradeInAction') || undefined,
      independentPurchasePrice: fd.get('independentPurchasePrice') || undefined,
      independentAcquisitionDate: fd.get('independentAcquisitionDate') || undefined,
    });
    if (!parsed.success)
      return fail(400, {
        cancellation: true,
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
      });
    try {
      return {
        cancellation: true,
        review: await salesApi.previewCancellation(event, event.params.id, parsed.data),
      };
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as { error?: string; dependencySaleId?: string } | null;
        return fail(err.status, {
          cancellation: true,
          error: body?.error ?? 'Falha ao rever a anulação.',
          dependencySaleId: body?.dependencySaleId,
        });
      }
      throw err;
    }
  },
  cancelSale: async (event) => {
    const fd = await event.request.formData();
    const parsed = saleCancellationSchema.safeParse({
      decision: {
        reason: fd.get('reason'),
        operation: fd.get('operation') || undefined,
        tradeInAction: fd.get('tradeInAction') || undefined,
        independentPurchasePrice: fd.get('independentPurchasePrice') || undefined,
        independentAcquisitionDate: fd.get('independentAcquisitionDate') || undefined,
      },
      reviewToken: fd.get('reviewToken'),
      confirmed: fd.get('confirmed') === 'yes',
      deletionConfirmation: fd.get('deletionConfirmation') || undefined,
    });
    if (!parsed.success)
      return fail(400, {
        cancellation: true,
        error: 'Reveja os efeitos e confirme explicitamente a anulação.',
      });
    try {
      const result = await salesApi.cancel(event, event.params.id, parsed.data);
      if (result.deleted) redirect(303, crmPath('/vendas?eliminada=1'));
    } catch (err) {
      if (err instanceof ApiError)
        return fail(err.status, {
          cancellation: true,
          error: (err.body as { error?: string } | null)?.error ?? 'Falha ao anular a venda.',
        });
      throw err;
    }
    redirect(303, crmPath(`/vendas/${event.params.id}`));
  },
  delivery: async (event) => {
    const fd = await event.request.formData();
    const parsed = deliverySchema.safeParse({
      deliveryStatus: (fd.get('deliveryStatus') ?? '').toString(),
      deliveryDate: (fd.get('deliveryDate') ?? '').toString() || undefined,
    });
    if (!parsed.success) {
      return fail(400, { error: parsed.error.issues[0]?.message ?? 'Dados inválidos' });
    }
    const issue=deliveryDateError(parsed.data.deliveryStatus,parsed.data.deliveryDate);
    if(issue) return fail(400,{error:issue});
    try {
      await salesApi.updateDelivery(event, event.params.id, {
        deliveryStatus: parsed.data.deliveryStatus,
        deliveryDate: parsed.data.deliveryDate ?? null,
      });
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, {
          error: (err.body as { error?: string } | null)?.error ?? 'Falha.',
        });
      }
      throw err;
    }
  },
};
