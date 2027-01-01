import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'https://api.example.test' }));
const mocks = vi.hoisted(() => ({
  vehicles: vi.fn(),
  signedPhotos: vi.fn(),
  users: vi.fn(),
  activity: vi.fn(),
  dashboard: vi.fn(),
  highlights: vi.fn(),
  expenses: vi.fn(),
  sale: vi.fn(),
  resolutionContext: vi.fn(),
}));
vi.mock('$lib/server/vehicles', () => ({
  vehiclesApi: { list: mocks.vehicles, signedPhotos: mocks.signedPhotos },
}));
vi.mock('$lib/server/tasks', () => ({ usersApi: { list: mocks.users } }));
vi.mock('$lib/server/activity', () => ({ activityApi: { list: mocks.activity } }));
vi.mock('$lib/server/operationalExpenses', () => ({ opExpensesApi: { list: mocks.expenses } }));
vi.mock('$lib/server/sales', () => ({
  salesApi: { get: mocks.sale, resolutionContext: mocks.resolutionContext },
}));
vi.mock('$lib/server/dashboard', () => ({
  dashboardApi: {
    get: mocks.dashboard,
    highlights: mocks.highlights,
    workday: async () => ({ requests: [], open: 0 }),
  },
}));
import { ApiError } from './api';
import { load as vehiclesLoad } from './listPages/vehicles';
import { load as activityLoad } from '../../routes/(app)/atividade/+page.server';
import { load as dashboardLoad } from '../../routes/(app)/dashboard/+page.server';
import { load as expensesLoad } from '../../routes/(app)/financeiro/+page.server';
import { load as saleLoad } from '../../routes/(app)/vendas/[id]/+page.server';
// Route identity is deliberately absent in this fixture shared by several loaders.
type EventFixture = Omit<Parameters<typeof dashboardLoad>[0], 'route'> & { route: never };
const event = {
  parent: async () => ({ access: { dashboard: 'full' } }),
  url: new URL('https://crm.example.test/crm/viaturas?status=ALL'),
} as unknown as EventFixture;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.users.mockResolvedValue({ items: [] });
  mocks.dashboard.mockResolvedValue({});
  mocks.highlights.mockResolvedValue({ items: [] });
});

