import {
  intakePhone,
  intakeOrigin,
  phoneKey,
  phoneSelection,
  storedPhone,
  phoneCustomers,
} from './opportunityPhone.js';
import { appointmentTimes, supportsAppointments } from '../data/taskAppointment.js';
import { taskDay } from './taskDay.js';
import { type Opportunity, Prisma, type PrismaClient } from '@prisma/client';
import type {
  OpportunityAction,
  OpportunityFilter,
  OpportunityHistoryQuery,
  OpportunityWorkload,
  OpportunityRoutingChange,
} from '@anm/types';
import { opportunityAttachmentInfo } from '@anm/types';
import { buyerAddress } from './opportunityIntake.js';
import { signedThumbnails } from '../data/storage.js';
import { vehiclePrincipalPath } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import { insertTask, applyTaskStatus } from './taskService.js';
import { lockTaskBoard, appendTaskPosition } from './taskBoardOrder.js';
import { activeAssignee } from './userLifecycle.js';
import { visibleMail } from './opportunityMailbox/content.js';
import { outstandingMessages } from './opportunityMailbox/pending.js';
import type { ResendInbox } from './opportunityMailbox/resend.js';
import { emitActivity } from '../data/activity.js';

type Actor = { actorId: string; actorName: string };

export class OpportunityError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly field?: string,
  ) {
    super(message);
  }
}

const person = { select: { id: true, name: true } } as const;
export const correspondenceKinds = ['WEB', 'INBOUND_EMAIL', 'OUTBOUND_EMAIL'] as const;
const messageReference = {
  id: true,
  opportunityId: true,
  actor: person,
  senderName: true,
  kind: true,
  subject: true,
  createdAt: true,
} satisfies Prisma.OpportunityEventSelect;
const newestFirst = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.OpportunityEventOrderByWithRelationInput[];
const summaryRelations = {
  owner: { select: { id: true, name: true, imageUrl: true, deactivatedAt: true } },
  stage: person,
  sale: { select: { id: true, cancelledAt: true } },
  nextTask: {
    select: {
      id: true,
      status: true,
      title: true,
      dueDate: true,
      boardVersion: true,
      assigneeId: true,
      assignee: person,
    },
  },
} satisfies Prisma.OpportunityInclude;
const stages = (db: Prisma.TransactionClient) =>
  db.opportunityStage.findMany({
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true },
  });
const activeUsers = (db: Prisma.TransactionClient) =>
  db.user.findMany({
    where: { deactivatedAt: null },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: person.select,
  });

async function uniqueCustomerForEmail(db: Prisma.TransactionClient, email: string) {
  const [first, duplicate] = await db.customer.findMany({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, email: true },
    take: 2,
  });
  return !duplicate && first?.email && buyerAddress(first.email) === email ? first.id : null;
}

