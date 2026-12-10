import { Router } from 'express';
import { RoleEnum } from '@anm/types';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import { requireAdmin } from '../middleware/admin.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { param } from '../lib/http.js';
import { invalidateUsersCache } from './users.js';

const router = Router();
router.use(requireUser, requireAdmin);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const since = new Date(Date.now() - 30 * 86400000);
    const [people, counts] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          imageUrl: true,
          role: true,
          createdAt: true,
          deactivatedAt: true,
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      prisma.activityLog.groupBy({
        by: ['actorId', 'type'],
        where: {
          actorId: { not: null },
          createdAt: { gte: since },
          type: { in: ['SALE_CREATED', 'VEHICLE_ADDED', 'TASK_COMPLETED'] },
        },
        _count: { _all: true },
      }),
    ]);
    const byPerson = new Map<string, Record<string, number>>();
    for (const row of counts) {
      if (!row.actorId) continue;
      const metrics = byPerson.get(row.actorId) ?? {};
      metrics[row.type] = row._count._all;
      byPerson.set(row.actorId, metrics);
    }
    res.json({
      items: people.map((person) => {
        const metrics = byPerson.get(person.id);
        return {
          ...person,
          sales: metrics?.SALE_CREATED ?? 0,
          vehicles: metrics?.VEHICLE_ADDED ?? 0,
          completions: metrics?.TASK_COMPLETED ?? 0,
        };
      }),
    });
  }),
);

const changeRole = z.object({ role: RoleEnum, previous: RoleEnum }).strict();
router.patch(
  '/:id/role',
  asyncHandler(async (req: AuthedRequest, res) => {
    const actor = req.user!;
    const target = param(req, 'id');
    const input = changeRole.safeParse(req.body);
    if (!input.success || target === actor.id) {
      res.status(400).json({ error: 'Escolha outro membro e um perfil válido.' });
      return;
    }
    const { previous, role } = input.data;
    const status = await prisma.$transaction(async (tx) => {
      // All profile changes take the same lock, including mutually competing demotions.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(29314, 1)`;
      const current = await tx.user.findUnique({
        where: { id: actor.id },
        select: { role: true, deactivatedAt: true },
      });
      if (current?.role !== 'ADMIN' || current.deactivatedAt) return 403;
      const updated = await tx.user.updateMany({
        where: { id: target, role: previous, deactivatedAt: null },
        data: { role },
      });
      if (!updated.count) return 409;
      if (previous !== role)
        await tx.teamRoleChange.create({
          data: { actorId: actor.id, targetId: target, previous, role },
        });
      return 204;
    });
    if (status === 204) invalidateUsersCache();
    res.sendStatus(status);
  }),
);
export default router;
