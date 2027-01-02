import { addAppointmentTimes } from './taskAppointment.js';
import { taskDay } from '../server/taskDay.js';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Priority, TaskStatus } from '@anm/types';

type TxClient = PrismaClient | Prisma.TransactionClient;

export type TaskScope = 'all' | 'mine' | 'general';

export interface ListTasksParams {
  attention?: 'due' | 'reminders';
  status?: TaskStatus;
  priority?: Priority;
  assigneeId?: string;
  dueBefore?: Date;
  dueAfter?: Date;
  q?: string;
  /** Prisma User.id of the requesting user. When set, enforces visibility. */
  actorId?: string;
  /** Narrow further within the actor's visible set. */
  scope?: TaskScope;
  /**
   * When true, include scheduled recurring tasks — those that have been
   * spawned in TODO ahead of time but whose dueDate is still in the future.
   * Defaults to false, hiding them from the board until their day arrives.
   */
  showScheduled?: boolean;
  /** Board pages opt in; dashboards/quick lists retain their urgency ordering. */
  order?: 'board' | 'priority';
}

export function taskAttentionWhere(
  attention: 'due' | 'reminders',
  now = new Date(),
): Prisma.TaskWhereInput {
  const { start, end } = taskDay(now);
  return {
    status: { not: 'DONE' },
    ...(attention === 'due'
      ? { dueDate: { lte: end } }
      : { reminderDate: { gte: start, lte: end } }),
  };
}

/** The shared inbox and the actor's own tasks, regardless of their staff role. */
export function taskVisibilityWhere(
  actorId: string,
  scope: TaskScope = 'all',
): Prisma.TaskWhereInput {
  if (scope === 'mine') return { assigneeId: actorId };
  if (scope === 'general') return { assigneeId: null };
  return { OR: [{ assigneeId: null }, { assigneeId: actorId }] };
}

export function buildTaskWhere(filter: ListTasksParams, now = new Date()): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = {};
  if (filter.status) where.status = filter.status;
  if (filter.priority) where.priority = filter.priority;
  if (filter.assigneeId) where.assigneeId = filter.assigneeId;
  if (filter.dueBefore || filter.dueAfter) {
    where.dueDate = {};
    if (filter.dueAfter) where.dueDate.gte = filter.dueAfter;
    if (filter.dueBefore) where.dueDate.lte = filter.dueBefore;
  }
  if (filter.q) {
    where.OR = [
      { title: { contains: filter.q, mode: 'insensitive' } },
      { description: { contains: filter.q, mode: 'insensitive' } },
    ];
  }

  const clauses: Prisma.TaskWhereInput[] = [where];
  if (filter.attention) clauses.push(taskAttentionWhere(filter.attention, now));

  // Hide scheduled recurring tasks (spawned in TODO ahead of their dueDate)
  // unless the caller explicitly asked to see them.
  if (!filter.showScheduled && !filter.attention) {
    clauses.push({
      NOT: {
        AND: [
          { status: 'TODO' },
          { recurrence: { not: 'NONE' } },
          { dueDate: { gt: taskDay(now).end } },
        ],
      },
    });
  }

  if (filter.actorId) {
    clauses.push(taskVisibilityWhere(filter.actorId, filter.scope));
  }

  return clauses.length === 1 ? clauses[0]! : { AND: clauses };
}

export function activeTaskWhere(
  actorId: string,
  showScheduled: boolean,
  now: Date,
): Prisma.TaskWhereInput {
  return { AND: [buildTaskWhere({ actorId, showScheduled }, now), { status: { not: 'DONE' } }] };
}

export async function listAllTasks(tx: TxClient, params: ListTasksParams = {}) {
  const tasks = await tx.task.findMany({
    where: buildTaskWhere(params),
    orderBy:
      params.order === 'board'
        ? [{ boardPosition: 'asc' }, { id: 'asc' }]
        : [{ priority: 'desc' }, { dueDate: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
    include: {
      opportunity: { select: { id: true, buyerName: true, state: true } },
      documentSale: { select: { id: true, cancelledAt: true } },
      vehicle: { select: { id: true, brand: true, model: true } },
      assignee: { select: { id: true, name: true, email: true, imageUrl: true } },
    },
  });
  return addAppointmentTimes(tx, tasks);
}

/** Returns the task only if visible to `actorId` (own or unassigned), else null. */
export async function getTaskByIdForActor(tx: TxClient, id: string, actorId: string) {
  const task = await tx.task.findFirst({
    where: {
      id,
      ...taskVisibilityWhere(actorId),
    },
    include: {
      opportunity: { select: { id: true, buyerName: true, state: true } },
      documentSale: { select: { id: true, cancelledAt: true } },
      vehicle: { select: { id: true, brand: true, model: true } },
      assignee: { select: { id: true, name: true, email: true, imageUrl: true } },
    },
  });
  return task ? (await addAppointmentTimes(tx, [task]))[0]! : null;
}
