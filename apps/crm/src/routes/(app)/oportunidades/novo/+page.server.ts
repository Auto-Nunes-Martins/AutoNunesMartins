import { randomUUID } from 'node:crypto';
import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
import { vehiclesApi } from '$lib/server/vehicles';
import { customersApi } from '$lib/server/customers';
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import {
  manualOpportunitySchema,
  customerCreateSchema,
  type IntakeResult,
  type IntakeMatches,
} from '@anm/types';
import { apiJson, ApiError, rethrowAuthError } from '$lib/server/api';
import { opportunitiesApi } from '$lib/server/opportunities';
import { crmPath } from '$lib/paths';
import { agendaToday } from '$lib/components/task/agenda';
import type { Actions, PageServerLoad } from './$types';

// Only accept a record id. Re-read the contact / car with the current session;
// never put a person's name, number or notes in the return URL.
async function context(event: RequestEvent) {
  const query = event.url.searchParams;
  const car = query.get('viatura'),
    person = query.get('cliente');
  if (
    (car && person) ||
    (car && !/^[a-z0-9_-]{1,128}$/i.test(car)) ||
    (person && !/^[a-z0-9_-]{1,128}$/i.test(person))
  )
    throw error(400, 'Confirme de que ficha pretende partir.');
  try {
    if (car) {
      const row = await vehiclesApi.get(event, car);
      if (
        !['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(row.status) ||
        row.soldDate ||
        row.sale
      )
        return {
          warning: 'Esta viatura já não está disponível. Pode associar outra.',
          vehicle: null,
          contact: null,
        };
      const { id, brand, model, licensePlate, status, year } = row;
      const cover = vehiclePrincipalPath(row) ?? row.photos[0];
      const thumb = cover
        ? await vehiclesApi
            .signedPhotos(event, id)
            .then(({ photos }) => photos.find((pic) => pic.path === cover))
            .catch(() => undefined)
        : undefined;
      return {
        vehicle: {
          id,
          brand,
          model,
          licensePlate,
          status,
          year,
          thumbnailUrl: thumb?.variants?.[0]?.url ?? thumb?.url ?? null,
        },
        contact: null,
        warning: null,
      };
    }
    if (person) {
      const { name, phone, id } = await customersApi.get(event, person);
      const valid = customerCreateSchema.shape.phone.safeParse(phone);
      if (!valid.success)
        return {
          warning: 'Confirme o número da ficha antes de associar este cliente.',
          contact: null,
          vehicle: null,
        };
      const matches = await apiJson<IntakeMatches>(event, '/api/opportunities/manual/check', {
        method: 'POST',
        body: JSON.stringify({ phone: valid.data }),
      });
      const same = matches.customers.some((c) => c.id === id);
      return {
        contact: { id: same ? id : null, phone: valid.data, name, matches },
        vehicle: null,
        warning: same ? null : 'O contacto mudou. Confirme a ficha antes de guardar.',
      };
    }
  } catch (e) {
    rethrowAuthError(e);
    if (e instanceof ApiError && e.status === 404)
      throw error(404, 'A ficha de origem já não está disponível.');
    throw e;
  }
  return { contact: null, vehicle: null, warning: null };
}
export const load: PageServerLoad = async (event) => {
  const options = await opportunitiesApi.options(event);
  const preset = options.intake ? await context(event) : null;
  return { requestId: randomUUID(), today: agendaToday(), intake: options.intake ?? null, preset };
};

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.formData();
    const field = (k: string) => String(form.get(k) ?? '').trim();
    const follow = field('follow');
    const parsed = manualOpportunitySchema.safeParse({
      requestId: field('requestId'),
      origin: field('origin'),
      phone: field('phone'),
      name: field('name') || undefined,
      subject: field('subject'),
      vehicleId: field('vehicleId') || undefined,
      customerId: field('customerId') || undefined,
      reviewed: field('reviewed') || undefined,
      ...(follow && {
        followUp: { action: follow, date: field('date'), time: field('time') || undefined },
      }),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      const where = String(issue.path.at(-1) ?? '');
      const messages: Record<string, string> = {
        phone:
          'Indique um número com 7 a 15 dígitos. Para números estrangeiros, inclua o indicativo.',
        name: 'Use até 120 caracteres no nome.',
        subject: 'Indique o assunto do pedido em até 120 caracteres.',
        date: 'Escolha o dia do seguimento.',
        time: 'Confirme a hora combinada.',
      };
      return fail(400, { field: where, error: messages[where] ?? 'Reveja os dados do pedido.' });
    }
    let saved: IntakeResult;
    try {
      saved = await apiJson<IntakeResult>(event, '/api/opportunities/manual', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
    } catch (e) {
      rethrowAuthError(e);
      const conflict = e instanceof ApiError && e.status === 409;
      const hint = conflict ? (e.body as { error?: string; field?: string }) : null;
      return fail(conflict ? 409 : 503, {
        field: hint?.field,
        error:
          hint?.error ??
          'Não foi possível confirmar o registo. Pode tentar novamente sem duplicar o pedido.',
      });
    }
    if ('matches' in saved)
      return fail(409, {
        matches: saved.matches,
        error: 'Confirme o contacto antes de continuar.',
      });
    redirect(303, crmPath('/oportunidades?id=' + encodeURIComponent(saved.id)));
  },
};
