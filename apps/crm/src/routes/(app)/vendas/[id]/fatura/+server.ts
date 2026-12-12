import { apiFetch } from '$lib/server/api';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async event => {
  const res = await apiFetch(event, '/api/sales/' + encodeURIComponent(event.params.id) + '/invoice');
  if (!res.ok) return new Response(null, { status: res.status });
  return new Response(res.body, { headers: { 'Content-Type': 'application/pdf',
    'Content-Disposition': 'inline; filename="fatura.pdf"', 'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox' } });
};
