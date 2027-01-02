import type { Fuel, VehicleStatus, DeliveryStatus } from '@anm/types';
import { saleOriginSchema } from '@anm/types/sale';
import type { VehicleListParams } from '$lib/server/vehicles';
import type { SaleListParams } from '$lib/server/sales';
import type { CustomerListParams } from '$lib/server/customers';

const FUELS: Fuel[] = ['GASOLINE', 'DIESEL', 'HYBRID', 'PLUGIN_HYBRID', 'ELECTRIC', 'LPG'];
const STATUSES: VehicleStatus[] = [
  'DRAFT',
  'AVAILABLE',
  'RESERVED',
  'SOLD',
  'DELIVERED',
  'DOCS_PENDING',
  'RETURNED',
];

function pickFuel(value: string | null): Fuel | undefined {
  return value && (FUELS as string[]).includes(value) ? (value as Fuel) : undefined;
}
function pickStatus(value: string | null): VehicleStatus | undefined {
  return value && (STATUSES as string[]).includes(value) ? (value as VehicleStatus) : undefined;
}

export function vehiclesFilters(url: URL): VehicleListParams {
  const sp = url.searchParams;
  const params: VehicleListParams = {
    agedStock: sp.get('agedStock') === 'true' || undefined,
    brand: sp.get('brand') ?? undefined,
    model: sp.get('model') ?? undefined,
    fuel: pickFuel(sp.get('fuel')),
    // ALL records an explicit cleared filter; a fresh visit starts with available stock.
    status: sp.get('status') === 'ALL' ? undefined : (pickStatus(sp.get('status')) ?? 'AVAILABLE'),
    yearMin: sp.get('yearMin') ? Number(sp.get('yearMin')) : undefined,
    yearMax: sp.get('yearMax') ? Number(sp.get('yearMax')) : undefined,
    mileageMin: sp.get('mileageMin') ? Number(sp.get('mileageMin')) : undefined,
    mileageMax: sp.get('mileageMax') ? Number(sp.get('mileageMax')) : undefined,
    q: sp.get('q') ?? undefined,
    page: sp.get('page') ? Number(sp.get('page')) : 1,
    pageSize: 25,
    sortBy: (sp.get('sortBy') as VehicleListParams['sortBy']) ?? 'createdAt',
    sortDir: sp.get('sortDir') === 'asc' ? 'asc' : 'desc',
    // The default inventory has a separate draft section. An explicit DRAFT
    // filter uses the paginated table, including drafts beyond that section's cap.
    notStatus: sp.get('status') === 'DRAFT' ? undefined : 'DRAFT',
  };
  return params;
}

const DELIVERY_STATUSES: DeliveryStatus[] = ['PENDING', 'SCHEDULED', 'DELIVERED'];

function pickDeliveryStatus(value: string | null): DeliveryStatus | undefined {
  return value && (DELIVERY_STATUSES as string[]).includes(value)
    ? (value as DeliveryStatus)
    : undefined;
}

export function salesFilters(url: URL): SaleListParams {
  const sp = url.searchParams;
  const balance = sp.get('balance');
  const params: SaleListParams = {
    balance:
      balance === 'DUE' || balance === 'UNVERIFIED' || balance === 'SETTLED' || balance === 'CREDIT'
        ? balance
        : undefined,
    followUp:
      sp.get('vista') === 'analise' || (!sp.has('vista') && sp.has('sortBy')) ? undefined : '1',
    origin: saleOriginSchema.safeParse(sp.get('origin')).data,
    websiteContact: sp.get('websiteContact') === '1' ? '1' : undefined,
    q: sp.get('q') ?? undefined,
    deliveryStatus: pickDeliveryStatus(sp.get('deliveryStatus')),
    dateFrom: sp.get('dateFrom') ?? undefined,
    dateTo: sp.get('dateTo') ?? undefined,
    page: sp.get('page') ? Number(sp.get('page')) : 1,
    pageSize: 25,
    sortBy: (sp.get('sortBy') as SaleListParams['sortBy']) ?? 'saleDate',
    sortDir: sp.get('sortDir') === 'asc' ? 'asc' : 'desc',
  };
  return params;
}

export function customersFilters(url: URL): CustomerListParams {
  const sp = url.searchParams;
  const scope = sp.get('scope');
  const params: CustomerListParams = {
    ...(scope === 'requests' || scope === 'delivery' ? { scope } : {}),
    q: sp.get('q') ?? undefined,
    page: sp.get('page') ? Number(sp.get('page')) : 1,
    pageSize: 25,
    sortBy: (sp.get('sortBy') as CustomerListParams['sortBy']) ?? 'createdAt',
    sortDir: sp.get('sortDir') === 'asc' ? 'asc' : 'desc',
  };
  return params;
}
