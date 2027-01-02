import { asyncHandler } from '../middleware/asyncHandler.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { cache } from '../lib/data/cache.js';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import { contextualActivity, type ActivityContext } from '../lib/server/activityContext.js';
import { eventAuthor, eventAuthorRelation } from '../lib/server/eventAuthor.js';
import { managerActivityScope } from '../lib/server/dashboardService.js';

const router = Router();

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
});

// Calendar filters are Lisbon dates. At UTC midnight the Portuguese clock
// already shows 01:00 in summer. Resolve the next day separately on DST changes.
function calendarBound(value: string, upper: boolean) {
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (upper) instant.setHours(23, 59, 59, 999);
    return instant;
  }
  if (upper) instant.setUTCDate(instant.getUTCDate() + 1);
  const [hours, minutes] = localTime.format(instant).split(':').map(Number);
  return new Date(instant.getTime() - (hours! * 60 + minutes!) * 60_000 - (upper ? 1 : 0));
}

const ACTIVITY_TYPES = [
  'CONTACT_REQUEST_RECEIVED',
  'CONTACT_NOTICE_REMOVED',
  'VEHICLE_ADDED',
  'VEHICLE_UPDATED',
  'VEHICLE_STATUS_CHANGED',
  'VEHICLE_DELETED',
  'SALE_CREATED',
  'SALE_UPDATED',
  'TRADE_IN_RECEIVED',
  'CUSTOMER_ADDED',
  'CUSTOMER_UPDATED',
  'TASK_CREATED',
  'TASK_STATUS_CHANGED',
  'TASK_COMPLETED',
  'EXPENSE_ADDED',
  'EXPENSE_UPDATED',
] as const;

const ENTITY_TYPES = ['vehicle', 'sale', 'task', 'customer', 'expense', 'contact'] as const;

