import { afterEach, describe, expect, it, vi } from 'vitest';
import { load as layout } from '../../routes/(app)/+layout.server';
import { load as dashboard } from '../../routes/(app)/dashboard/+page.server';

const env = vi.hoisted(() => ({ VERCEL: '1', INTERNAL_BACKEND_URL: 'https://service.test/' }));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: '' }));

function fixture() {
  const getToken = vi.fn(async () => 'fixture');
  const fetch = vi.fn(async (url: string) => {
    const path = new URL(url).pathname;
    if (path === '/api/me')
      return Response.json({
        user: { id: 'local', clerkId: 'fixture', role: 'ADMIN' },
        access: {
          createVehicle: true,
          editCatalog: false,
          socialPublishing: false,
          dashboard: 'full',
        },
      });
    return Response.json({ items: [] });
  });
  const event = { locals: { auth: () => ({ userId: 'fixture', getToken }) }, fetch };
  const load = () => layout(event as unknown as Parameters<typeof layout>[0]);
  return { fetch, getToken, event, load };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Vercel CRM entry', () => {
  it('lets the profile recover before loading badges and dashboard data', async () => {
    vi.useFakeTimers();
    const { fetch, load, event } = fixture();
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const parent = load();
    const page = dashboard({ ...event, parent: () => parent } as unknown as Parameters<
      typeof dashboard
    >[0]);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://service.test/api/me']);
    await vi.runAllTimersAsync();
    await expect(parent).resolves.toMatchObject({ currentUser: { id: 'local' } });
    await expect(page).resolves.toMatchObject({ dashboard: { kind: 'ok' } });
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      '/api/me',
      '/api/me',
      '/api/vehicles/stats',
      '/api/tasks/stats',
      '/api/dashboard',
      '/api/homepage-highlights/showcase',
      '/api/dashboard/workday',
    ]);
  });

  it.each([
    [{ mineActive: 8, showScheduled: false }, '/tarefas'],
    [{ mineActive: 9 }, '/tarefas?showScheduled=true'],
    [{ mineActive: 0 }, '/tarefas'],
  ])(
    'links each count to its matching agenda, including earlier services (%o)',
    async (stats, path) => {
      const { fetch, load } = fixture();
      const original = fetch.getMockImplementation()!;
      fetch.mockImplementation(async (url: string) => {
        if (new URL(url).pathname !== '/api/tasks/stats') return original(url);
        expect(new URL(url).searchParams.get('showScheduled')).toBe('false');
        return Response.json(stats);
      });
      await expect(load()).resolves.toMatchObject({ taskStats: { ...stats, path } });
    },
  );
  it('respects personal dashboards, including the account permissions after recovery', async () => {
    const { fetch, load, event } = fixture();
    const access = {
      createVehicle: false,
      editCatalog: false,
      socialPublishing: false,
      dashboard: 'personal',
    };
    fetch.mockResolvedValueOnce(
      Response.json({ user: { id: 'local', clerkId: 'fixture', role: 'MANAGER' }, access }),
    );
    const parent = load();
    const page = await dashboard({ ...event, parent: () => parent } as unknown as Parameters<
      typeof dashboard
    >[0]);
    expect(await parent).toMatchObject({ access });
    expect(page).toMatchObject({ dashboard: { kind: 'personal' } });
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).not.toContain('/api/dashboard');
  });

  it.each([401, 403])('preserves %s without starting any optional reads', async (status) => {
    const { fetch, load } = fixture();
    fetch.mockResolvedValue(new Response(null, { status }));
    await expect(load()).rejects.toMatchObject({ status });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['API-503', () => new Response('private', { status: 503 }), 2],
    ['API-500', () => new Response('private', { status: 500 }), 1],
    [
      'DATABASE',
      () =>
        new Response('private', { status: 500, headers: { 'x-crm-profile-source': 'database' } }),
      1,
    ],
    [
      'API-500',
      () =>
        new Response('private', { status: 500, headers: { 'x-crm-profile-source': 'untrusted' } }),
      1,
    ],
    ['REDIRECT', () => new Response(null, { status: 308 }), 1],
    ['RESPONSE', () => new Response('<html>private</html>'), 1],
    [
      'RESPONSE',
      () => Response.json({ user: { id: 'local', clerkId: 'fixture', role: 'MANAGER' } }),
      1,
    ],
    [
      'RESPONSE',
      () =>
        Response.json({
          user: { id: 'other', clerkId: 'wrong', role: 'ADMIN' },
          access: {
            createVehicle: true,
            editCatalog: false,
            socialPublishing: false,
            dashboard: 'full',
          },
        }),
      1,
    ],
    ['RESPONSE', () => Response.json({ message: 'private' }), 1],
    [
      'CONNECTION',
      () => {
        throw new TypeError('private');
      },
      2,
    ],
  ] as const)('reports only a safe code for %s', async (reason, reply, calls) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fetch, load } = fixture();
    fetch.mockImplementation(async () => reply());
    await expect(load()).rejects.toMatchObject({
      status: 503,
      body: { message: expect.stringContaining('CRM-' + reason) },
    });
    expect(fetch).toHaveBeenCalledTimes(calls);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('[crm/profile]', reason.toLowerCase());
  });

  it('fails closed without sending a token if the internal service is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fetch, load } = fixture();
    const previous = env.INTERNAL_BACKEND_URL;
    try {
      env.INTERNAL_BACKEND_URL = '';
      await expect(load()).rejects.toMatchObject({
        status: 503,
        body: { message: expect.stringContaining('CRM-BINDING') },
      });
      expect(fetch).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith('[crm/profile]', 'binding');
    } finally {
      env.INTERNAL_BACKEND_URL = previous;
    }
  });

  it('distinguishes a Clerk token failure from an API outage without leaking the exception', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fetch, load, getToken } = fixture();
    getToken.mockRejectedValue(new Error('private'));
    await expect(load()).rejects.toMatchObject({
      status: 503,
      body: { message: expect.stringContaining('CRM-SESSION') },
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('[crm/profile]', 'session');
  });
});
