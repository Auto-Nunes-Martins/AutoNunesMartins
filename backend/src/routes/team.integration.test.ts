import express from 'express';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';

const url = process.env.ANM_TEAM_TEST_DATABASE_URL;
vi.mock('../middleware/clerk.js', () => ({
  requireUser: async (
    req: express.Request & { user?: unknown },
    res: express.Response,
    next: express.NextFunction,
  ) => {
    const { prisma } = await import('../db.js');
    const id = req.get('x-fixture-user');
    if (!id) return res.sendStatus(401);
    const user = await prisma.user.findFirst({ where: { id, deactivatedAt: null } });
    if (!user) return res.sendStatus(403);
    req.user = user;
    next();
  },
}));

describe.skipIf(!url)('team permissions on isolated PostgreSQL', () => {
  let db: PrismaClient, server: Server, origin: string;
  let admin: string, manager: string, peer: string;
  const profile = { email: 'member@example.test', name: 'Pessoa de teste', imageUrl: null };
  beforeAll(async () => {
    const parsed = new URL(url!);
    if (parsed.hostname !== '127.0.0.1' || parsed.username !== 'roles_test')
      throw Error('A dedicated local test database is required');
    vi.stubEnv('DATABASE_URL', url!);
    vi.stubEnv('SUPABASE_URL', 'https://fixture.example.test');
    vi.stubEnv('SUPABASE_SECRET_KEY', 'fixture');
    vi.stubEnv('CLERK_SECRET_KEY', 'fixture');
    vi.stubEnv('CLERK_PUBLISHABLE_KEY', 'fixture');
    db = (await import('../db.js')).prisma;
    const { syncLocalUser } = await import('../lib/server/userLifecycle.js');
    const bootstrap = randomUUID();
    vi.stubEnv('CRM_BOOTSTRAP_ADMIN_CLERK_ID', bootstrap);
    const owner = await syncLocalUser(bootstrap, profile);
    const staffId = randomUUID();
    const staff = await syncLocalUser(staffId, profile);
    expect(owner?.role).toBe('ADMIN');
    expect(staff?.role).toBe('MANAGER');
    admin = owner!.id;
    manager = staff!.id;
    peer = (await db.user.create({ data: { clerkId: randomUUID(), ...profile, role: 'ADMIN' } }))
      .id;
    const app = express();
    app.use(express.json());
    app.use('/team', (await import('./team.js')).default);
    app.use('/settings', (await import('./settings.js')).default);
    app.use('/vehicles', (await import('./inventory/vehicles.js')).default);
    app.use('/photos', (await import('./inventory/vehiclePhotos.js')).default);
    app.use('/highlights', (await import('./website/homepageHighlights.js')).default);
    app.use('/reviews', (await import('./website/reviews.js')).default);
    app.use('/campaigns', (await import('./inventory/vehicleCampaigns.js')).default);
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  const patch = (actor: string, id: string, previous: string, role: string) =>
    fetch(origin + '/team/' + id + '/role', {
      method: 'PATCH',
      headers: { 'x-fixture-user': actor, 'content-type': 'application/json' },
      body: JSON.stringify({ previous, role }),
    });
  it('reserves the directory, individual metrics and global settings for admins', async () => {
    for (const path of ['/team', '/settings']) {
      expect((await fetch(origin + path)).status).toBe(401);
      expect((await fetch(origin + path, { headers: { 'x-fixture-user': manager } })).status).toBe(
        403,
      );
    }
    await db.activityLog.create({
      data: {
        actorId: manager,
        type: 'SALE_CREATED',
        entityType: 'sale',
        entityId: 'fixture',
        message: 'Teste',
      },
    });
    const response = await fetch(origin + '/team', { headers: { 'x-fixture-user': admin } });
    expect(response.status).toBe(200);
    expect(
      (await response.json()).items.find((member: { id: string }) => member.id === manager),
    ).toMatchObject({ sales: 1, vehicles: 0, completions: 0 });
  });
  it('enforces catalogue and publication restrictions on direct requests', async () => {
    for (const [method, path] of [
      ['POST', '/vehicles'],
      ['PATCH', '/vehicles/v'],
      ['DELETE', '/vehicles/v'],
      ['POST', '/vehicles/v/publish'],
      ['POST', '/photos/staging'],
      ['GET', '/highlights'],
      ['PUT', '/highlights'],
      ['GET', '/reviews'],
      ['GET', '/campaigns'],
      ['PUT', '/settings/stockAgingDays'],
    ]) {
      const response = await fetch(origin + path, {
        method,
        headers: { 'x-fixture-user': manager },
      });
      expect(response.status, method + ' ' + path).toBe(403);
    }
    expect(
      (await fetch(origin + '/highlights/showcase', { headers: { 'x-fixture-user': manager } }))
        .status,
    ).toBe(200);
  });
  it('rejects self-grants, stale and inactive targets and preserves grants during Clerk sync', async () => {
    expect((await patch(manager, manager, 'MANAGER', 'ADMIN')).status).toBe(403);
    expect((await patch(admin, admin, 'ADMIN', 'MANAGER')).status).toBe(400);
    expect((await patch(admin, manager, 'MANAGER', 'ADMIN')).status).toBe(204);
    const staff = await db.user.findUniqueOrThrow({ where: { id: manager } });
    const { syncLocalUser } = await import('../lib/server/userLifecycle.js');
    expect((await syncLocalUser(staff.clerkId, profile))?.role).toBe('ADMIN');
    expect((await patch(admin, manager, 'MANAGER', 'ADMIN')).status).toBe(409);
    expect(await db.teamRoleChange.count({ where: { targetId: manager } })).toBe(1);
    await db.user.update({ where: { id: manager }, data: { deactivatedAt: new Date() } });
    expect((await patch(admin, manager, 'ADMIN', 'MANAGER')).status).toBe(409);
  });
  it('serializes competing demotions and checks the actor again after waiting', async () => {
    const responses = await Promise.all([
      patch(admin, peer, 'ADMIN', 'MANAGER'),
      patch(peer, admin, 'ADMIN', 'MANAGER'),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([204, 403]);
    expect(await db.user.count({ where: { id: { in: [admin, peer] }, role: 'ADMIN' } })).toBe(1);
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    await db?.$disconnect();
    vi.unstubAllEnvs();
  });
});
