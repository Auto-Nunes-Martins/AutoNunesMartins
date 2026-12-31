import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  vehicle: vi.fn(),
  opportunity: vi.fn(),
  customers: vi.fn(),
  customer: vi.fn(),
  sale: vi.fn(),
}));
vi.mock('$lib/paths', () => ({ crmPath: (path: string) => '/crm' + path }));
vi.mock('$lib/server/vehicles', () => ({ vehiclesApi: { get: mocks.vehicle } }));
vi.mock('$lib/server/opportunities', () => ({ opportunitiesApi: { get: mocks.opportunity } }));
vi.mock('$lib/server/customers', () => ({
  customersApi: { list: mocks.customers, get: mocks.customer },
}));
vi.mock('$lib/server/sales', () => ({ salesApi: { create: mocks.sale } }));
vi.mock('$lib/server/api', () => ({
  ApiError: class extends Error {},
  rethrowAuthError: () => {},
}));

import { actions, load } from '../../routes/(app)/viaturas/[id]/vender/+page.server.js';

const id = '7a42a041-7208-41ef-8102-61e78c6d1bc5';
const salePath = 'https://crm.example.test/crm/viaturas/car/vender';
const event = (url: string, fields: Record<string, string> = {}) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return {
    params: { id: 'car' },
    url: new URL(url),
    request: { formData: async () => fd },
  } as never;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.vehicle.mockResolvedValue({ id: 'car', status: 'AVAILABLE', photos: [] });
  mocks.opportunity.mockResolvedValue({
    id,
    state: 'OPEN',
    vehicle: { id: 'car' },
    suggestedCustomerId: 'client',
  });
  mocks.customers.mockImplementation(async () => ({ items: [] }));
  mocks.customer.mockResolvedValue({ id: 'client', name: 'Cliente fictício', sales: [] });
  mocks.sale.mockResolvedValue({ id: 'sale-one' });
});

it('preselects the matching customer even when outside the initial customer page', async () => {
  expect(await load(event(salePath + '?oportunidade=' + id))).toMatchObject({
    vehicle: { id: 'car' },
    opportunityContext: { id },
    suggestedCustomerId: 'client',
    customers: [{ id: 'client', name: 'Cliente fictício' }],
  });
  expect(mocks.customer).toHaveBeenCalledWith(expect.anything(), 'client');
  expect(mocks.opportunity).toHaveBeenCalledWith(expect.anything(), id, { vista: 'atividade' });
});

it('uses the ordinary sale flow with no linked opportunity when opened from inventory', async () => {
  expect(await load(event(salePath))).toMatchObject({
    opportunityContext: null,
    suggestedCustomerId: '',
    customers: [],
  });
  expect(mocks.opportunity).not.toHaveBeenCalled();
});

it('submits the opportunity with the real sale form fields', async () => {
  expect(
    await actions.submit!(
      event(salePath, {
        vehicleId: 'car',
        customerId: 'client',
        saleDate: '2026-12-10',
        salePrice: '15000',
        opportunityId: id,
        origin: 'STANDVIRTUAL',
      }),
    ),
  ).toEqual({ id: 'sale-one', opportunityId: id });
  expect(mocks.sale).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      opportunityId: id,
      origin: 'STANDVIRTUAL',
      vehicleId: 'car',
      customerId: 'client',
    }),
  );
});
