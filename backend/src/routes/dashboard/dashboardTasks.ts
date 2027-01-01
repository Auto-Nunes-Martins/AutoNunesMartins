import { addAppointmentTimes, todayAgenda } from '../../lib/data/taskAppointment.js';
import { taskDay } from '../../lib/server/taskDay.js';
import { requireCapability } from '../../middleware/roleAccess.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../db.js';
import { requireUser, type AuthedRequest } from '../../middleware/clerk.js';
import type { TodayTaskRow } from '../../lib/server/dashboardService.js';

const router = Router();

const ScopeEnum = z.enum(['mine', 'general', 'all', 'byUser']);

const querySchema = z
  .object({
    scope: ScopeEnum.optional().default('mine'),
    assigneeId: z.string().optional(),
  })
  .refine((query) => query.scope !== 'byUser' || Boolean(query.assigneeId?.trim()), {
    message: 'Responsável obrigatório',
  });

/**
 * The dashboard agenda refresh uses the same presentation fields as the
 * initial dashboard, with visibility constrained by the route below.
 */
async function buildTodayTasks(
  actorId: string,
  scope: 'mine' | 'general' | 'all' | 'byUser',
  assigneeId: string | undefined,
): Promise<TodayTaskRow[]> {
  const { start:todayStart, end:todayEnd } = taskDay();

  const baseWhere = {
    status: { not: 'DONE' as const },
    OR: [
      { status: 'IN_PROGRESS' as const },
      { dueDate: { gte: todayStart, lte: todayEnd } },
      { dueDate: { lt: todayStart } },
      { reminderDate: { gte: todayStart, lte: todayEnd } },
    ],
  };

  let scopeClause: { assigneeId?: string | null; OR?: { assigneeId: string | null }[] } = {};
  if (scope === 'mine') scopeClause = { OR: [{ assigneeId: actorId }, { assigneeId: null }] };
  else if (scope === 'general') scopeClause = { assigneeId: null };
  else if (scope === 'byUser' && assigneeId) scopeClause = { assigneeId };
  // 'all' → no narrowing

  const rows = await prisma.task.findMany({
    where: { AND: [baseWhere, scopeClause] },
    orderBy: [{ dueDate: 'asc' }, { priority: 'desc' },{id:'asc'}],
    include: {
      opportunity: {select:{id:true,state:true}},
      assignee: { select: { id: true, name: true } },
      vehicle: { select: { brand: true, model: true } },
    },
  });

  const top = todayAgenda(await addAppointmentTimes(prisma, rows),todayStart,todayEnd);
  return top.map((t) => ({
    opportunity:t.opportunity,
    dueTime:t.dueTime,
    id: t.id,
    title: t.title,
    priority: t.priority,
    status: t.status,
    dueDate: t.dueDate?.toISOString() ?? null,
    reminderDate: t.reminderDate?.toISOString() ?? null,
    vehicle: t.vehicle ?? null,
    assignee: t.assignee ? { id: t.assignee.id, name: t.assignee.name } : null,
    isOverdue: Boolean(t.dueDate && t.dueDate < todayStart),
  }));
}

router.get(
  '/today-tasks',
  requireUser, requireCapability('dashboard'),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query', issues: parsed.error.issues });
      return;
    }
    const { scope, assigneeId } = parsed.data;
    if (req.user.role !== 'ADMIN' && (scope === 'all' || (scope === 'byUser' && assigneeId !== req.user.id))) {
      res.sendStatus(403);
      return;
    }
    const items = await buildTodayTasks(req.user.id, scope, assigneeId);
    res.set('Cache-Control', 'private, no-store');
    res.json({ items });
  }),
);

export default router;
