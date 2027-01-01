import { readable } from 'svelte/store';
import { act, users } from './data.ts';

export const base = '';
export const browser = true;
const current = { url: new URL(location.href), data: { currentUser: users[0] } };
export const navigating = { to: null };
export const page = Object.assign(readable(current), current);
// Static fixture. The real SvelteKit suite covers transition hooks and scroll.
export const onNavigate = () => {};
export const afterNavigate = () => {};
export const goto = async (href, options = {}) => {
  const url = new URL(href, location.href);
  const id = new URL(location.href).searchParams.get('id');
  if (
    id &&
    url.origin === location.origin &&
    url.pathname === location.pathname &&
    url.searchParams.get('id') === id &&
    !url.searchParams.has('caixa')
  ) {
    history[options.replaceState ? 'replaceState' : 'pushState'](null, '', url);
    current.url = url;
    page.url = url;
    window.dispatchEvent(new Event('fixture-navigation'));
    return;
  }
  location.assign(url.href);
};
export const invalidateAll = async (detail) =>
  window.dispatchEvent(new CustomEvent('fixture-update', { detail }));
export async function sessionFetch(input) {
  const url = new URL(input, location.href);
  if (url.pathname.endsWith('/atualizar')) return Response.json({ ok: true });
  if (!url.pathname.includes('/anexos/') || window.fixtureFileError)
    return new Response(null, { status: 503 });
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#131316';
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = '#fff';
  ctx.font = '24px sans-serif';
  ctx.fillText('Fotografia de demonstração', 48, 100);
  const bytes = await new Promise((resolve) => canvas.toBlob(resolve));
  return new Response(bytes, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="Retoma.png"',
    },
  });
}

export function enhance(form, submit) {
  async function send(event) {
    event.preventDefault();
    let cancelled = false;
    const formData = new FormData(form, event.submitter);
    const complete = await submit?.({
      formData,
      formElement: form,
      cancel: () => {
        cancelled = true;
      },
    });
    if (cancelled) return;
    const fields = Object.fromEntries(formData);
    window.fixtureSubmission = fields;
    const problem = window.fixtureError;
    window.fixtureError = '';
    const result = problem
      ? { type: 'failure', data: { action: fields.action, error: problem, fields } }
      : window.fixtureUncertain && fields.action === 'email'
        ? { type: 'success', data: { action: 'email', saved: true, emailStatus: 'UNCERTAIN' } }
        : act(formData, new URL(location.href));
    window.fixtureUncertain = false;
    async function update({ reset } = {}) {
      if (result.type === 'redirect') return goto(result.location);
      if (reset) form.reset();
      await invalidateAll(result.data);
    }
    if (complete) await complete({ result, update });
    else await update();
  }
  form.addEventListener('submit', send);
  return { destroy: () => form.removeEventListener('submit', send) };
}
