import { env } from '$env/dynamic/private';
import { PUBLIC_BACKEND_URL } from '$env/static/public';

// A single home visit fans out into five reads and then a row of covers.
// Limit that burst on each Vercel worker. A slot ends at response headers,
// so forwarding a slow photo to a phone never holds up the next request.
const feed = new Set([
  '/api/public/vehicles',
  '/api/public/vehicles/homepage-highlights',
  '/api/public/vehicles/brands',
  '/api/public/vehicles/campaigns',
  '/api/public/reviews',
]);
const waiting = new Set<() => void>();
let active = 0;

function waitForSlot(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    function resume() {
      signal.removeEventListener('abort', expire);
      resolve();
    }
    function expire() {
      waiting.delete(resume);
      reject(signal.reason);
    }
    waiting.add(resume);
    signal.addEventListener('abort', expire, { once: true });
  });
}

// Native server fetch intentionally avoids SvelteKit credential forwarding and CRM auth helpers.
export async function publicRead(
  path: `/api/public/${string}`,
  headers: Record<string, string> = {},
) {
  const url = new URL(path, env.INTERNAL_BACKEND_URL || PUBLIC_BACKEND_URL);
  // Queue time counts towards the same eight-second deadline as before.
  const signal = AbortSignal.timeout(8000);
  const read = () =>
    fetch(url, {
      headers: { accept: 'application/json', ...headers },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal,
    });
  if (env.VERCEL !== '1' || !(feed.has(url.pathname) || url.pathname.endsWith('/photos/0'))) {
    return read();
  }

  if (active < 2) active++;
  else await waitForSlot(signal);
  try {
    return await read();
  } finally {
    const next = waiting.values().next().value;
    if (next) {
      waiting.delete(next);
      next();
    } else active--;
  }
}
