import type { Opportunity, Prisma, PrismaClient } from '@prisma/client';
import type {
  OpportunityAction,
  OpportunityFilter,
  OpportunityHistoryQuery,
  OpportunityRoutingChange,
} from '@anm/types';
import { opportunityAttachmentInfo } from '@anm/types';
import { buyerAddress } from './opportunityIntake.js';
import { insertTask } from './taskService.js';
import { lockTaskBoard } from './taskBoardOrder.js';
import { activeAssignee } from './userLifecycle.js';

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
    db.customer.findUnique({ where: { id: customerId }, select: { email: true } }),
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
  if (!customer?.email || !vehicle) return [];
  const email = buyerAddress(customer.email);
  if ((await uniqueCustomerForEmail(db, email)) !== customerId) return [];
  const matches = await db.opportunity.findMany({
    where: { vehicleId, buyerEmail: email, state: 'OPEN', saleId: null },
    orderBy: [{ lastActivity: 'desc' }, { id: 'asc' }],
    select: {
      id: true, subject: true, stage: person, lastActivity: true,
      events: { where: { kind: 'WEB' }, take: 1, select: { id: true } },
    },
  });
  return matches.map(({ events, ...match }) => ({ ...match, websiteEnquiry: events.length > 0 }));
}
const today = () =>
  new Date(
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Lisbon',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format() + 'T00:00:00Z',
  );

function summary(
  row: Prisma.OpportunityGetPayload<{ include: typeof summaryRelations }>,
  date: Date,
) {
  return {
    id: row.id,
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
    overdue: Boolean(
      row.state === 'OPEN' &&
      row.nextTask?.status !== 'DONE' &&
      row.nextTask?.dueDate &&
      row.nextTask.dueDate < date,
    ),
  };
}

export async function listOpportunities(
  db: PrismaClient,
  actorId: string,
  filter: OpportunityFilter,
  page: number,
) {
  const date = today();
  const where: Prisma.OpportunityWhereInput =
    filter === 'encerradas' ? { state: { not: 'OPEN' } } : { state: 'OPEN' };
  if (filter === 'minhas') where.ownerId = actorId;
  if (filter === 'sem-responsavel')
    where.OR = [{ ownerId: null }, { owner: { deactivatedAt: { not: null } } }];
  if (filter === 'atrasadas') where.nextTask = { dueDate: { lt: date }, status: { not: 'DONE' } };
  const pageSize = 25;
  const [total, rows] = await db.$transaction(
    [
      db.opportunity.count({ where }),
      db.opportunity.findMany({
        where,
        include: summaryRelations,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ needsReply: 'desc' }, { lastActivity: 'desc' }, { id: 'desc' }],
      }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  return { items: rows.map((row) => summary(row, date)), pageSize, page, total };
}

export async function opportunityDetail(
  db: PrismaClient,
  id: string,
  actorId: string,
  history: OpportunityHistoryQuery = {},
) {
  const row = await db.opportunity.findUnique({
    where: { id },
    include: {
      ...summaryRelations,
      vehicle: { select: { id: true, status: true } },
    },
  });
  if (!row) throw new OpportunityError(404, 'Oportunidade indisponível.');
  const { antes: before, mensagem: focus, vista: view } = history;
  const historyScope: Prisma.OpportunityEventWhereInput = {
    opportunityId: id,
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
  const [log, suggestedCustomerId, latestReceived, stageEvents, configuredStages] =
    await Promise.all([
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
        },
      }),
      row.state === 'OPEN' && row.vehicle && row.buyerEmail
        ? uniqueCustomerForEmail(db, row.buyerEmail)
        : null,
      db.opportunityEvent.findFirst({
        where: { opportunityId: id, kind: { in: ['WEB', 'INBOUND_EMAIL'] } },
        orderBy: newestFirst,
        select: messageReference,
      }),
      db.opportunityEvent.findMany({
        where: { opportunityId: id, kind: 'STAGE' },
        distinct: ['source', 'subject'],
        select: { source: true, subject: true },
      }),
      stages(db),
    ]);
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
    ...summary(row, today()),
    buyerEmail: row.buyerEmail,
    revision: row.revision,
    vehicle: row.vehicle,
    suggestedCustomerId,
    stageProgress: { reachedIds: [...reached], earlierNames: [...earlierNames] },
    nextTask: task && {
      id: task.id,
      title: task.title,
      status: task.status,
      dueDate: task.dueDate,
      assignee: task.assignee,
      editable: !task.assigneeId || task.assigneeId === actorId,
    },
    sale: row.sale,
    events: log
      .slice(0, 30)
      .reverse()
      .map(({ emailAttachments, ...entry }) => ({
        ...entry,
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
      })),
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
    if (change.action === 'task') {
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
      case 'contact': {
        data.needsReply = false;
        entry.subject = change.channel;
        entry.body = change.body;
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
  if (
    !item.buyerEmail ||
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
