import { publicRequest } from './publicVehicles';
import { publicHighlightsSchema, type PublicHighlights } from '../homepageHighlights';

const empty = (): PublicHighlights => ({ configured: true, items: [] });

// Only a transient transport or service failure returns null. A valid empty
// selection, a rejected request or malformed inventory must not be replayed.
async function readHighlights(): Promise<PublicHighlights | null> {
  let response: Response;
  try {
    response = await publicRequest('/homepage-highlights');
  } catch {
    return null;
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return [502, 503, 504].includes(response.status) && !response.headers.has('retry-after')
      ? null
      : empty();
  }
  try {
    return publicHighlightsSchema.parse(await response.json());
  } catch (error) {
    // A disconnected or timed-out body is distinct from a bad response.
    return error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')
      ? null : empty();
  }
}

// The homepage already streams this promise in its reserved photo slot.
// Combine retries waiting on the same worker, never cache a resolved selection.
let scheduled: Promise<PublicHighlights> | undefined;
export async function loadHomepageHighlights(): Promise<PublicHighlights> {
  const first = await readHighlights();
  if (first) return first;
  scheduled ??= new Promise<void>((resolve) => setTimeout(resolve, 1000 + Math.random() * 500))
    .then(async () => {
      scheduled = undefined;
      return (await readHighlights()) ?? empty();
    });
  return scheduled;
}