describe('pagination for expenses and the sale timeline', () => {
  it('passes the requested expense page with the active filters and sort', async () => {
    const input = {
      ...event,
      url: new URL('https://crm.example.test/crm/financeiro?category=RENT&sortBy=amount&page=2'),
    };
    const expenses = {
      items: [],
      total: 60,
      page: 2,
      pageSize: 50,
      totalPages: 2,
      totalSum: '100',
    };
    mocks.expenses.mockResolvedValue(expenses);

    expect(await expensesLoad(input)).toMatchObject({ expenses });
    expect(mocks.expenses).toHaveBeenCalledWith(
      input,
      expect.objectContaining({ page: 2, category: 'RENT', sortBy: 'amount' }),
    );
  });

  it('returns to the last available expense page when a page disappears', async () => {
    const input = {
      ...event,
      url: new URL('https://crm.example.test/crm/financeiro?category=RENT&page=2'),
    };
    mocks.expenses.mockResolvedValue({
      items: [],
      total: 50,
      page: 2,
      pageSize: 50,
      totalPages: 1,
    });

    await expect(expensesLoad(input)).rejects.toMatchObject({
      status: 307,
      location: '/crm/financeiro?category=RENT#despesas',
    });
  });

  it('matches the signed cover to this sale and tolerates missing or unavailable photos', async () => {
    const input = { ...event, params: { id: 'sale-1' } };
    const sale = { id: 'sale-1', vehicle: { id: 'vehicle-1', photos: ['front', 'rear'] } };
    const cover = { path: 'front', url: '/test/cover' };
    const other = { path: 'rear', url: '/test/other' };
    mocks.sale.mockResolvedValue(sale);
    mocks.activity.mockResolvedValue({ items: [], total: 0, page: 1, pageCount: 1 });
    mocks.signedPhotos
      .mockResolvedValueOnce({ photos: [other, cover] })
      .mockResolvedValueOnce({ photos: [other] })
      .mockRejectedValueOnce(new Error('Unavailable'));

    for (const expected of [cover, null, null]) {
      const result = await saleLoad(input);
      if (!result) throw new Error('Expected the sale record');
      expect(await result.coverPhoto).toEqual(expected);
      expect(result.sale).toBe(sale);
      expect(mocks.signedPhotos).toHaveBeenLastCalledWith(input, 'vehicle-1');
    }
  });

  it('keeps the sale and vehicle scope while recovering an out-of-range history page', async () => {
    const input = {
      ...event,
      params: { id: 'sale-1' },
      url: new URL('https://crm.example.test/crm/vendas/sale-1?activityPage=4'),
    };
    const scope = [
      { type: 'sale', id: 'sale-1' },
      { type: 'vehicle', id: 'vehicle-1' },
    ];
    const last = { items: [{ id: 'event-1' }], total: 101, page: 2, pageSize: 100, pageCount: 2 };
    mocks.sale.mockResolvedValue({ id: 'sale-1', vehicle: { id: 'vehicle-1' } });
    mocks.resolutionContext.mockResolvedValue({});
    mocks.activity
      .mockResolvedValueOnce({ ...last, items: [], page: 4 })
      .mockResolvedValueOnce(last);

    const result = await saleLoad(input);
    if (!result) throw new Error('Expected the sale load to return a timeline');
    expect(result.coverPhoto).toBeNull();
    expect(mocks.signedPhotos).not.toHaveBeenCalled();
    expect(await result.timeline).toEqual(last);
    expect(mocks.activity).toHaveBeenNthCalledWith(1, input, { scope, page: 4, pageSize: 100 });
    expect(mocks.activity).toHaveBeenNthCalledWith(2, input, { scope, page: 2, pageSize: 100 });
  });
});
describe('authenticated load failures remain distinct from empty business data', () => {
  it.each([
    ['', 'AVAILABLE'],
    ['?status=RESERVED&brand=BMW', 'RESERVED'],
    ['?agedStock=true&q=demo', 'AVAILABLE'],
    ['?status=ALL&page=2', undefined],
  ])('loads drafts independently from the inventory filters (%s)', async (query, status) => {
    mocks.vehicles.mockImplementation(async (_event, params) => ({
      items: [{ id: params.status === 'DRAFT' ? 'draft' : 'stock' }],
      total: 1,
    }));
    const input = { ...event, url: new URL('https://crm.example.test/crm/viaturas' + query) };
    const result = vehiclesLoad(input);
    expect(result.filters.status).toBe(status);
    expect(await result.list).toMatchObject({ items: [{ id: 'stock' }] });
    expect(await result.drafts).toMatchObject({ items: [{ id: 'draft' }] });
    expect(mocks.vehicles).toHaveBeenCalledTimes(2);
    expect(mocks.vehicles).toHaveBeenLastCalledWith(input, {
      status: 'DRAFT',
      page: 1,
      pageSize: 100,
      sortBy: 'createdAt',
      sortDir: 'desc',
    });
  });
  it('uses the paginated inventory table for the explicit draft filter', async () => {
    mocks.vehicles.mockResolvedValue({ items: [{ id: 'draft' }], total: 1 });
    const input = {
      ...event,
      url: new URL('https://crm.example.test/crm/viaturas?status=DRAFT&page=2'),
    };
    const result = vehiclesLoad(input);
    expect(await result.list).toMatchObject({ items: [{ id: 'draft' }] });
    expect(await result.drafts).toMatchObject({ items: [] });
    expect(mocks.vehicles).toHaveBeenCalledTimes(1);
    expect(mocks.vehicles).toHaveBeenCalledWith(
      input,
      expect.objectContaining({ status: 'DRAFT', page: 2 }),
    );
  });
  it.each([401, 403, 503])(
    'marks inventory and draft failures with status%s and a safe message',
    async (status) => {
      mocks.vehicles.mockRejectedValue(new ApiError(status, null, 'PRIVATE upstream message'));
      const result = vehiclesLoad(event);
      for (const pending of [result.list, result.drafts]) {
        const list = await pending;
        expect(list._status).toBe(status);
        expect(list._error).toBeTruthy();
        expect(list._error).not.toContain('PRIVATE');
      }
    },
  );
  it('retains successful inventory when only the draft request fails', async () => {
    mocks.vehicles.mockImplementation(async (_event: unknown, params: { status?: string }) => {
      if (params.status === 'DRAFT') throw new ApiError(503, null);
      return { items: [{ id: 'car-1' }], total: 1, page: 1, pageSize: 25, totalPages: 1 };
    });
    const result = vehiclesLoad(event);
    expect(await result.list).toMatchObject({ total: 1, items: [{ id: 'car-1' }] });
    expect(await result.drafts).toMatchObject({ _status: 503 });
  });
  it.each([401, 403, 503])(
    'does not return an empty activity feed for status%s',
    async (status) => {
      mocks.activity.mockRejectedValue(new ApiError(status, null));
      await expect(activityLoad(event)).rejects.toMatchObject({ status });
    },
  );
  it.each([401, 403])(
    'does not hide access failure in optional dashboard data (%s)',
    async (status) => {
      mocks.highlights.mockRejectedValue(new ApiError(status, null));
      await expect(dashboardLoad(event)).rejects.toMatchObject({ status });
    },
  );
});
