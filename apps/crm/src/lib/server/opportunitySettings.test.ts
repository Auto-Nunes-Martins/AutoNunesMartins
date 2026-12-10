import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ settings: vi.fn(), options: vi.fn(), save: vi.fn() }));
vi.mock('$lib/server/opportunities', () => ({
  opportunitiesApi: { settings: mocks.settings, options: mocks.options },
}));
vi.mock('$lib/server/api', async () => {
  const { error } = await import('@sveltejs/kit');
  class ApiError extends Error {
    constructor(
      public status: number,
      public body: unknown,
    ) {
      super('Fixture API failure');
    }
  }
  return {
    ApiError,
    apiJson: mocks.save,
    rethrowAuthError: (err: unknown) => {
      if (err instanceof ApiError && [401, 403].includes(err.status))
        error(err.status, 'Acesso indisponível.');
    },
  };
});
vi.mock('$lib/paths', () => ({ crmPath: (path: string) => '/crm' + path }));

import { ApiError } from '$lib/server/api';
import { actions, load } from '../../routes/(app)/definicoes/oportunidades/+page.server';
import { load as legacy } from '../../routes/(app)/oportunidades/definicoes/+page.server';

const formEvent = () => {
  const form = new FormData();
  for (const [key, value] of [
    ['revision', '3'],
    ['mode', 'rotation'],
    ['stageId', 'contacto'],
    ['stageName', 'Em contacto'],
    ['stageId', ''],
    ['stageName', 'Visita marcada'],
    ['sellerOrder', 'bruno'],
    ['sellerOrder', 'alice'],
    ['sellers', 'alice'],
    ['sellers', 'bruno'],
    ['paused', 'bruno'],
  ])
    form.append(key!, value!);
  return { request: { formData: async () => form } } as never;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.mockResolvedValue({ revision: 3, stages: [] });
  mocks.options.mockResolvedValue({ email: { outgoing: false } });
  mocks.save.mockResolvedValue({ ok: true });
});

it('loads the commercial settings through the same authenticated API', async () => {
  await expect(load({} as never)).resolves.toEqual({
    settings: { revision: 3, stages: [] },
    email: { outgoing: false },
  });
  mocks.settings.mockRejectedValue(new ApiError(403, null));
  await expect(load({} as never)).rejects.toMatchObject({ status: 403 });
});

it('keeps the previous deep link and submits ordered stages and sellers from Definições', async () => {
  expect(legacy).toThrow(
    expect.objectContaining({ status: 308, location: '/crm/definicoes/oportunidades' }),
  );
  expect(await actions.default!(formEvent())).toEqual({ saved: true });
  const [, endpoint, init] = mocks.save.mock.calls[0]!;
  expect(endpoint).toBe('/api/opportunities/settings');
  expect(init.method).toBe('PUT');
  expect(JSON.parse(init.body)).toEqual({
    revision: 3,
    mode: 'rotation',
    sellers: ['bruno', 'alice'],
    paused: ['bruno'],
    stages: [{ id: 'contacto', name: 'Em contacto' }, { name: 'Visita marcada' }],
  });
  mocks.save.mockRejectedValue(new ApiError(409, { error: 'As definições mudaram entretanto.' }));
  expect(await actions.default!(formEvent())).toMatchObject({
    status: 409,
    data: { error: 'As definições mudaram entretanto.' },
  });
});
