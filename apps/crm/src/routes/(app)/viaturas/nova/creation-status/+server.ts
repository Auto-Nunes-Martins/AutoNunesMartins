import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { apiFetch, apiJson } from '$lib/server/api';
import { vehicleCreateSchema } from '@anm/types';
import { parseFormToVehicleCreate } from '$lib/server/vehicleCreation';

export const POST: RequestHandler = async (event) => {
  const key = z.string().uuid().safeParse(event.url.searchParams.get('key'));
  if (!key.success) return json({ error: 'Pedido inválido.' }, { status: 400 });
  try {
    const data = vehicleCreateSchema.safeParse(parseFormToVehicleCreate(await event.request.formData()));
    const { access } = await apiJson<{ access: { editCatalog: boolean } }>(event, '/api/me');
    const response = await apiFetch(event, `/api/vehicles/creation-requests/${key.data}/verify`, {
      method: 'POST', body: JSON.stringify(data.success ? (access.editCatalog ? { ...data.data, status: 'DRAFT' } : data.data) : null),
    });
    return new Response(response.body, { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  } catch {
    return json({ error: 'Ainda não foi possível verificar a criação.' }, { status: 503 });
  }
};

export const GET: RequestHandler = async (event) => {
  const key = z.string().uuid().safeParse(event.url.searchParams.get('key'));
  if (!key.success) return json({ error: 'Pedido inválido.' }, { status: 400 });
  try {
    const response = await apiFetch(event, `/api/vehicles/creation-requests/${key.data}`);
    return new Response(response.body, { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  } catch {
    return json({ error: 'Ainda não foi possível verificar a criação. Verifique a ligação e tente novamente.' }, { status: 503 });
  }
};