export async function saleOpportunityMatches(
  db: PrismaClient,
  vehicleId: string,
  customerId: string,
  saleId?: string,
) {
  const [customer, vehicle] = await Promise.all([
    db.customer.findUnique({ where: { id: customerId }, select: { phone: true, email: true } }),
    db.vehicle.findFirst({
      where: {
        id: vehicleId,
        ...(saleId
          ? { sale: { id: saleId, customerId, cancelledAt: null, opportunity: null } }
          : { status: { in: ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'] }, sale: null }),
      },
      select: { id: true },
    }),
  ]);
  if (!customer || !vehicle) return [];
  const email = customer.email ? buyerAddress(customer.email) : null;
  const unique = email && (await uniqueCustomerForEmail(db, email)) === customerId;
  const matches = await db.opportunity.findMany({
    where: {
      vehicleId,
      state: 'OPEN',
      saleId: null,
      OR: [
        { origin: { in: ['PHONE', 'VISIT'] }, customerId, buyerEmail: null },
        ...(unique
          ? [
              {
                origin: { notIn: ['PHONE', 'VISIT'] },
                buyerEmail: email,
                OR: [{ customerId: null }, { customerId }],
              },
            ]
          : []),
      ],
    },
    orderBy: [{ lastActivity: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      subject: true,
      stage: person,
      lastActivity: true,
      origin: true,
      events: {
        where: { OR: [{ kind: 'WEB' }, phoneSelection.where] },
        orderBy: phoneSelection.orderBy,
        take: 1,
        select: { source: true, kind: true },
      },
    },
  });
  return matches.flatMap(({ origin, events, ...match }) => {
    const manualOrigin = intakeOrigin(origin);
    const phone = intakePhone(origin, events);
    if (manualOrigin && (!phone || phoneKey(phone) !== phoneKey(customer.phone))) return [];
    return [
      {
        ...match,
        websiteEnquiry: events[0]?.kind === 'WEB',
        ...(manualOrigin && { manualOrigin }),
      },
    ];
  });
}
const today = () => taskDay().start;

// A shared sales enquiry can be late even if the viewer cannot read the
// assigned task. Apply the same rule as the task board, including for admins.
function visibleTask(task: { assigneeId: string | null }, actorId: string) {
  return !task.assigneeId || task.assigneeId === actorId;
}

function summary(
  row: Prisma.OpportunityGetPayload<{ include: typeof summaryRelations }>,
  date: Date,
  actorId: string,
  dueTime?: string,
) {
  return {
    id: row.id,
    origin: row.origin,
    buyerName: row.buyerName,
    hasEmail: !!row.buyerEmail,
    subject: row.subject,
    owner:
      row.owner && !row.owner.deactivatedAt
        ? { id: row.owner.id, name: row.owner.name, imageUrl: row.owner.imageUrl }
        : null,
    stage: row.stage,
    vehicleLabel: row.vehicleLabel,
    needsReply: row.needsReply,
    lastActivity: row.lastActivity,
    state:
      row.state === 'WON' && (!row.sale || row.sale.cancelledAt) ? ('VOID' as const) : row.state,
    followUp:
      row.state !== 'OPEN' || !row.nextTask || row.nextTask.status === 'DONE'
        ? null
        : visibleTask(row.nextTask, actorId)
          ? {
              id: row.nextTask.id,
              title: row.nextTask.title,
              dueDate: row.nextTask.dueDate,
              ...(dueTime && { dueTime }),
            }
          : undefined,
    dueToday: Boolean(
      row.state === 'OPEN' &&
      row.nextTask?.dueDate &&
      row.nextTask.status !== 'DONE' &&
      visibleTask(row.nextTask, actorId) &&
      row.nextTask.dueDate >= date &&
      row.nextTask.dueDate.getTime() < date.getTime() + 86400000,
    ),
    overdue: Boolean(
      row.state === 'OPEN' &&
      row.nextTask?.status !== 'DONE' &&
      row.nextTask?.dueDate &&
      row.nextTask.dueDate < date,
    ),
  };
}

// Rank all matching ids in the same snapshot as the page and counters.
// A private deadline must not be inferable from a record's position.
function queuePage(
  actorId: string,
  filter: OpportunityFilter,
  q: string,
  order: string,
  owner: string | undefined,
  date: Date,
  page: number,
  size: number,
  timed: boolean,
) {
  const where: Prisma.Sql[] = [];
  if (filter !== 'todas')
    where.push(
      filter === 'encerradas' ? Prisma.sql`o.state <> 'OPEN'` : Prisma.sql`o.state = 'OPEN'`,
    );
  if (filter === 'minhas' || owner)
    where.push(Prisma.sql`o."ownerId"=${filter === 'minhas' ? actorId : owner}`);
  if (filter === 'por-responder') where.push(Prisma.sql`o."needsReply"`);
  if (filter === 'sem-responsavel')
    where.push(Prisma.sql`(u.id IS NULL OR u."deactivatedAt" IS NOT NULL)`);
  const late = Prisma.sql`t.status <> 'DONE' AND t."dueDate" < ${date}::timestamp`;
  const visible = Prisma.sql`(t."assigneeId" IS NULL OR t."assigneeId"=${actorId})`;
  const today = Prisma.sql`t.status <> 'DONE' AND ${visible} AND t."dueDate" >= ${date}::timestamp AND t."dueDate" < ${date}::timestamp + interval '1 day'`;
  if (filter === 'atrasadas') where.push(late);
  if (filter === 'hoje') where.push(today);
  if (q) {
    const search = Prisma.sql`lower(${q})`;
    where.push(Prisma.sql`(strpos(lower(o."buyerName"),${search})>0 OR strpos(lower(o."buyerEmail"),${search})>0
   OR strpos(lower(o.subject),${search})>0 OR strpos(lower(o."vehicleLabel"),${search})>0
   OR strpos(lower(v."licensePlate"),${search})>0 OR strpos(lower(c.name),${search})>0
   OR strpos(c.phone,${q})>0
   OR (o.origin IN ('PHONE','VISIT') AND EXISTS(SELECT FROM "OpportunityEvent" entry
      WHERE entry."opportunityId"=o.id AND entry.kind='CONTACT' AND entry."requestKey" LIKE 'intake:%'
      AND strpos(substr(entry.source,5),${q.replace(/[\s()-]/g, '') || q})>0)))`);
  }
  const ranking =
    order === 'recent' || filter === 'encerradas'
      ? Prisma.empty
      : Prisma.sql`
   CASE WHEN o.state <> 'OPEN' THEN 6
        WHEN ${visible} AND ${late} THEN 0
        WHEN ${today} THEN 1
        WHEN o."needsReply" THEN 2
        WHEN t.id IS NULL OR t.status='DONE' THEN 3
        ELSE 4 END,
   CASE WHEN o.state='OPEN' AND ${visible} AND t.status <> 'DONE' AND (NOT o."needsReply" OR t."dueDate" < ${date}::timestamp + interval '1 day') THEN t."dueDate" END,
   ${timed ? Prisma.sql`CASE WHEN o.state='OPEN' AND ${visible} AND t.status <> 'DONE' AND t."dueDate" IS NOT NULL AND (NOT o."needsReply" OR t."dueDate" < ${date}::timestamp + interval '1 day') THEN a."localTime" END NULLS LAST,` : Prisma.empty}
   CASE WHEN o.state='OPEN' AND o."needsReply" THEN o."lastActivity" END ASC,`;
  return Prisma.sql`WITH ranked AS (
   SELECT o.id, row_number() OVER (ORDER BY ${ranking} o."lastActivity" DESC, o.id DESC) AS pos
   FROM "Opportunity" o LEFT JOIN "Task" t ON t.id=o."taskId"
   ${timed ? Prisma.sql`LEFT JOIN "TaskAppointment" a ON a."taskId"=t.id` : Prisma.empty}
   LEFT JOIN "User" u ON u.id=o."ownerId"
   ${q ? Prisma.sql`LEFT JOIN "Vehicle" v ON v.id=o."vehicleId" LEFT JOIN "Customer" c ON c.id=o."customerId"` : Prisma.empty}
   ${where.length ? Prisma.sql`WHERE ${Prisma.join(where, ' AND ')}` : Prisma.empty}
 ) SELECT count(*)::int AS total,
    coalesce(array_agg(id ORDER BY pos) FILTER(WHERE pos > ${(page - 1) * size} AND pos <= ${page * size}), ARRAY[]::text[]) AS ids FROM ranked`;
}
const stockFields = {
  id: true,
  photos: true,
  webPublished: true,
  status: true,
  licensePlate: true,
  salePrice: true,
  mileage: true,
  year: true,
} as const;
type Stock = Prisma.VehicleGetPayload<{ select: typeof stockFields }>;
async function photosFor(rows: { vehicle: Stock | null }[]) {
  const paths = rows.flatMap(({ vehicle }) =>
    vehicle ? [vehiclePrincipalPath(vehicle)].filter((p): p is string => !!p) : [],
  );
  if (!paths.length) return new Map<string, string | null>();
  try {
    return (await signedThumbnails([...new Set(paths)])).thumbnails;
  } catch {
    return new Map<string, string | null>();
  }
}
function stockInfo(car: Stock | null, photos: Map<string, string | null>) {
  if (!car) return;
  return {
    id: car.id,
    status: car.status,
    plate: car.licensePlate,
    price: car.salePrice?.toString() ?? null,
    year: car.year,
    mileage: car.mileage,
    photo: photos.get(vehiclePrincipalPath(car) ?? '') ?? null,
  };
}
// The preview belongs to the first row in this exact queue snapshot. No
// attachment, remote inbox read, private note or task data is fetched here.
async function firstRequest(tx: Prisma.TransactionClient, id: string) {
  const row = await tx.opportunity.findUnique({
    where: { id },
    select: {
      id: true,
      state: true,
      origin: true,
      customer: { select: { name: true, phone: true } },
      events: {
        take: 1,
        where: { kind: { in: ['WEB', 'INBOUND_EMAIL'] } },
        orderBy: newestFirst,
        select: { kind: true, body: true, createdAt: true, inboxId: true },
      },
    },
  });
  if (!row) return;
  const message = row.events[0];
  const web = message?.kind === 'WEB' && !message.inboxId;
  const body = web ? message.body?.trim() : null;
  return {
    id: row.id,
    customer: row.state === 'OPEN' && row.customer?.phone ? row.customer : null,
    ...(row.state === 'OPEN' &&
      intakeOrigin(row.origin) && { contactPhone: await storedPhone(tx, row) }),
    message: message
      ? {
          receivedAt: message.createdAt,
          channel: web ? ('website' as const) : ('email' as const),
          excerpt: body ? (body.length > 420 ? body.slice(0, 419).trimEnd() + '…' : body) : null,
        }
      : null,
  };
}

export async function listOpportunities(
  db: PrismaClient,
  actorId: string,
  filter: OpportunityFilter,
  page: number,
  q = '',
  order: 'priority' | 'recent' = 'priority',
  owner?: string,
  pageSize = 25,
  includePreview = false,
) {
  const date = today();
  const { total, rows, workload, preview, times } = await db.$transaction(
    async (tx) => {
      const timed = await supportsAppointments(tx);
      const [result] = await tx.$queryRaw<{ total: number; ids: string[] }[]>(
        queuePage(actorId, filter, q, order, owner, date, page, pageSize, timed),
      );
      const ids = result?.ids ?? [];
      const pageRows = await tx.opportunity.findMany({
        where: { id: { in: ids } },
        include: { ...summaryRelations, vehicle: { select: stockFields } },
      });
      const rows = pageRows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      const workload = q
        ? undefined
        : (
            await tx.$queryRaw<OpportunityWorkload[]>`
   SELECT count(*)::int AS "open",
      count(*) FILTER (WHERE o."needsReply")::int AS "reply",
      count(*) FILTER (WHERE u."id" IS NULL OR u."deactivatedAt" IS NOT NULL)::int AS "unassigned",
      count(*) FILTER (WHERE t."status" <> 'DONE' AND t."dueDate" < ${date})::int AS "late"
    FROM "Opportunity" o
    LEFT JOIN "User" u ON u."id" = o."ownerId"
    LEFT JOIN "Task" t ON t."id" = o."taskId"
    WHERE o."state" = 'OPEN'
   `
          )[0];
      const preview = includePreview && rows[0] ? await firstRequest(tx, rows[0].id) : undefined;
      const times = await appointmentTimes(
        tx,
        rows.flatMap(({ nextTask: t }) => (t?.dueDate && visibleTask(t, actorId) ? [t.id] : [])),
        timed,
      );
      return { total: result?.total ?? 0, rows, workload, preview, times };
    },
    { isolationLevel: 'RepeatableRead' },
  );
  const photos = await photosFor(rows);
  return {
    ...(preview && { preview }),
    items: rows.map((row) => ({
      ...summary(row, date, actorId, row.nextTask ? times.get(row.nextTask.id) : undefined),
      stock: stockInfo(row.vehicle, photos),
    })),
    total,
    page,
    pageSize,
    workload,
  };
}
export async function opportunityDetail(
  db: PrismaClient,
  id: string,
  actorId: string,
  history: OpportunityHistoryQuery = {},
  inbox?: ResendInbox,
) {
  const row = await db.opportunity.findUnique({
    where: { id },
    include: {
      ...summaryRelations,
      events: phoneSelection,
      customer: { select: { id: true, name: true, phone: true } },
      threads: {
        where: { inboxId: inbox?.config.id ?? '' },
        orderBy: [{ lastActivity: 'desc' }, { id: 'asc' }],
        select: { id: true, subject: true, lastActivity: true },
      },
      vehicle: { select: stockFields },
    },
  });
  if (!row) throw new OpportunityError(404, 'Oportunidade indisponível.');
  const contactPhone = intakePhone(row.origin, row.events);
  const { antes: before, mensagem: focus, vista: view, conversa: threadRef } = history;
  if (threadRef && (view !== 'conversa' || !row.threads.some((thread) => thread.id === threadRef)))
    throw new OpportunityError(404, 'A conversa não pertence a este pedido.');
  const pending =
    row.needsReply && row.state === 'OPEN' && inbox && view !== 'atividade'
      ? await outstandingMessages(db, id)
      : [];
  const pendingTarget = pending.find((entry) => !threadRef || entry.threadRef === threadRef);
  const historyScope: Prisma.OpportunityEventWhereInput = {
    opportunityId: id,
    ...(threadRef && { threadRef }),
    ...(view && { kind: { [view === 'conversa' ? 'in' : 'notIn']: [...correspondenceKinds] } }),
  };
  const anchor = focus ?? before;
  const cursor =
    anchor &&
    (await db.opportunityEvent.findFirst({
      where: { ...historyScope, id: anchor },
      select: { id: true, createdAt: true },
    }));
  if (anchor && !cursor)
    throw new OpportunityError(404, 'A página do histórico já não está disponível.');
  const [
    log,
    suggestedCustomerId,
    latestReceived,
    stageEvents,
    configuredStages,
    candidates,
    related,
  ] = await Promise.all([
    db.opportunityEvent.findMany({
      where: {
        ...historyScope,
        ...(cursor && {
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: focus ? { lte: cursor.id } : { lt: cursor.id } },
          ],
        }),
      },
      take: 31,
      orderBy: newestFirst,
      select: {
        id: true,
        actor: person,
        senderName: true,
        kind: true,
        subject: true,
        body: true,
        source: true,
        emailStatus: true,
        createdAt: true,
        replyTo: { select: messageReference },
        emailAttachments: true,
        inboxId: true,
        messageId: true,
        thread: { select: { id: true, inboxId: true, opportunityId: true, threadId: true } },
      },
    }),
    row.state === 'OPEN' && row.vehicle && row.buyerEmail
      ? uniqueCustomerForEmail(db, row.buyerEmail)
      : null,
    db.opportunityEvent.findFirst({
      where: {
        opportunityId: id,
        ...(pendingTarget
          ? { id: pendingTarget.id }
          : threadRef
            ? { threadRef, kind: { in: ['INBOUND_EMAIL', 'OUTBOUND_EMAIL'] } }
            : { kind: { in: ['WEB', 'INBOUND_EMAIL'] } }),
      },
      orderBy: newestFirst,
      select: messageReference,
    }),
    db.opportunityEvent.findMany({
      where: { opportunityId: id, kind: 'STAGE' },
      distinct: ['source', 'subject'],
      select: { source: true, subject: true },
    }),
    stages(db),
    !row.customerId && row.buyerEmail && row.state === 'OPEN'
      ? db.customer.findMany({
          where: { email: { equals: row.buyerEmail, mode: 'insensitive' } },
          select: { id: true, name: true, phone: true, email: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          take: 20,
        })
      : [],
    row.customerId || row.buyerEmail
      ? db.opportunity.findMany({
          where: {
            id: { not: id },
            ...(row.customerId ? { customerId: row.customerId } : { buyerEmail: row.buyerEmail }),
          },
          select: {
            id: true,
            lastActivity: true,
            subject: true,
            vehicleLabel: true,
            state: true,
            sale: { select: { cancelledAt: true } },
          },
          orderBy: [{ lastActivity: 'desc' }, { id: 'desc' }],
          take: 5,
        })
      : [],
  ]);
  const mail = await visibleMail(log.slice(0, 30), id, row.buyerEmail, inbox);
  const stageIds = new Set(configuredStages.map((stage) => stage.id));
  const stageByName = new Map(configuredStages.map((stage) => [stage.name, stage.id]));
  const reached = new Set([row.stageId]);
  const earlierNames = new Set<string>();
  for (const event of stageEvents) {
    if (event.source?.startsWith('stage:')) {
      const [from, to] = event.source.slice('stage:'.length).split('|');
      if (from && stageIds.has(from)) reached.add(from);
      if (to && stageIds.has(to)) reached.add(to);
      else if (event.subject) earlierNames.add(event.subject);
    } else if (event.subject) {
      const idByName = stageByName.get(event.subject);
      if (idByName) reached.add(idByName);
      else earlierNames.add(event.subject);
    }
  }
  const task = row.nextTask;
  const dueTime =
    task?.dueDate && visibleTask(task, actorId)
      ? (await appointmentTimes(db, [task.id])).get(task.id)
      : undefined;
  const buyerName = row.buyerName;
  function reference(entry: typeof latestReceived) {
    if (!entry || entry.opportunityId !== id) return null;
    return {
      id: entry.id,
      name:
        entry.actor?.name ??
        entry.senderName ??
        (entry.kind === 'OUTBOUND_EMAIL' ? 'Equipa do stand' : buyerName),
      subject: entry.subject,
      createdAt: entry.createdAt,
    };
  }
  return {
    ...summary(row, today(), actorId, dueTime),
    buyerEmail: row.buyerEmail,
    ...(contactPhone && { contactPhone }),
    revision: row.revision,
    vehicle: row.vehicle ? { id: row.vehicle.id, status: row.vehicle.status } : null,
    stock: stockInfo(row.vehicle, await photosFor([row])),
    suggestedCustomerId: contactPhone
      ? row.customer && row.vehicle && phoneKey(row.customer.phone) === phoneKey(contactPhone)
        ? row.customer.id
        : null
      : row.customerId && row.customerId !== suggestedCustomerId
        ? null
        : suggestedCustomerId,
    customer: row.customer,
    customers:
      contactPhone && row.state === 'OPEN' && !row.customerId
        ? await phoneCustomers(db, contactPhone)
        : candidates
            .filter((c) => c.email && buyerAddress(c.email) === row.buyerEmail)
            .map(({ id, name, phone }) => ({ id, name, phone })),
    related: related.map(({ sale, ...other }) => ({
      ...other,
      state: other.state === 'WON' && (!sale || sale.cancelledAt) ? 'VOID' : other.state,
    })),
    threads: row.threads.map((thread) => ({
      ...thread,
      needsReply: pending.some((entry) => entry.threadRef === thread.id),
    })),
    threadCount: row.threads.length,
    stageProgress: {
      reachedIds: configuredStages
        .filter((stage) => reached.has(stage.id))
        .map((stage) => stage.id),
      earlierNames: [...earlierNames],
    },
    nextTask:
      task &&
      (visibleTask(task, actorId)
        ? {
            id: task.id,
            title: task.title,
            status: task.status,
            dueDate: task.dueDate,
            ...(dueTime && { dueTime }),
            assignee: task.assignee,
            editable: true,
            version: task.boardVersion,
          }
        : {
            title: 'Seguimento com a equipa',
            status: task.status === 'DONE' ? 'DONE' : 'TODO',
            dueDate: null,
            assignee: task.assignee,
            editable: false,
          }),
    sale: row.sale,
    events: log
      .slice(0, 30)
      .reverse()
      .map(
        ({
          emailAttachments,
          thread: _thread,
          inboxId: _inbox,
          messageId: _message,
          ...entry
        }) => ({
          ...entry,
          // A task event is a historical snapshot without a stable task ID.
          // Keep the action and author, but do not expose another user's
          // title or deadline through a previous activity page.
          ...(entry.kind === 'TASK' && entry.actor?.id !== actorId
            ? { subject: 'Seguimento registado', source: null, body: null }
            : {}),
          replyTo: reference(entry.replyTo),
          attachments: Array.isArray(emailAttachments)
            ? emailAttachments.flatMap((file) => {
                const parsed = opportunityAttachmentInfo.safeParse(file);
                return parsed.success ? [parsed.data] : [];
              })
            : [],
          emailStatus:
            entry.emailStatus === 'PENDING' && Date.now() - entry.createdAt.getTime() > 60_000
              ? ('UNCERTAIN' as const)
              : entry.emailStatus,
          ...mail.get(entry.id),
        }),
      ),
    historyBefore: log.length > 30 ? log[29]!.id : null,
    latestReceived: reference(latestReceived),
  };
}

export async function lockOpportunity(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Opportunity" WHERE "id"=${id} FOR UPDATE`;
  const item = await tx.opportunity.findUnique({ where: { id } });
  if (!item) throw new OpportunityError(404, 'Oportunidade indisponível.');
  return item;
}

export function requireOpen(item: Opportunity, revision?: number) {
  if (item.state !== 'OPEN') throw new OpportunityError(409, 'Esta oportunidade já foi encerrada.');
  if (revision !== undefined && item.revision !== revision)
    throw new OpportunityError(
      409,
      'A oportunidade foi alterada entretanto. Atualize e tente novamente.',
    );
}

// Internal notes, assignments and pipeline changes aren't customer contact.
// Older threads can be linked later, but must never wind the contact date back.
export async function registerCustomerContact(
  tx: Prisma.TransactionClient,
  customerId: string | null,
  at: Date | null,
) {
  if (!customerId || !at) return;
  await tx.customer.updateMany({
    where: { id: customerId, OR: [{ lastContactDate: null }, { lastContactDate: { lt: at } }] },
    data: { lastContactDate: at },
  });
}

async function lockActiveUser(tx: Prisma.TransactionClient, id: string) {
  const [user] = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT "id", "name" FROM "User" WHERE "id"=${id} AND "deactivatedAt" IS NULL FOR SHARE`;
  if (!user) throw new OpportunityError(409, 'Escolha um responsável ativo.');
  return user;
}

export async function changeOpportunity(
  db: PrismaClient,
  id: string,
  change: OpportunityAction,
  actor: Actor,
) {
  return db.$transaction(async (tx) => {
    // Keep the vehicle before the opportunity, as in sales. Task deletion can
    // clear the opportunity's task reference while already holding the board lock.
    if (change.action === 'task' || change.action === 'follow-up') {
      const current = await tx.opportunity.findUnique({
        where: { id },
        select: { vehicleId: true },
      });
      if (current?.vehicleId)
        await tx.$queryRaw`SELECT "id" FROM "Vehicle" WHERE "id"=${current.vehicleId} FOR KEY SHARE`;
      await lockTaskBoard(tx);
    }
    const vehicle =
      change.action === 'vehicle'
        ? (
            await tx.$queryRaw<{ id: string; brand: string; model: string }[]>`
          SELECT "id", "brand", "model" FROM "Vehicle" WHERE "id"=${change.vehicleId}
            AND "status" IN ('AVAILABLE', 'RESERVED', 'DOCS_PENDING') FOR UPDATE`
          )[0]
        : null;
    const item = await lockOpportunity(tx, id);
    requireOpen(item, change.revision);
    const data: Prisma.OpportunityUncheckedUpdateInput = {
      revision: { increment: 1 },
      lastActivity: new Date(),
    };
    const entry: Prisma.OpportunityEventUncheckedCreateInput = {
      opportunityId: id,
      actorId: actor.actorId,
      kind: 'CONTACT',
    };
    switch (change.action) {
      case 'customer':
      case 'create-customer': {
        if (change.action === 'customer' && !change.customerId) {
          if (!item.customerId) return;
          entry.kind = 'CUSTOMER';
          entry.subject = 'Ligação ao cliente removida';
          data.customerId = null;
          break;
        }
        if (item.customerId)
          throw new OpportunityError(409, 'Já existe um cliente associado a esta oportunidade.');
        const phone = await storedPhone(tx, item);
        if (!item.buyerEmail && !phone)
          throw new OpportunityError(409, 'Não foi possível confirmar o contacto do cliente.');
        const latest = await tx.opportunityEvent.findFirst({
          where: {
            opportunityId: id,
            OR: [
              { kind: { in: ['WEB', 'INBOUND_EMAIL', 'CONTACT'] } },
              { kind: 'OUTBOUND_EMAIL', emailStatus: { in: ['ACCEPTED', 'DELIVERED'] } },
            ],
          },
          select: { createdAt: true },
          orderBy: newestFirst,
        });
        let customer;
        if (change.action === 'create-customer') {
          // Preserve the email gate for correspondence. A manual contact
          // instead requires the recorded number and a new, validated NIF.
          const identity = phone ? 'tel:' + phoneKey(phone) : item.buyerEmail!;
          await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${identity}, 0))`;
          if (phone && phoneKey(phone) !== phoneKey(change.customer.phone))
            throw new OpportunityError(409, 'Confirme o telefone registado no pedido.', 'phone');
          const exists = await tx.customer.findFirst({
            where: {
              OR: [
                ...(item.buyerEmail
                  ? [{ email: { equals: item.buyerEmail, mode: 'insensitive' as const } }]
                  : []),
                { nif: change.customer.nif },
              ],
            },
            select: { id: true },
          });
          if (exists || (phone && (await phoneCustomers(tx, phone)).length))
            throw new OpportunityError(
              409,
              phone
                ? 'Já existe uma ficha com este telefone ou NIF. Reveja os clientes antes de criar outra.'
                : 'Já existe uma ficha com este email ou NIF. Reveja os clientes antes de criar outra.',
            );
          customer = await tx.customer.create({
            data: {
              ...change.customer,
              email: item.buyerEmail,
              lastContactDate: latest?.createdAt,
            },
          });
          await emitActivity(tx, {
            actorId: actor.actorId,
            type: 'CUSTOMER_ADDED',
            entityType: 'customer',
            entityId: customer.id,
            message: 'Cliente adicionado: ' + customer.name,
          });
        } else {
          customer = await tx.customer.findUnique({ where: { id: change.customerId! } });
          if (
            !customer ||
            (phone
              ? phoneKey(customer.phone) !== phoneKey(phone)
              : !customer.email || buyerAddress(customer.email) !== item.buyerEmail)
          )
            throw new OpportunityError(
              409,
              phone
                ? 'Confirme o telefone do cliente antes de associar.'
                : 'Confirme o endereço do cliente antes de associar.',
            );
          await registerCustomerContact(tx, customer.id, latest?.createdAt ?? null);
        }
        data.customerId = customer.id;
        entry.kind = 'CUSTOMER';
        entry.subject = 'Cliente associado · ' + customer.name;
        entry.source = customer.id;
        break;
      }
      case 'claim':
      case 'owner': {
        if (change.action === 'claim' && item.ownerId && item.ownerId !== actor.actorId) {
          const owner = await tx.user.findUnique({
            where: { id: item.ownerId },
            select: { deactivatedAt: true },
          });
          if (owner && !owner.deactivatedAt)
            throw new OpportunityError(409, 'Esta oportunidade já tem responsável.');
        }
        const ownerId = change.action === 'claim' ? actor.actorId : change.ownerId;
        if (item.ownerId === ownerId) return;
        const owner = ownerId ? await lockActiveUser(tx, ownerId) : null;
        data.ownerId = ownerId;
        entry.kind = 'OWNER';
        entry.subject = owner ? 'Responsável: ' + owner.name : 'Responsável removido';
        break;
      }
      case 'stage': {
        if (item.stageId === change.stageId) return;
        const stage = await tx.opportunityStage.findUnique({ where: { id: change.stageId } });
        if (!stage) throw new OpportunityError(409, 'Escolha uma etapa disponível.');
        data.stageId = stage.id;
        entry.kind = 'STAGE';
        entry.subject = stage.name;
        entry.source = `stage:${item.stageId}|${stage.id}`;
        break;
      }
      case 'note': {
        entry.kind = 'NOTE';
        entry.subject = 'Nota interna';
        entry.body = change.body;
        // Internal notes should not reset the waiting time on an unanswered enquiry.
        delete data.lastActivity;
        break;
      }
      case 'contact': {
        await registerCustomerContact(tx, item.customerId, new Date());
        data.needsReply = false;
        entry.subject = change.channel;
        entry.body = change.body;
        break;
      }
      case 'follow-up': {
        const task =
          item.taskId === change.taskId
            ? await tx.task.findUnique({ where: { id: change.taskId } })
            : null;
        if (
          !task ||
          !visibleTask(task, actor.actorId) ||
          task.status === 'DONE' ||
          task.boardVersion !== change.version
        )
          throw new OpportunityError(
            409,
            'O seguimento mudou. Atualize o pedido antes de continuar.',
          );
        entry.kind = 'TASK';
        if (change.operation === 'complete') {
          const result = await applyTaskStatus(
            tx,
            task,
            'DONE',
            actor,
            await appendTaskPosition(tx, 'DONE'),
          );
          // Recurrence already moved the link and advanced the opportunity revision.
          if (result.spawnedTaskId) delete data.revision;
          entry.subject = 'Concluído · ' + task.title;
        } else {
          const deadline = change.deadline ? new Date(change.deadline + 'T00:00:00Z') : null;
          if (
            !deadline ||
            deadline < today() ||
            (task.dueDate && deadline <= task.dueDate) ||
            (task.startDate && deadline < task.startDate)
          )
            throw new OpportunityError(
              400,
              'Escolha uma data posterior ao prazo atual e igual ou posterior a hoje.',
            );
          const shift = task.dueDate ? deadline.getTime() - task.dueDate.getTime() : 0;
          await tx.task.update({
            where: { id: task.id },
            data: {
              dueDate: deadline,
              boardVersion: { increment: 1 },
              ...(task.reminderDate && shift
                ? { reminderDate: new Date(task.reminderDate.getTime() + shift) }
                : {}),
            },
          });
          await emitActivity(tx, {
            actorId: actor.actorId,
            type: 'TASK_STATUS_CHANGED',
            entityType: 'task',
            entityId: task.id,
            message: 'Seguimento adiado: ' + task.title,
          });
          entry.subject = 'Adiado · ' + task.title;
          entry.source = change.deadline;
        }
        break;
      }
      case 'task': {
        const existing = item.taskId && (await tx.task.findUnique({ where: { id: item.taskId } }));
        if (existing && existing.status !== 'DONE')
          throw new OpportunityError(409, 'Já existe uma tarefa de seguimento em aberto.');
        if (change.assigneeId && !(await activeAssignee(tx, change.assigneeId)))
          throw new OpportunityError(409, 'Escolha um responsável ativo.', 'assigneeId');
        const task = await insertTask(tx, change, actor, item.vehicleId ?? undefined);
        data.taskId = task.id;
        entry.kind = 'TASK';
        entry.subject = task.title;
        entry.source = change.dueDate?.toISOString().slice(0, 10);
        break;
      }
      case 'lost': {
        data.state = 'LOST';
        data.closedAt = new Date();
        data.needsReply = false;
        entry.kind = 'LOST';
        entry.body = change.body;
        break;
      }
      case 'vehicle': {
        if (item.vehicleId === change.vehicleId) return;
        if (item.vehicleId || !vehicle)
          throw new OpportunityError(409, 'A viatura não está disponível para associar.');
        // Linking a general enquiry must never merge two existing histories.
        const existing =
          item.buyerEmail &&
          (await tx.opportunity.findFirst({
            where: { state: 'OPEN', vehicleId: vehicle.id, buyerEmail: item.buyerEmail },
            select: { id: true },
          }));
        if (existing)
          throw new OpportunityError(
            409,
            'Já existe uma oportunidade aberta deste comprador para esta viatura.',
          );
        data.vehicleId = vehicle.id;
        data.vehicleLabel = [vehicle.brand, vehicle.model].join(' ');
        entry.kind = 'VEHICLE';
        entry.subject = data.vehicleLabel;
        break;
      }
    }
    await tx.opportunity.update({ where: { id }, data });
    await tx.opportunityEvent.create({ data: entry });
  });
}

