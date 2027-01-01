import { managerActivityScope } from '../lib/server/dashboardService.js';
import { taskDay } from '../lib/server/taskDay.js';
import { appointmentTimes } from '../lib/data/taskAppointment.js';
import { contactBudgetDatabase } from '../lib/server/contactBudgetDatabase.js';
import { contextualActivity, type ActivityContext } from '../lib/server/activityContext.js';
import {
  readContactNotifications,
  markContactSeen,
  deleteContactNotification,
} from '../lib/server/contactNotifications.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { Router, type Response } from 'express';
import { prisma } from '../db.js';
import { appSettings } from '../lib/data/appSettings.js';
import { cache } from '../lib/data/cache.js';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import { daysInStock } from '../lib/domain/stockAging.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { ResendInbox } from '../lib/server/opportunityMailbox/resend.js';

const router = Router();

const vehicleFields = { id: true, brand: true, model: true, licensePlate: true } as const;
const taskFields = {
  id: true,
  title: true,
  dueDate: true,
  reminderDate: true,
  status: true,
  priority: true,
  assignee: { select: { name: true } },
  opportunity: { select: { id: true } },
  documentSale: { select: { id: true, cancelledAt: true } },
  vehicle: { select: { brand: true, model: true, licensePlate: true } },
} as const;

function onlyId(items: { id: string }[]) {
  return items.length === 1 ? (items[0]?.id ?? null) : null;
}
function vehicleName(vehicle: { brand: string | null; model: string | null }) {
  return [vehicle.brand, vehicle.model].filter(Boolean).join(' ');
}

function taskItem(
  task: Prisma.TaskGetPayload<{ select: typeof taskFields }>,
  today: Date,
  times: Map<string, string>,
) {
  return {
    id: task.id,
    label: task.title,
    status: task.status,
    priority: task.priority,
    ...(task.opportunity && { opportunityId: task.opportunity.id }),
    ...(task.documentSale && !task.documentSale.cancelledAt && { saleId: task.documentSale.id }),
    dueDate: task.dueDate?.toISOString() ?? null,
    dueTime: task.dueDate ? (times.get(task.id) ?? null) : null,
    overdue: !!task.dueDate && task.dueDate < today,
    reminderDate: task.reminderDate?.toISOString() ?? null,
    assignee: task.assignee?.name ?? null,
    vehicle: task.vehicle ? vehicleName(task.vehicle) || task.vehicle.licensePlate : null,
  };
}

const MS_PER_DAY = 86_400_000;
const NOTIFICATIONS_TTL_MS = 60_000;

interface Payload {
  alerts: {
    dueItems: ReturnType<typeof taskItem>[];
    reminderItems: ReturnType<typeof taskItem>[];
    stockItems: { id: string; label: string; plate: string | null; daysInStock: number }[];
    draftItems: { id: string; label: string; plate: string | null; updatedAt: string }[];
    stockAged: number;
    singleStockId?: string | null;
    singleDueId?: string | null;
    singleReminderId?: string | null;
    singleDraftId?: string | null;
    stockAgingDays: number;
    tasksDueOrOverdue: number;
    remindersToday: number;
    /** DRAFT vehicles awaiting completion, excluding only this request's active creation. */
    draftVehicles: number;
  };
  contacts: Awaited<ReturnType<typeof readContactNotifications>>;
  total: number;
  recent: Array<
    ActivityContext & {
      id: string;
      type: string;
      entityType: string;
      entityId: string;
      message: string;
      createdAt: string;
      actor: { id: string; name: string } | null;
    }
  >;
}

