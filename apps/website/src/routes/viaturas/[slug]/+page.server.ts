import { error } from '@sveltejs/kit';
import { loadPublicVehicle, loadRelatedVehicles } from '$lib/server/publicVehicles';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' });
  // Start the critical request first. Handle optional failures even before the detail resolves.
  const detail = loadPublicVehicle(params.slug);
  const related = loadRelatedVehicles(params.slug).catch(() => []);
  const result = await detail;
  if (!result.vehicle) {
    if (result.status === 503) setHeaders({ 'retry-after': '120' });
    error(result.status === 404 ? 404 : 503, {
      message:
        result.status === 404
          ? 'Esta viatura já não está disponível.'
          : 'A ficha está temporariamente indisponível.',
      ...('unavailableVehicle' in result && result.unavailableVehicle
        ? { unavailableVehicle: result.unavailableVehicle }
        : {}),
    });
  }
  // Render fast results as HTML. Beyond this small extra budget, stream the same
  // request (bounded by the API timeout) without holding up the first response.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ready = await Promise.race([
      related,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 120);
      }),
    ]);
    return { vehicle: result.vehicle, relatedVehicles: ready ?? related };
  } finally {
    clearTimeout(timer);
  }
};
