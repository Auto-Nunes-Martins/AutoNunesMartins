import type { VehicleListItem } from '$lib/server/vehicles';
import type { Fuel, PublicSpecifications } from '@anm/types';

export const comparisonLimit = 4;
export const fuels: Record<Fuel, string> = {
  GASOLINE: 'Gasolina',
  DIESEL: 'Gasóleo',
  HYBRID: 'Híbrido',
  PLUGIN_HYBRID: 'Híbrido plug-in',
  ELECTRIC: 'Elétrico',
  LPG: 'GPL',
};

// Only public-facing catalogue fields stay in the in-memory comparison.
// No persistence of stock, identifiers or signed image paths on the device.
export function compareFields(v: VehicleListItem) {
  const { id, brand, model, licensePlate } = v;
  return { id, brand, model, licensePlate };
}
export type StockChoice = ReturnType<typeof compareFields>;
export interface CommercialVehicle {
  id: string;
  brand: string;
  model: string;
  year: number;
  mileage: number | null;
  fuel: Fuel;
  specifications: PublicSpecifications | null;
  transmission: 'MANUAL' | 'AUTOMATIC' | null;
  status: 'AVAILABLE' | 'RESERVED';
  price: string | null;
  priceOnRequest: boolean;
  validUntil: string | null;
  thumbnailUrl: string | null;
  thumbnailOriginalUrl?: string | null;
}
export function readyToShow(v: VehicleListItem) {
  return (v.status === 'AVAILABLE' || v.status === 'RESERVED') && !v.sale && !v.soldDate;
}
export type StockMode = 'photos' | 'list';

export function exportChoices(items: StockChoice[]) {
  const query = new URLSearchParams({ status: 'ALL' });
  for (const item of items) query.append('escolha', item.id);
  return query.toString();
}
export function selectedVehicleIds(params: URLSearchParams) {
  const ids = params.getAll('escolha');
  if (
    ids.length > comparisonLimit ||
    ids.some((id) => !/^[A-Za-z0-9_-]{1,100}$/.test(id)) ||
    new Set(ids).size !== ids.length
  )
    return null;
  return ids;
}
