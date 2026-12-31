import { apiFetch } from '$lib/server/api';
import type { RequestHandler } from './$types';
import { z } from 'zod';

export const GET: RequestHandler = async (event) => {
  const { thread, message, file } = event.params;
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
  });
  if (![thread, message, file].every((id) => z.string().uuid().safeParse(id).success))
    return new Response('Anexo indisponível.', { status: 404, headers });
  const path = `/api/opportunities/inbox/${thread}/messages/${message}/files/${file}`;
  const response = await apiFetch(event, path).catch(() => null);
  if (!response?.ok)
    return new Response(
      'Não foi possível descarregar o anexo. Atualize a conversa e tente novamente.',
      {
        status: response?.status === 404 ? 404 : 503,
        headers,
      },
    );
  headers.set('Content-Type', 'application/octet-stream');
  headers.set('Content-Disposition', response.headers.get('content-disposition') || 'attachment');
  return new Response(response.body, { headers });
};