const listQuerySchema = z.object({
  actorId: z.string().optional(),
  /** Comma-separated list of ActivityType keys */
  type: z.string().optional(),
  /**
   * Either a single entity type, or a comma-separated list. The list form is
   * how the per-sale timeline pulls events for *both* the sale row and its
   * associated vehicle (which is where document-flag updates land) in one
   * request — e.g. `entityType=sale,vehicle&scope=...`.
   */
  entityType: z.string().optional(),
  /**
   * Filter to a single entity instance. When `entityType` is a single value,
   * this scopes to (entityType, entityId). When `entityType` is multi-valued,
   * the route additionally accepts `entityScope` to express a list of
   * (type, id) pairs — see `scope` below.
   */
  entityId: z.string().optional(),
  /**
   * Multi-entity scope, JSON-encoded array of {type, id} pairs. Used by the
   * sale-timeline to combine sale+vehicle events without OR-stuffing the URL
   * — e.g. `scope=[{"type":"sale","id":"abc"},{"type":"vehicle","id":"xyz"}]`.
   * When present it overrides `entityType` + `entityId`.
   */
  scope: z.string().optional(),
  /** ISO date — inclusive lower bound on createdAt */
  from: z.string().optional(),
  /** ISO date — inclusive upper bound on createdAt (interpreted as end-of-day) */
  to: z.string().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

type ListQuery = z.infer<typeof listQuerySchema>;

interface ActivityRow extends ActivityContext {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  message: string;
  createdAt: string;
  actor: ReturnType<typeof eventAuthor>;
}

interface ListPayload {
  items: ActivityRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

function parseTypes(raw: string | undefined): string[] | undefined {
  if (!raw) return undefined;
  const set = new Set(
    raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
  );
  // Only accept known ActivityType keys; ignore unknowns rather than 400ing.
  const valid = Array.from(set).filter((t): t is (typeof ACTIVITY_TYPES)[number] =>
    (ACTIVITY_TYPES as readonly string[]).includes(t),
  );
  return valid.length > 0 ? valid : undefined;
}

interface ScopePair {
  type: string;
  id: string;
}

function parseScope(raw: string | undefined): ScopePair[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return undefined;
    const valid = parsed.filter(
      (p): p is ScopePair =>
        !!p &&
        typeof p === 'object' &&
        typeof (p as ScopePair).type === 'string' &&
        typeof (p as ScopePair).id === 'string' &&
        (ENTITY_TYPES as readonly string[]).includes((p as ScopePair).type),
    );
    return valid.length > 0 ? valid : undefined;
  } catch {
    return undefined;
  }
}

function parseEntityTypes(raw: string | undefined): string[] | undefined {
  if (!raw) return undefined;
  const list = raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const valid = list.filter((t) => (ENTITY_TYPES as readonly string[]).includes(t));
  return valid.length > 0 ? valid : undefined;
}

function buildWhere(params: ListQuery): Prisma.ActivityLogWhereInput {
  const where: Prisma.ActivityLogWhereInput = {};

  if (params.actorId) where.actorId = params.actorId;

  const types = parseTypes(params.type);
  if (types)
    where.type = {
      in: types as Prisma.ActivityLogWhereInput['type'] extends infer T ? T : never,
    } as Prisma.ActivityLogWhereInput['type'];

  // Scope precedence: `scope` (multi-entity) > entityType+entityId > entityType.
  const scopePairs = parseScope(params.scope);
  if (scopePairs) {
    where.OR = scopePairs.map((p) => ({ entityType: p.type, entityId: p.id }));
  } else {
    const entityTypes = parseEntityTypes(params.entityType);
    if (entityTypes) {
      where.entityType = entityTypes.length === 1 ? entityTypes[0] : { in: entityTypes };
    }
    if (params.entityId) where.entityId = params.entityId;
  }

  if (params.from || params.to) {
    const start = params.from && calendarBound(params.from, false);
    const end = params.to && calendarBound(params.to, true);
    where.createdAt = { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) };
  }

  if (params.q && params.q.trim().length > 0) {
    where.message = { contains: params.q.trim(), mode: 'insensitive' };
  }

  return where;
}

router.get(
  '/',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query', issues: parsed.error.issues });
      return;
    }
    const params = parsed.data;
    const where = buildWhere(params);
    if (req.user?.role === 'MANAGER') where.AND = [await managerActivityScope(req.user.id)];
    const skip = (params.page - 1) * params.pageSize;

    // Cache key includes every filter dimension so different filter combinations
    // get independent cache slots. 10s TTL — the feed is read-heavy.
    const cacheKey = `activity:list:${JSON.stringify({
      viewer: req.user?.role === 'MANAGER' ? req.user.id : 'admin',
      actorId: params.actorId ?? '',
      type: params.type ?? '',
      entityType: params.entityType ?? '',
      entityId: params.entityId ?? '',
      scope: params.scope ?? '',
      from: params.from ?? '',
      to: params.to ?? '',
      q: params.q ?? '',
      page: params.page,
      pageSize: params.pageSize,
    })}`;

    const read = async (): Promise<ListPayload> => {
      const [rows, total] = await Promise.all([
        prisma.activityLog.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip,
          take: params.pageSize,
          include: { actor: await eventAuthorRelation() },
        }),
        prisma.activityLog.count({ where }),
      ]);
      const contexts = await contextualActivity(prisma, rows);
      return {
        items: rows.map((r, index) => ({
          id: r.id,
          type: r.type,
          entityType: r.entityType,
          entityId: r.entityId,
          message: r.message,
          ...contexts[index],
          createdAt: r.createdAt.toISOString(),
          actor: eventAuthor(r.actor),
        })),
        total,
        page: params.page,
        pageSize: params.pageSize,
        pageCount: Math.max(1, Math.ceil(total / params.pageSize)),
      };
    };
    const payload =
      req.user?.role === 'MANAGER' ? await read() : await cache.wrap(cacheKey, 10_000, read);

    res.set('Cache-Control', 'private, no-store');
    res.json(payload);
  }),
);

export default router;