export async function recordOpportunitySale(
  tx: Prisma.TransactionClient,
  opportunityId: string,
  vehicleId: string,
  saleId: string,
  actorId: string,
  customerId: string,
  customerEmail: string | null,
) {
  const item = await lockOpportunity(tx, opportunityId);
  if (item.state !== 'OPEN' || item.saleId)
    throw new OpportunityError(
      409,
      'A oportunidade já foi encerrada. Reveja a ligação antes de guardar.',
      'opportunityId',
    );
  if (item.vehicleId !== vehicleId)
    throw new OpportunityError(409, 'A oportunidade pertence a outra viatura.', 'opportunityId');
  if (intakeOrigin(item.origin)) {
    const phone = await storedPhone(tx, item);
    const buyer =
      item.customerId === customerId &&
      (await tx.customer.findUnique({ where: { id: customerId }, select: { phone: true } }));
    if (item.buyerEmail || !phone || !buyer || phoneKey(phone) !== phoneKey(buyer.phone))
      throw new OpportunityError(
        409,
        'O telefone e a ficha do comprador devem corresponder ao pedido selecionado.',
        'opportunityId',
      );
  } else if (
    !item.buyerEmail ||
    (item.customerId && item.customerId !== customerId) ||
    !customerEmail ||
    buyerAddress(customerEmail) !== item.buyerEmail ||
    (await uniqueCustomerForEmail(tx, item.buyerEmail)) !== customerId
  )
    throw new OpportunityError(
      409,
      'Não foi possível confirmar o comprador desta oportunidade. Reveja a ligação ou registe a venda sem oportunidade.',
      'opportunityId',
    );
  await tx.opportunity.update({
    where: { id: item.id },
    data: {
      state: 'WON',
      customerId,
      saleId,
      needsReply: false,
      closedAt: new Date(),
      lastActivity: new Date(),
      revision: { increment: 1 },
    },
  });
  await tx.opportunityEvent.create({
    data: { opportunityId: item.id, actorId, kind: 'WON' },
  });
}

