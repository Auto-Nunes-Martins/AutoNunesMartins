import { env } from '$env/dynamic/private';
import { PUBLIC_BACKEND_URL } from '$env/static/public';
import { unavailableVehicleSchema } from '../unavailableVehicle';
import {
  emptyStock,
  publicCatalogSchema,
  publicVehicleSchema,
  slugPattern,
  type PublicStock,
} from '../publicVehicles';

// Native server fetch intentionally avoids SvelteKit credential forwarding and CRM auth helpers.
export async function publicRequest(
  path: string,
  headers: Record<string, string> = {},
  timeoutMs = 8000,
) {
  return fetch(
    new URL(`/api/public/vehicles${path}`, env.INTERNAL_BACKEND_URL || PUBLIC_BACKEND_URL),
    {
      headers: { accept: 'application/json', ...headers },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
}
export async function loadPublicStock(params: URLSearchParams): Promise<PublicStock> {
  // Enforce the dependency even if the public API is deployed independently.
  if (params.has('modelo') && !params.get('marca')?.trim()) return emptyStock('invalid');
  const query = new URLSearchParams(params);
  // Preserve unknown/repeated keys so the backend rejects them instead of silently broadening a search.
  try {
    const response = await publicRequest(`?${query}`);
    if (!response.ok) return emptyStock(response.status === 400 ? 'invalid' : 'unavailable');
    return { status: 'ready', catalog: publicCatalogSchema.parse(await response.json()) };
  } catch {
    return emptyStock('unavailable');
  }
}
export async function loadPublicVehicle(slug: string) {
  if (!slugPattern.test(slug) || slug.length > 180) return { status: 404 as const, vehicle: null };
  try {
    const response = await publicRequest(`/${slug}`);
    if (response.status === 404) {
      const body = await response.json().catch(() => null);
      const parsed = unavailableVehicleSchema.safeParse(body?.unavailableVehicle);
      return {
        status: 404 as const,
        vehicle: null,
        ...(parsed.success && parsed.data.slug === slug ? { unavailableVehicle: parsed.data } : {}),
      };
    }
    if (!response.ok)
      return { status: response.status === 404 ? (404 as const) : (503 as const), vehicle: null };
    const vehicle = publicVehicleSchema.parse(await response.json());
    if (vehicle.slug !== slug) return { status: 503 as const, vehicle: null };
    return { status: 200 as const, vehicle };
  } catch {
    return { status: 503 as const, vehicle: null };
  }
}

export async function loadRelatedVehicles(slug: string) {
  if (!slugPattern.test(slug) || slug.length > 180) return [];
  try {
    const response = await publicRequest(`/${slug}/related`, {}, 2500);
    if (!response.ok) return [];
    return publicVehicleSchema
      .array()
      .max(5)
      .parse(await response.json());
  } catch {
    return [];
  }
}

export async function loadPublicCampaigns() {
  try {
    const response = await publicRequest('/campaigns');
    if (response.ok) {
      const body = await response.json();
      const vehicles = publicVehicleSchema.array().max(4);
      return {
        items: vehicles.parse(body.items)
          .filter((vehicle) => vehicle.availability === 'AVAILABLE' && vehicle.promotion),
        selection: vehicles.parse(body.selection ?? [])
          .filter((vehicle) => vehicle.availability === 'AVAILABLE' && !vehicle.promotion),
      };
    }
  } catch {
    // Campaigns are optional on the homepage.
  }
  return { items: [], selection: [] };
}
