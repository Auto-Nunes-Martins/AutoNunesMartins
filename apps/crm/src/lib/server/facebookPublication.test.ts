import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('$lib/server/api', () => ({ apiJson: vi.fn(), ApiError: class extends Error {} }));
vi.mock('$lib/server/vehicles', () => ({ vehiclesApi: {} }));
import { apiJson } from '$lib/server/api';
import { POST } from '../../routes/(app)/viaturas/[id]/editar/save/+server';
const edit = { expectedUpdatedAt: 'fixture', publication: { published: true } };
const selection = {
  requestId: 'f677a7a7-3a2a-43ef-be52-f615f4c49d82',
  pageId: '123',
  arrival: null,
  gallery: null,
};
const call = (value: object) =>
  POST({
    params: { id: 'vehicle' },
    request: new Request('http://localhost/save', {
      method: 'POST',
      body: JSON.stringify(value),
    }),
  } as Parameters<typeof POST>[0]);
beforeEach(() => {
  vi.resetAllMocks();
});
it.each([edit, { publication: { published: false } }, { data: { status: 'DRAFT' } }])(
  'preserves Website-only, CRM and draft saves',
  async (body) => {
    vi.mocked(apiJson).mockResolvedValueOnce({ ok: true });
    expect(await (await call(body)).json()).toEqual({ ok: true });
    expect(apiJson).toHaveBeenCalledTimes(1);
  },
);
it.each([true, false])('only enqueues after the vehicle save with Website selected: %s', async (published) => {
  const vehicleEdit = { ...edit, publication: { published } };
  let resolve!: (value: unknown) => void;
  vi.mocked(apiJson)
    .mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    )
    .mockResolvedValueOnce({});
  const response = call({ ...vehicleEdit, facebook: selection });
  await vi.waitFor(() => expect(apiJson).toHaveBeenCalledTimes(1));
  expect(JSON.parse(vi.mocked(apiJson).mock.calls[0]![2]!.body as string)).toEqual(vehicleEdit);
  resolve({ ok: true });
  expect(await (await response).json()).toMatchObject({
    ok: true,
    facebookNotice: expect.stringMatching(/registado/),
    facebookOutcome: 'accepted',
  });
  expect(apiJson).toHaveBeenLastCalledWith(expect.anything(), '/api/vehicles/vehicle/facebook', {
    method: 'POST',
    body: JSON.stringify({ action: 'enqueue', selection }),
  });
});
it('does not submit Facebook when the Website fails', async () => {
  vi.mocked(apiJson).mockRejectedValueOnce(Error());
  expect((await call({ ...edit, facebook: selection })).status).toBe(503);
  expect(apiJson).toHaveBeenCalledTimes(1);
});
it('returns the successful Website result when the Facebook outcome is unknown', async () => {
  vi.mocked(apiJson).mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(Error());
  const response = await call({ ...edit, facebook: selection });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    facebookNotice: expect.stringContaining('por confirmar'),
    facebookOutcome: 'unknown',
  });
});
