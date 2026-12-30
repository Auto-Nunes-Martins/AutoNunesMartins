import { env } from '$env/dynamic/private';
import { PUBLIC_BACKEND_URL } from '$env/static/public';
import { unavailableVehicleSchema } from '../unavailableVehicle';
import {
  emptyStock,
  publicCatalogSchema,
  publicVehicleSchema,
  slugPattern,
  type PublicStock,
  type PublicVehicle,
} from '../publicVehicles';

// Native server fetch intentionally avoids SvelteKit credential forwarding and CRM auth helpers.
export async function publicRequest(path: string, headers: Record<string, string> = {}) {
  return fetch(
    new URL(`/api/public/vehicles${path}`, env.INTERNAL_BACKEND_URL || PUBLIC_BACKEND_URL),
    {
      headers: { accept: 'application/json', ...headers },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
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
    const response = await publicRequest(`/${slug}/related`);
    if (!response.ok) return [];
    return publicVehicleSchema
      .array()
      .max(5)
      .parse(await response.json());
  } catch {
    return [];
  }
}

function liveOffers(vehicles: PublicVehicle[]) {
  const now = Date.now();
  return vehicles
    .filter(
      ({ availability, promotion }) =>
        availability === 'AVAILABLE' &&
        promotion &&
        Date.parse(promotion.startsAt) <= now &&
        now < Date.parse(promotion.endsAt),
    )
    .slice(0, 4);
}

export async function loadPublicCampaigns(stock: Promise<PublicStock>) {
  try {
    const response = await publicRequest('/campaigns');
    if (response.ok) {
      const body = await response.json();
      const vehicles = publicVehicleSchema.array().max(4);
      // A confirmed empty list is authoritative. The optional stand selection
      // must never invalidate a valid set of offers.
      const items = liveOffers(vehicles.parse(body.items));
      const selection = vehicles.safeParse(body.selection);
      return {
        items,
        selection: selection.success
          ? selection.data.filter(
              (vehicle) => vehicle.availability === 'AVAILABLE' && !vehicle.promotion,
            )
          : [],
      };
    }
    if (response.status < 500) return { items: [], selection: [] };
  } catch {
    // Network failures and malformed responses can use the same public snapshot below.
  }
  // The homepage already fetched these validated prices in parallel. Never
  // reuse a previous visit, expired prices or a non-promotional vehicle.
  const snapshot = await stock;
  return {
    items: snapshot.status === 'ready' ? liveOffers(snapshot.catalog.items) : [],
    selection: [],
  };
}
