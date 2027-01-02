import express from 'express';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';
import activity from './activity.js';

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), scope: vi.fn() }));
vi.mock('../db.js', () => ({
  prisma: { activityLog: { findMany: mocks.findMany, count: async () => 4 } },
}));
vi.mock('../middleware/clerk.js', () => ({
  requireUser: (
    req: express.Request & { user?: unknown },
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (!req.get('x-demo')) return res.sendStatus(401);
    req.user = { id: 'manager', role: 'MANAGER' };
    next();
  },
}));
vi.mock('../lib/server/dashboardService.js', () => ({ managerActivityScope: mocks.scope }));
vi.mock('../lib/server/userLifecycleSchema.js', () => ({
  userLifecycleAvailable: async () => true,
}));

it('selects only the visible authors for a manager and preserves their identities', async () => {
  const scope = { entityId: { in: ['task'] } };
  mocks.scope.mockResolvedValue(scope);
  const first = { id: 'one', name: 'Ana', imageUrl: '/one.jpg' };
  const second = { id: 'two', name: 'Ana', imageUrl: null };
  mocks.findMany.mockResolvedValue(
    [first, second, { ...first, id: 'inactive', deactivatedAt: new Date() }, null].map(
      (actor, i) => ({
        id: String(i),
        type: 'TASK_CREATED',
        createdAt: new Date(),
        entityId: 'task',
        entityType: 'task',
        message: 'Tarefa criada',
        actor: actor && { ...actor, email: 'hidden@example.test', clerkId: 'private' },
      }),
    ),
  );
  const app = express();
  app.use('/activity', activity);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((ok) => server.once('listening', ok));
  try {
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/activity';
    expect((await fetch(url)).status).toBe(401);
    const response = await fetch(url, { headers: { 'x-demo': '1' } });
    expect(response.status).toBe(200);
    expect(mocks.scope).toHaveBeenCalledWith('manager');
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
    expect(mocks.findMany.mock.calls[0]![0].where.AND).toEqual([scope]);
    expect(mocks.findMany.mock.calls[0]![0].include.actor.select).toEqual({
      id: true,
      name: true,
      imageUrl: true,
      deactivatedAt: true,
    });
    const data = await response.json();
    expect(data.items.map((row: { actor: unknown }) => row.actor)).toEqual([
      first,
      second,
      { ...first, id: 'inactive', imageUrl: null },
      null,
    ]);
    for (const [day, start, end] of [
      ['2026-03-29', '2026-03-29T00:00:00.000Z', '2026-03-29T22:59:59.999Z'],
      ['2026-06-30', '2026-06-29T23:00:00.000Z', '2026-06-30T22:59:59.999Z'],
      ['2026-10-25', '2026-10-24T23:00:00.000Z', '2026-10-25T23:59:59.999Z'],
    ] as const) {
      const response = await fetch(url + '?from=' + day + '&to=' + day, {
        headers: { 'x-demo': '1' },
      });
      expect(response.status).toBe(200);
      const where = mocks.findMany.mock.calls.at(-1)![0].where;
      expect(where.createdAt).toEqual({ gte: new Date(start), lte: new Date(end) });
      expect(where.AND).toEqual([scope]);
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((ok) => server.close(() => ok()));
  }
});
