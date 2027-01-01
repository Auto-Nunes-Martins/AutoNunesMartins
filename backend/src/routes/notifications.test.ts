import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { beforeAll, afterAll, expect, it, vi } from 'vitest';
const fixtures = vi.hoisted(() => ({
  drafts: ['c' + 'a'.repeat(24), 'c' + 'b'.repeat(24)],
  contacts: 1,
  activity: vi.fn(),
  scope: vi.fn(async (_id: string) => ({
    OR: [{ entityType: 'task', entityId: { in: ['due'] } }],
  })),
}));
vi.mock('../lib/server/dashboardService.js', () => ({ managerActivityScope: fixtures.scope }));
vi.mock('../db.js', () => ({
  prisma: {
    $queryRaw: vi.fn(async () => [{ installed: false }]),
    vehicle: {
      findMany: async ({ where }: any) => {
        const ids =
          where.status === 'DRAFT'
            ? fixtures.drafts.filter((id) => id !== where.id?.not)
            : ['one', 'two'];
        return ids.map((id) => ({
          id,
          brand: 'BMW',
          model: '320d',
          licensePlate: null,
          updatedAt: new Date('2026-11-12'),
          acquisitionDate: new Date('2026-09-01'),
        }));
      },
    },
    task: {
      findMany: async ({ where }: any) => [
        {
          id: where.reminderDate ? 'reminder' : 'due',
          title: 'Recolher declaração',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          dueDate: new Date('2000-01-01'),
          reminderDate: where.reminderDate ? new Date() : null,
          opportunity: where.reminderDate ? null : { id: 'request-1' },
          documentSale: where.reminderDate ? { id: 'sale-2', cancelledAt: null } : null,
          assignee: { name: 'Ana' },
          vehicle: { brand: 'BMW', model: '320d', licensePlate: null },
        },
      ],
    },
    activityLog: {
      findMany: async (args: unknown) => {
        fixtures.activity(args);
        return [
          {
            id: 'expense-event',
            type: 'EXPENSE_ADDED',
            entityType: 'expense',
            entityId: 'expense',
            message: 'Despesa adicionada',
            metadata: { vehicleId: 'one' },
            createdAt: new Date('2026-11-12'),
            actor: null,
          },
        ];
      },
    },
  },
}));
vi.mock('../lib/data/appSettings.js', () => ({ appSettings: { stockAgingDays: async () => 60 } }));
vi.mock('../lib/server/contactNotifications.js', () => ({
  readContactNotifications: async () => ({ unread: fixtures.contacts, items: [] }),
  deleteContactNotification: vi.fn(async () => true),
}));
vi.mock('../middleware/clerk.js', () => ({
  requireUser: (req: any, res: any, next: () => void) => {
    if (req.get('x-denied')) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    req.user = { id: 'fixture', role: req.get('x-commercial') ? 'MANAGER' : 'ADMIN' };
    next();
  },
}));
import router from './notifications.js';
import { deleteContactNotification } from '../lib/server/contactNotifications.js';
let server: Server, base: string;
beforeAll(async () => {
  const app = express();
  app.use('/notifications', router);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/notifications`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
it('scopes draft exclusion to each fresh request while retaining contacts and other drafts across cached overview data', async () => {
  const id = fixtures.drafts[0];
  const active = await fetch(base + '?activeCreationDraftId=' + id).then((r) => r.json());
  expect(active.alerts.draftVehicles).toBe(1);
  expect(active.alerts.draftItems).toEqual([
    {
      id: fixtures.drafts[1],
      label: 'BMW 320d',
      plate: null,
      updatedAt: '2026-11-12T00:00:00.000Z',
    },
  ]);
  expect(active.alerts.singleDraftId).toBe(fixtures.drafts[1]);
  expect(active.alerts.singleStockId).toBeNull();
  expect(active.contacts.unread).toBe(1);
  expect(active.recent[0]).toMatchObject({ relatedVehicleId: 'one', entityAvailable: true });
  expect(active.total).toBe(6);
  expect(active.alerts.dueItems[0]).toMatchObject({
    id: 'due',
    label: 'Recolher declaração',
    overdue: true,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    vehicle: 'BMW 320d',
    assignee: 'Ana',
    dueDate: '2000-01-01T00:00:00.000Z',
  });
  expect(active.alerts.reminderItems[0]).toMatchObject({
    id: 'reminder',
    reminderDate: expect.any(String),
  });
  expect(active.alerts.stockItems[0].daysInStock).toEqual(expect.any(Number));
  const outside = await fetch(base).then((r) => r.json());
  expect(outside.alerts.draftVehicles).toBe(2);
  expect(outside.total).toBe(7);
  fixtures.drafts = [fixtures.drafts[1]];
  const deleted = await fetch(base).then((r) => r.json());
  expect(deleted.alerts.draftVehicles).toBe(1);
  expect(deleted.total).toBe(6);
});
it('scopes the journal before taking three rows even after an admin view, with exact task links', async () => {
  const personal = await fetch(base, { headers: { 'x-commercial': 'yes' } }).then((r) => r.json());
  expect(fixtures.scope).toHaveBeenCalledWith('fixture');
  expect(fixtures.activity).toHaveBeenLastCalledWith(
    expect.objectContaining({
      take: 3,
      where: {
        type: { not: 'CONTACT_REQUEST_RECEIVED' },
        AND: [{ OR: [{ entityType: 'task', entityId: { in: ['due'] } }] }],
      },
    }),
  );
  expect(personal.alerts.dueItems[0].opportunityId).toBe('request-1');
  expect(personal.alerts.reminderItems[0].saleId).toBe('sale-2');
});
it('does not keep a cached deadline set across midnight in Lisbon', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2027-07-14T22:59:50Z'));
    const calls = fixtures.activity.mock.calls.length;
    expect((await fetch(base)).status).toBe(200);
    expect((await fetch(base)).status).toBe(200);
    expect(fixtures.activity).toHaveBeenCalledTimes(calls + 1);
    vi.setSystemTime(new Date('2027-07-14T23:00:02Z'));
    expect((await fetch(base)).status).toBe(200);
    expect(fixtures.activity).toHaveBeenCalledTimes(calls + 2);
  } finally {
    vi.useRealTimers();
  }
});
it('rejects malformed contexts and unauthorized requests', async () => {
  expect((await fetch(base + '?activeCreationDraftId=bad')).status).toBe(400);
  expect((await fetch(base, { headers: { 'x-denied': 'true' } })).status).toBe(403);
});
it('only deletes a valid contact through the explicit authenticated DELETE action', async () => {
  const id = 'contact:' + 'a'.repeat(64);
  expect((await fetch(base + '/contacts/' + id, { method: 'DELETE' })).status).toBe(200);
  expect(deleteContactNotification).toHaveBeenCalledWith(expect.anything(), 'fixture', id);
  expect((await fetch(base + '/contacts/bad', { method: 'DELETE' })).status).toBe(400);
  expect(
    (await fetch(base + '/contacts/' + id, { method: 'DELETE', headers: { 'x-denied': 'true' } }))
      .status,
  ).toBe(403);
  expect((await fetch(base + '/contacts/' + id + '/read', { method: 'POST' })).status).toBe(404);
});

it('returns a distinct missing-notice response so another colleague can safely refresh', async () => {
  vi.mocked(deleteContactNotification).mockResolvedValueOnce(false);
  const response = await fetch(base + '/contacts/contact:' + 'b'.repeat(64), { method: 'DELETE' });
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: 'Notification not found' });
});