export async function opportunityOptions(db: PrismaClient) {
  const [users, items] = await Promise.all([activeUsers(db), stages(db)]);
  return { users, stages: items };
}

export async function readOpportunityRouting(db: PrismaClient) {
  const [row, options] = await Promise.all([
    db.opportunityRouting.findUniqueOrThrow({ where: { id: 'team' } }),
    opportunityOptions(db),
  ]);
  const { mode, sellers, paused, revision } = row;
  return { mode, sellers, paused, revision, ...options };
}

export async function updateOpportunityRouting(
  db: PrismaClient,
  settings: OpportunityRoutingChange,
) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "OpportunityRouting" WHERE "id"='team' FOR UPDATE`;
    const current = await tx.opportunityRouting.findUniqueOrThrow({ where: { id: 'team' } });
    if (current.revision !== settings.revision)
      throw new OpportunityError(
        409,
        'As definições mudaram entretanto. Atualize antes de guardar.',
      );
    const existing = await stages(tx);
    if (settings.stages.some(({ id }) => id && !existing.some((stage) => stage.id === id)))
      throw new OpportunityError(409, 'Uma das etapas já não está disponível.');
    const removed = existing.filter((stage) => !settings.stages.some(({ id }) => id === stage.id));
    if (
      removed.length &&
      (await tx.opportunity.count({ where: { stageId: { in: removed.map(({ id }) => id) } } }))
    )
      throw new OpportunityError(
        409,
        'Mova as oportunidades da etapa que pretende remover. As etapas usadas no histórico podem ser renomeadas.',
      );
    const sellers = settings.mode === 'manual' ? [] : settings.sellers;
    for (const id of [...sellers].sort()) await lockActiveUser(tx, id);
    await tx.opportunityRouting.update({
      where: { id: 'team' },
      data: {
        mode: settings.mode,
        sellers,
        paused: settings.paused.filter((id) => sellers.includes(id)),
        revision: { increment: 1 },
        lastSellerId: settings.mode === current.mode ? current.lastSellerId : null,
      },
    });
    for (const [position, stage] of settings.stages.entries()) {
      if (stage.id)
        await tx.opportunityStage.update({
          where: { id: stage.id },
          data: { name: stage.name, position },
        });
      else await tx.opportunityStage.create({ data: { name: stage.name, position } });
    }
    if (removed.length)
      await tx.opportunityStage.deleteMany({ where: { id: { in: removed.map(({ id }) => id) } } });
  });
}