type CachedNotifications = Omit<Payload, 'contacts' | 'alerts'> & {
  alerts: Omit<Payload['alerts'], 'draftVehicles' | 'draftItems'>;
};
async function buildNotifications(
  actorId: string,
  manager: boolean,
  now: Date,
): Promise<CachedNotifications> {
  const { start: todayStart, end: todayEnd } = taskDay(now);
  const [thresholdDays, activityScope] = await Promise.all([
    appSettings.stockAgingDays(),
    manager ? managerActivityScope(actorId) : undefined,
  ]);
  const cutoff = new Date(now.getTime() - thresholdDays * MS_PER_DAY);

  const [stockAged, tasksDueOrOverdue, remindersToday, recent] = await Promise.all([
    prisma.vehicle.findMany({
      select: { ...vehicleFields, acquisitionDate: true },
      orderBy: [{ acquisitionDate: 'asc' }, { id: 'asc' }],
      where: { status: 'AVAILABLE', acquisitionDate: { lt: cutoff } },
    }),
    prisma.task.findMany({
      select: taskFields,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      where: {
        status: { not: 'DONE' },
        OR: [{ assigneeId: null }, { assigneeId: actorId }],
        AND: [
          {
            OR: [{ dueDate: { gte: todayStart, lte: todayEnd } }, { dueDate: { lt: todayStart } }],
          },
        ],
      },
    }),
    prisma.task.findMany({
      select: taskFields,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      where: {
        status: { not: 'DONE' },
        OR: [{ assigneeId: null }, { assigneeId: actorId }],
        reminderDate: { gte: todayStart, lte: todayEnd },
      },
    }),
    prisma.activityLog.findMany({
      // A preview of the journal must honour the same record visibility as
      // the journal itself, before taking its three most recent entries.
      where: {
        type: { not: 'CONTACT_REQUEST_RECEIVED' },
        ...(activityScope && { AND: [activityScope] }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 3,
      include: { actor: { select: { id: true, name: true } } },
    }),
  ]);

  const times = await appointmentTimes(prisma, [
    ...new Set([...tasksDueOrOverdue, ...remindersToday].filter((t) => t.dueDate).map((t) => t.id)),
  ]);
  const alerts = {
    stockAgingDays: thresholdDays,
    stockAged: stockAged.length,
    tasksDueOrOverdue: tasksDueOrOverdue.length,
    remindersToday: remindersToday.length,
    singleStockId: onlyId(stockAged),
    singleDueId: onlyId(tasksDueOrOverdue),
    singleReminderId: onlyId(remindersToday),
    stockItems: stockAged.map((v) => ({
      id: v.id,
      label: vehicleName(v) || 'Viatura',
      plate: v.licensePlate,
      daysInStock: daysInStock(v.acquisitionDate, now),
    })),
    dueItems: tasksDueOrOverdue.map((task) => taskItem(task, todayStart, times)),
    reminderItems: remindersToday.map((task) => taskItem(task, todayStart, times)),
  };
  const total = alerts.stockAged + alerts.tasksDueOrOverdue + alerts.remindersToday;
  const contexts = await contextualActivity(prisma, recent);

  return {
    alerts,
    total,
    recent: recent.map((r, index) => ({
      id: r.id,
      type: r.type,
      entityType: r.entityType,
      entityId: r.entityId,
      message: r.message,
      ...contexts[index],
      createdAt: r.createdAt.toISOString(),
      actor: r.actor ? { id: r.actor.id, name: r.actor.name } : null,
    })),
  };
}

router.get(
  '/',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const actorId = req.user.id;
    const manager = req.user.role === 'MANAGER';
    const now = new Date();
    const day = taskDay(now).start.toISOString().slice(0, 10);
    if (res.locals.opportunityInbox) {
      // The next poll will show new notices even if a slow inbox finishes late.
      // Keep stock, tasks and existing alerts available during an email outage.
      void import('../lib/server/opportunityMailbox/sync.js')
        .then(({ scanMailbox }) =>
          scanMailbox(prisma, new ResendInbox(res.locals.opportunityInbox)),
        )
        .catch(() => {});
    }
    const context = z
      .string()
      .regex(/^c[a-z0-9]{24}$/)
      .optional()
      .safeParse(req.query.activeCreationDraftId);
    if (!context.success) {
      res.status(400).json({ error: 'Invalid creation context' });
      return;
    }
    // Shared contacts stay fresh across replicas; only operational aggregates use the cache.
    const [payload, contacts, draftVehicles] = await Promise.all([
      cache.wrap(`notifications:${actorId}:${req.user.role}:${day}`, NOTIFICATIONS_TTL_MS, () =>
        buildNotifications(actorId, manager, now),
      ),
      readContactNotifications(
        { query: (sql, values = []) => prisma.$queryRawUnsafe(sql, ...values) },
        actorId,
      ),
      // Fresh and request-scoped: leaving/completing a creation must not reuse
      // an excluded aggregate, and arbitrary contexts must not create cache keys.
      prisma.vehicle.findMany({
        select: { ...vehicleFields, updatedAt: true },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        where: { status: 'DRAFT', ...(context.data ? { id: { not: context.data } } : {}) },
      }),
    ]);
    res.set('Cache-Control', 'private, no-store');
    res.json({
      ...payload,
      alerts: {
        ...payload.alerts,
        draftVehicles: draftVehicles.length,
        draftItems: draftVehicles.map((v) => ({
          id: v.id,
          label: vehicleName(v) || 'Viatura em rascunho',
          plate: v.licensePlate,
          updatedAt: v.updatedAt.toISOString(),
        })),
        singleDraftId: onlyId(draftVehicles),
      },
      contacts,
      total: payload.total + draftVehicles.length + contacts.unread,
    });
  }),
);

const updateContact = asyncHandler(async (req: AuthedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const eventId = String(req.params.id ?? '');
  if (!/^contact:[a-f0-9]{64}$/.test(eventId)) {
    res.status(400).json({ error: 'Invalid notification' });
    return;
  }
  const found =
    req.method === 'POST'
      ? await markContactSeen(contactBudgetDatabase(prisma), req.user.id, eventId)
      : await deleteContactNotification(
          { query: (sql, values = []) => prisma.$queryRawUnsafe(sql, ...values) },
          req.user.id,
          eventId,
        );
  if (!found) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  if (req.method === 'DELETE') {
    cache.clearPrefix('activity:');
    cache.clearPrefix('dashboard:');
    cache.clearPrefix('notifications:');
  } else {
    cache.clearPrefix('notifications:' + req.user.id + ':');
  }
  res.set('Cache-Control', 'private, no-store').json({ ok: true });
});
router.post('/contacts/:id/seen', requireUser, updateContact);
router.delete('/contacts/:id', requireUser, updateContact);

export default router;
