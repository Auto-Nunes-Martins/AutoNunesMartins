import type { OpportunityThread, Prisma, PrismaClient } from '@prisma/client';
import type { InboxDecision, InboxQuery } from '@anm/types';
import { initialAssignment } from '../opportunityIntake.js';
import { lockOpportunity, OpportunityError, requireOpen } from '../opportunityService.js';
import { headerText, letter, addressOf, type ResendInbox, type ResendMessage } from './resend.js';
import { indexMessages, lockThread, resolveNotice } from './indexThread.js';
import { mailboxStatus } from './sync.js';

function summary(row: OpportunityThread) {
  const { id, revision, name, sender, subject, messageCount, hasFiles, lastActivity, archivedAt } =
    row;
  return {
    id,
    revision,
    name,
    sender,
    subject,
    messageCount,
    hasFiles,
    lastActivity,
    archived: !!archivedAt,
  };
}

async function getThread(db: PrismaClient, client: ResendInbox, id: string) {
  const row = await db.opportunityThread.findFirst({ where: { id, inboxId: client.config.id } });
  if (!row) throw new OpportunityError(404, 'Conversa indisponível.');
  const suggestions =
    !row.opportunityId && row.sender
      ? await db.opportunity.findMany({
          where: { buyerEmail: row.sender, state: 'OPEN' },
          select: {
            id: true,
            buyerName: true,
            subject: true,
            vehicleLabel: true,
            lastActivity: true,
            owner: { select: { id: true, name: true, imageUrl: true } },
          },
          orderBy: [{ lastActivity: 'desc' }, { id: 'asc' }],
        })
      : [];
  const messages = row.opportunityId
    ? []
    : await client
        .within(8000)
        .messages(row.threadId)
        .catch(() => null);
  return {
    ...summary(row),
    opportunityId: row.opportunityId,
    suggestions,
    unavailable: !messages,
    messages: (messages ?? []).map((msg) => ({
      id: msg.id,
      threadRef: row.id,
      actor: null,
      senderName: addressOf(msg.from)?.name ?? row.name,
      kind: msg.direction === 'inbound' ? 'INBOUND_EMAIL' : 'OUTBOUND_EMAIL',
      subject: headerText(msg.subject),
      createdAt: msg.received_at,
      emailStatus: null,
      source: null,
      replyTo: null,
      ...letter(msg),
    })),
  };
}

export async function inboxPage(db: PrismaClient, client: ResendInbox, query: InboxQuery) {
  const { folder, thread, q } = query;
  const inboxId = client.config.id;
  const search = { contains: q, mode: 'insensitive' as const };
  const where: Prisma.OpportunityThreadWhereInput = {
    inboxId,
    opportunityId: null,
    archivedAt: folder === 'archived' ? { not: null } : null,
    ...(q && { OR: [{ name: search }, { subject: search }, { sender: search }] }),
  };
  const pageSize = 25;
  const [total, mailbox, selected] = await Promise.all([
    db.opportunityThread.count({ where }),
    mailboxStatus(db, inboxId),
    thread ? getThread(db, client, thread) : null,
  ]);
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / pageSize)));
  const items = await db.opportunityThread.findMany({
    where,
    orderBy: [{ lastActivity: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { items: items.map(summary), selected, total, page, pageSize, mailbox };
}

function checkDecision(row: OpportunityThread, decision: InboxDecision) {
  if (
    row.opportunityId ||
    row.revision !== decision.revision ||
    Boolean(row.archivedAt) !== (decision.action === 'restore')
  )
    throw new OpportunityError(409, 'A conversa mudou entretanto. Atualize antes de continuar.');
}

export async function decideThread(
  db: PrismaClient,
  client: ResendInbox,
  id: string,
  decision: InboxDecision,
  actorId: string,
) {
  const inboxId = client.config.id;
  const preview = await db.opportunityThread.findFirst({ where: { inboxId, id } });
  if (!preview) throw new OpportunityError(404, 'Conversa indisponível.');
  checkDecision(preview, decision);
  let messages: ResendMessage[] = [];
  if (decision.action === 'link' || decision.action === 'create') {
    messages = await client.within(10000).messages(preview.threadId);
    const first = messages.find((m) => m.direction === 'inbound');
    if (
      !preview.sender ||
      addressOf(first?.from)?.email !== preview.sender ||
      preview.sender.toLowerCase() === client.config.address.toLowerCase()
    )
      throw new OpportunityError(400, 'Não foi possível confirmar o endereço de contacto.');
    if (
      messages.length !== preview.messageCount ||
      (messages.at(-1)?.received_at &&
        Date.parse(messages.at(-1)!.received_at) !== preview.lastActivity.getTime())
    )
      throw new OpportunityError(409, 'Chegaram novas mensagens. Atualize antes de associar.');
  }
  return db.$transaction(async (tx) => {
    const row = await lockThread(tx, inboxId, id);
    checkDecision(row, decision);
    const update = { revision: { increment: 1 } };
    if (decision.action === 'archive' || decision.action === 'restore') {
      await tx.opportunityThread.update({
        where: { id },
        data: { ...update, archivedAt: decision.action === 'archive' ? new Date() : null },
      });
      await resolveNotice(tx, id);
      return { opportunityId: null };
    }
    let opportunityId: string;
    if (decision.action === 'create') {
      const { stage, ownerId } = await initialAssignment({
        query: (sql, values = []) => tx.$queryRawUnsafe(sql, ...values),
      });
      const created = await tx.opportunity.create({
        data: {
          buyerEmail: row.sender,
          buyerName: headerText(decision.name, 120),
          subject: headerText(decision.subject, 120),
          origin: 'EMAIL',
          ownerId,
          stageId: stage.id,
          needsReply: messages.at(-1)?.direction === 'inbound',
        },
      });
      opportunityId = created.id;
    } else {
      const item = await lockOpportunity(tx, decision.opportunityId);
      requireOpen(item);
      if (item.buyerEmail !== row.sender)
        throw new OpportunityError(
          409,
          'O endereço não corresponde ao contacto desta oportunidade.',
        );
      opportunityId = item.id;
    }
    const linked = await tx.opportunityThread.update({
      where: { id },
      data: { ...update, opportunityId },
    });
    await indexMessages(tx, linked, messages);
    await tx.opportunityEvent.create({
      data: { opportunityId, actorId, kind: 'THREAD', subject: row.subject, source: id },
    });
    await resolveNotice(tx, id);
    return { opportunityId };
  });
}
