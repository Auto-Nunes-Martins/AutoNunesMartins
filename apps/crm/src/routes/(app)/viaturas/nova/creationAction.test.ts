import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://backend.test' }));
vi.mock('$lib/server/vehicles', () => ({
  vehiclesApi: { create: vi.fn(), get: vi.fn(), signedPhotos: vi.fn() },
}));
import { vehiclesApi } from '$lib/server/vehicles';
import { actions } from './+page.server';
vi.mock('$lib/server/api', async (original) => ({ ...(await original<typeof import('$lib/server/api')>()), apiJson: vi.fn().mockResolvedValue({ access: { editCatalog: true } }) }));
import { apiJson, ApiError } from '$lib/server/api';

function validEvent() {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    creationRequestKey: '00000000-0000-4000-8000-000000000001',
    brand: 'BMW', model: 'Demo', year: '2022', fuel: 'DIESEL',
    licensePlate: 'AA-12-AA', purchasePrice: '12000', salePrice: '17000',
    acquisitionDate: '2026-01-01', status: 'AVAILABLE',
  })) data.set(key, value);
  return { request: new Request('http://localhost/viaturas/nova?/submit', { method: 'POST', body: data }) } as RequestEvent;
}
describe('new vehicle draft creation', () => {
  beforeEach(() => vi.clearAllMocks());
  it('creates stock directly when the manager can add but cannot edit the catalogue', async () => {
    vi.mocked(apiJson).mockResolvedValueOnce({ access: { editCatalog: false } });
    vi.mocked(vehiclesApi.create).mockResolvedValue({ id: 'created', status: 'AVAILABLE' });
    await expect(actions.submit!(validEvent() as never)).rejects.toMatchObject({ status: 303, location: '/viaturas/created' });
    expect(vehiclesApi.create).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({status:'AVAILABLE'}),expect.any(String));
  });
  it('opens the existing detail when a replayed request now belongs to a sold vehicle', async () => {
    vi.mocked(vehiclesApi.create).mockResolvedValue({ id: 'existing', status: 'SOLD' });
    await expect(actions.submit!(validEvent() as never)).rejects.toMatchObject({ status: 303, location: '/viaturas/existing' });
    expect(vehiclesApi.create).toHaveBeenCalledOnce();
  });
  it.each([
    [new TypeError('fetch failed'), 503, true, undefined],
    [new ApiError(503, { error: 'Indisponível' }), 503, true, undefined],
    [new ApiError(409, { error: 'Matrícula já registada', field: 'licensePlate' }), 409, undefined, 'licensePlate'],
  ])('returns actionable feedback without replaying the create request (%s)', async (failure, status, unknown, field) => {
    vi.mocked(vehiclesApi.create).mockRejectedValue(failure);
    expect(await actions.submit!(validEvent() as never)).toMatchObject({ status, data: { outcomeUnknown: unknown, ...(field ? { field } : {}) } });
    expect(vehiclesApi.create).toHaveBeenCalledOnce();
  });
  it.each([['', null], ['  ', null], ['0', 0]])('creates a draft with mileage %j and retains the intended status', async (mileage, storedMileage) => {
    vi.mocked(vehiclesApi.create).mockResolvedValue({ id: 'clabcdefghijklmnopqrstuvw' });
    const data = new FormData();
    data.set('creationRequestKey', '00000000-0000-4000-8000-000000000001');
    for (const [key, value] of Object.entries({
      brand: 'Dacia',
      model: 'Jogger',
      year: '2023',
      fuel: 'GASOLINE',
      mileage: String(mileage),
      vin: 'VF1AAAAAAAAAAAAAA',
      purchasePrice: '10000',
      salePrice: '15000',
      licensePlate: 'AA-00-AA',
      status: 'RESERVED',
      acquisitionDate: '2026-10-23',
    }))
      data.set(key, value);
    const event = {
      request: new Request('http://localhost/viaturas/nova?/submit', {
        method: 'POST',
        body: data,
      }),
    } as RequestEvent;
    await expect(actions.submit!(event as never)).rejects.toMatchObject({
      status: 303,
      location: expect.stringContaining('estado=RESERVED'),
    });
    expect(vehiclesApi.create).toHaveBeenCalledWith(
      event,
      expect.objectContaining({ status: 'DRAFT', mileage: storedMileage }),
      '00000000-0000-4000-8000-000000000001',
    );
  });
  it('does not create a vehicle when required identification is missing', async () => {
    const event = {
      request: new Request('http://localhost/viaturas/nova?/submit', {
        method: 'POST',
        body: new FormData(),
      }),
    } as RequestEvent;
    expect(await actions.submit!(event as never)).toHaveProperty('status', 400);
    expect(vehiclesApi.create).not.toHaveBeenCalled();
  });
  it('persists first-step characteristics into the draft without publishing it', async () => {
    vi.mocked(vehiclesApi.create).mockResolvedValue({ id: 'clabcdefghijklmnopqrstuvw' });
    const data = new FormData();
    data.set('creationRequestKey', '00000000-0000-4000-8000-000000000001');
    for (const [key, value] of Object.entries({
      brand: 'Dacia',
      model: 'Jogger',
      year: '2023',
      fuel: 'GASOLINE',
      mileage: '10000',
      purchasePrice: '10000',
      salePrice: '15000',
      licensePlate: 'AA-00-AA',
      acquisitionDate: '2026-10-23',
      specificationsPresent: 'true',
      publicTransmission: 'MANUAL',
      version: '1.0 TCe',
      powerHp: '110',
      engineCc: '999',
      doors: '5',
      seats: '7',
      category: 'Familiar',
      color: 'Azul',
      equipment: 'Ar condicionado\n Sensores de estacionamento\n',
    }))
      data.set(key, value);
    const event = {
      request: new Request('http://localhost/viaturas/nova?/submit', {
        method: 'POST',
        body: data,
      }),
    } as RequestEvent;
    await expect(actions.submit!(event as never)).rejects.toMatchObject({ status: 303 });
    expect(vehiclesApi.create).toHaveBeenCalledWith(
      event,
      expect.objectContaining({
        status: 'DRAFT',
        publicTransmission: 'MANUAL',
        publicSpecifications: {
          version: '1.0 TCe',
          powerHp: 110,
          engineCc: 999,
          doors: 5,
          seats: 7,
          category: 'Familiar',
          color: 'Azul',
          equipment: ['Ar condicionado', 'Sensores de estacionamento'],
        },
      }),
      '00000000-0000-4000-8000-000000000001',
    );
    expect(vi.mocked(vehiclesApi.create).mock.calls[0]![1]).not.toHaveProperty('webPublished');
    data.set('powerHp', '99999');
    vi.mocked(vehiclesApi.create).mockClear();
    const invalid = {
      request: new Request('http://localhost/viaturas/nova?/submit', {
        method: 'POST',
        body: data,
      }),
    } as RequestEvent;
    expect(await actions.submit!(invalid as never)).toHaveProperty('status', 400);
    expect(vehiclesApi.create).not.toHaveBeenCalled();
  });
});
