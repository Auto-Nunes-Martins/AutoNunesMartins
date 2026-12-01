import { withClerkHandler } from 'svelte-clerk/server';
import { sequence } from '@sveltejs/kit/hooks';
import { base } from '$app/paths';
import type { Handle } from '@sveltejs/kit';

const security: Handle = async ({ event, resolve }) => {
  const route = event.url.pathname.slice(base.length) || '/';
  // Layout loads do not protect +server endpoints. Guard the entire server surface.
  if (route !== '/' && !event.locals.auth().userId) {
    // Enhanced actions and JSON relays must not follow a redirect to login HTML.
    const message = 'A sessão terminou. Entre novamente para continuar.';
    if (event.request.headers.get('x-sveltekit-action') === 'true') {
      return Response.json({ type: 'error', status: 401, error: { message } }, { status: 401 });
    }
    if (!event.isDataRequest && !event.request.headers.get('accept')?.includes('text/html')) {
      return Response.json({ error: message }, { status: 401 });
    }
    const key = event.url.searchParams.get('contacto');
    if (
      event.request.method === 'GET' &&
      route === '/tarefas/nova' &&
      key &&
      /^[a-f0-9]{64}$/.test(key)
    ) {
      event.cookies.set('crm_task_contact', key, {
        path: base || '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: event.url.protocol === 'https:',
        maxAge: 900,
      });
    }
    return new Response(null, { status: 303, headers: { location: base + '/' } });
  }
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(event.request.method) &&
    event.request.headers.get('origin') !== event.url.origin
  ) {
    return new Response('Origem inválida', { status: 403 });
  }
  if (event.request.method === 'GET' && route === '/a-entrar' && event.locals.auth().userId) {
    const key = event.cookies.get('crm_task_contact');
    if (key) {
      event.cookies.delete('crm_task_contact', { path: base || '/' });
      if (/^[a-f0-9]{64}$/.test(key))
        return new Response(null, {
          status: 303,
          headers: { location: base + '/tarefas/nova?contacto=' + key },
        });
    }
  }
  return resolve(event);
};
const clerk = sequence(withClerkHandler(), security);
export const handle: Handle = async (input) => {
  const { event, resolve } = input;
  // The privacy policy must be readable by crawlers without Clerk's browser handshake.
  const isPublicPrivacyPage =
    event.route.id === '/privacidade' && ['GET', 'HEAD'].includes(event.request.method);
  const response = await (isPublicPrivacyPage ? resolve(event) : clerk(input));
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};
