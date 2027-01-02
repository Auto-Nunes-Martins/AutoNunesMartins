import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';
import type { PublicSpecifications } from '@anm/types';
import type { VehicleCreate, VehicleFilter, VehicleStatus, Fuel } from '@anm/types';
import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';

export interface VehicleListItem {
  offer?:{price:string;validUntil:string};
  basePriceOnly?:boolean;
  publicPriceOnRequest?:boolean;
  isTradeIn?: boolean;
  webPublished?: boolean;
  publicSlug?: string | null;
  sale?: { id: string } | null;
  id: string;
  brand: string;
  model: string;
  year: number;
  fuel: Fuel;
  mileage: number | null;
  vin: string | null;
  /** Portuguese license plate, canonical "XX-XX-XX" or null. */
  licensePlate: string | null;
  purchasePrice: string;
  salePrice: string | null;
  status: VehicleStatus;
  acquisitionDate: string;
  soldDate: string | null;
  photos: string[];
  pendingDocFlags: Record<string, boolean>;
  thumbnailUrl: string | null;
  thumbnailOriginalUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleListResponse {
  items: VehicleListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface VehicleExpenseDto {
  id: string;
  vehicleId: string;
  category: string;
  description: string;
  amount: string;
  vatAmount?: string | null;
  vatDate?: string | null;
  date: string;
  createdAt: string;
}

export interface VehicleDetailResponse {
  offer?:{price:string;validUntil:string};
  basePriceOnly?:boolean;
  reservation?: { id: string; deposit: string; customer: { id: string; name: string; nif: string } } | null;
  galleryFraming?: Record<string, import('@anm/types').GalleryPhotoFraming>;
  webPublished: boolean;
  publicSlug: string | null;
  publicDescription: string | null;
  publicPriceOnRequest?: boolean;
  /** @deprecated Compatibility mirror of photos, never a public subset. */
  publicPhotoPaths: string[];
  publicTransmission: 'MANUAL' | 'AUTOMATIC' | null;
  publicSpecifications?: PublicSpecifications | null;
  id: string;
  brand: string;
  model: string;
  year: number;
  fuel: Fuel;
  mileage: number | null;
  vin: string | null;
  licensePlate: string | null;
  purchasePrice: string;
  salePrice: string | null;
  status: VehicleStatus;
  acquisitionDate: string;
  soldDate: string | null;
  description: string | null;
  photos: string[];
  pendingDocFlags: { financing: boolean; imt: boolean; registration: boolean; docs: boolean };
  createdAt: string;
  updatedAt: string;
  expenses: VehicleExpenseDto[];
  expensesTotal: string;
  expensesVat?: string;
  figures: {
    margin: string;
    vatAmount: string;
    commission: string;
    realProfit: string;
  } | null;
  sale: {
    id: string;
    salePrice: string;
    vatAmount: string;
    commission: string;
    realProfit: string;
    saleDate: string;
    deliveryStatus: string;
    customer: { id: string; name: string; nif: string };
  } | null;
  /**
   * Set when this vehicle entered stock as a customer trade-in. Lets the
   * detail page show the originating trade-in sale with a link back
   * to the originating sale. Null for vehicles purchased the regular way.
   */
  sourceTradeIn: {
    id: string;
    allowanceValue: string;
    sale: {
      id: string;
      saleDate: string;
      cancelledAt: string | null;
      cancellationDecision: {
        tradeInAction?: 'RETURN' | 'KEEP';
        independentPurchasePrice?: string;
      } | null;
      customer: { id: string; name: string };
      vehicle: { id: string; brand: string; model: string; year: number };
    };
  } | null;
}

export type VehicleListParams = VehicleFilter & {
  catalogue?:1;
  page?: number;
  pageSize?: number;
  sortBy?: 'createdAt' | 'acquisitionDate' | 'salePrice' | 'purchasePrice' | 'mileage' | 'year';
  sortDir?: 'asc' | 'desc';
  /**
   * Negative status filter. Used by /viaturas to exclude DRAFTs from the
   * main table (DRAFTs have their own highlighted section above).
   */
  notStatus?: VehicleStatus;
};

function toQuery(params: Record<string, unknown>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

type Ev = Pick<RequestEvent, 'locals' | 'fetch'>;

export const vehiclesApi = {
  webPublication(
    event: Ev,
    id: string,
    body:
      | { published: false }
      | {
          published: true;
          priceOnRequest?: boolean;
          description: string;
          /** @deprecated Ignored by the backend; all vehicle photos follow publication. */
          photoPaths?: string[];
          transmission: 'MANUAL' | 'AUTOMATIC' | null;
          specifications?: PublicSpecifications;
        },
  ): Promise<{ published: boolean; slug: string | null }> {
    return apiJson(event, `/api/vehicles/${id}/web-publication`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  list(event: Ev, params: VehicleListParams = {}): Promise<VehicleListResponse> {
    return apiJson<VehicleListResponse>(event, `/api/vehicles${toQuery(params)}`);
  },
  get(event: Ev, id: string, catalogue=false): Promise<VehicleDetailResponse> {
    return apiJson<VehicleDetailResponse>(event, `/api/vehicles/${encodeURIComponent(id)}${catalogue?"?catalogue=1":""}`);
  },
  create(event: Ev, body: VehicleCreate, requestKey?: string): Promise<{ id: string; status?: string }> {
    return apiJson<{ id: string; status?: string }>(event, '/api/vehicles', {
      method: 'POST',
      ...(requestKey ? { headers: { 'Idempotency-Key': requestKey } } : {}),
      body: JSON.stringify(body),
    });
  },
  update(event: Ev, id: string, body: Partial<VehicleCreate>): Promise<{ ok: true }> {
    return apiJson(event, `/api/vehicles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
  delete(event: Ev, id: string, draftOnly = false): Promise<{ ok: true }> {
    return apiJson(event, `/api/vehicles/${id}${draftOnly ? '/draft' : ''}`, { method: 'DELETE' });
  },
  /**
   * Promote a DRAFT vehicle to AVAILABLE through the publication flow
   * used for incoming trade-ins before they can be offered for sale.
   * The backend requires a price and description.
   */
  publish(
    event: Ev,
    id: string,
    body: { salePrice: string; description: string },
  ): Promise<{ ok: true }> {
    return apiJson(event, `/api/vehicles/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  signedPhotos(event: Ev, id: string): Promise<{ photos: SignedVariantPhoto[] }> {
    return apiJson(event, `/api/vehicles/${id}/photos/signed`);
  },
};
