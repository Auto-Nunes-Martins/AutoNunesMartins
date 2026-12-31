import { createHash } from 'node:crypto';
import type { OpportunityThread, Prisma, PrismaClient } from '@prisma/client';
import {
  lockOpportunity,
  OpportunityError,
  registerCustomerContact,
} from '../opportunityService.js';
import { addressOf, headerText, onlyRecipient, type ResendMessage } from './resend.js';
import { refreshReplyFlag } from './pending.js';

type Tx = Prisma.TransactionClient;

export async function lockThread(tx: Tx, inboxId: string, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "OpportunityThread"
    WHERE "id"=${id} AND "inboxId"=${inboxId} FOR UPDATE`;
  const row = await tx.opportunityThread.findFirst({ where: { id, inboxId } });
  if (!row) throw new OpportunityError(404, 'Conversa indisponível.');
  return row;
}

export async function resolveNotice(tx: Tx, ref: string) {
  await tx.activityLog.updateMany({
    where: { type: 'CONTACT_REQUEST_RECEIVED', entityType: 'inbox', entityId: ref },
    data: { metadata: { resolved: true } },
  });
}

async function notify(tx: Tx, row: OpportunityThread, message: ResendMessage) {
  // One actionable alert per thread. Resolving a bell notice never removes mail.
  await resolveNotice(tx, row.id);
  const digest = createHash('sha256')
    .update(row.id + '/' + message.id)
    .digest('hex');
  const name = addressOf(message.from)?.name ?? row.name;
  await tx.activityLog.create({
    data: {
      id: 'contact:' + digest,
      entityType: 'inbox',
      entityId: row.id,
      type: 'CONTACT_REQUEST_RECEIVED',
      message: 'Email recebido de ' + name,
      metadata: {
        name,
        subject: headerText(message.subject) || row.subject,
        inboxThreadId: row.id,
        ...(row.opportunityId && { opportunityId: row.opportunityId }),
      },
    },
  });
}

function outboundIdentity(messages: ResendMessage[]): Prisma.OpportunityEventWhereInput[] {
  const sent = messages.filter((m) => m.direction === 'outbound');
  return [
    { providerId: { in: sent.map((m) => m.id) } },
    { internetId: { in: sent.flatMap((m) => (m.message_id ? [m.message_id] : [])) } },
  ];
}

// Only an exact outbound message id can establish a *new* automatic association.
// An identical address, name or subject is never enough, even with one open lead.
async function sentOpportunity(tx: Tx, inboxId: string, messages: ResendMessage[]) {
  if (!messages.some((m) => m.direction === 'outbound')) return null;
  const matches = await tx.opportunityEvent.findMany({
    where: { inboxId, kind: 'OUTBOUND_EMAIL', threadRef: null, OR: outboundIdentity(messages) },
    select: {
      opportunityId: true,
      opportunity: { select: { buyerEmail: true } },
      providerId: true,
      internetId: true,
    },
  });
  const targets = new Set(
    matches.flatMap((entry) => {
      const email = entry.opportunity.buyerEmail;
      return email &&
        messages.some(
          (m) =>
            m.direction === 'outbound' &&
            (m.id === entry.providerId || (m.message_id && m.message_id === entry.internetId)) &&
            onlyRecipient(m.to, email),
        )
        ? [entry.opportunityId]
        : [];
    }),
  );
  return targets.size === 1 ? [...targets][0]! : null;
}

// A message index is enough for pagination, status and chronological ordering.
// No body, HTML, headers carrying addresses or attachment URLs enter the log.
export async function indexMessages(tx: Tx, thread: OpportunityThread, messages: ResendMessage[]) {
  const opportunityId = thread.opportunityId;
  if (!opportunityId) return;
  const item = await lockOpportunity(tx, opportunityId);
  const saved = await tx.opportunityEvent.findMany({
    where: {
      opportunityId,
      inboxId: thread.inboxId,
      OR: [{ threadRef: thread.id }, { threadRef: null, kind: 'OUTBOUND_EMAIL' }],
    },
    select: {
      id: true,
      messageId: true,
      providerId: true,
      internetId: true,
      kind: true,
      emailStatus: true,
      createdAt: true,
    },
  });
  const indexed = new Set(saved.flatMap((entry) => (entry.messageId ? [entry.messageId] : [])));
  const additions: Prisma.OpportunityEventCreateManyInput[] = [];
  for (const msg of messages) {
    if (indexed.has(msg.id)) continue;
    const inbound = msg.direction === 'inbound';
    if (!inbound) {
      if (!item.buyerEmail || !onlyRecipient(msg.to, item.buyerEmail)) continue;
      const sent = saved.find(
        (e) =>
          e.kind === 'OUTBOUND_EMAIL' &&
          (e.providerId === msg.id || (msg.message_id && e.internetId === msg.message_id)),
      );
      if (sent) {
        await tx.opportunityEvent.update({
          where: { id: sent.id },
          data: { threadRef: thread.id, messageId: msg.id },
        });
        continue;
      }
      // The reply may have reached Resend before the send acknowledgement has
      // reached this transaction. Reconcile on the next pass instead of duplicating.
      if (
        saved.some(
          (e) =>
            e.kind === 'OUTBOUND_EMAIL' &&
            !e.messageId &&
            (e.emailStatus === 'PENDING' ||
              (!!e.providerId &&
                !e.internetId &&
                ['ACCEPTED', 'DELIVERED'].includes(e.emailStatus ?? ''))) &&
            Date.now() - e.createdAt.getTime() < 60000,
        )
      )
        throw new OpportunityError(409, 'Envio em curso. Aguarde a confirmação.');
    }
    additions.push({
      opportunityId,
      inboxId: thread.inboxId,
      threadRef: thread.id,
      messageId: msg.id,
      kind: inbound ? 'INBOUND_EMAIL' : 'OUTBOUND_EMAIL',
      senderName: inbound ? (addressOf(msg.from)?.name ?? 'Remetente desconhecido') : null,
      subject: headerText(msg.subject) || thread.subject,
      createdAt: new Date(msg.received_at),
      emailStatus: inbound ? null : 'ACCEPTED',
    });
  }
  if (!additions.length) return;
  await tx.opportunityEvent.createMany({ data: additions });
  const lastExchange = [...messages]
    .reverse()
    .find((message) =>
      message.direction === 'inbound'
        ? addressOf(message.from)?.email === item.buyerEmail
        : !!item.buyerEmail && onlyRecipient(message.to, item.buyerEmail),
    );
  if (lastExchange)
    await registerCustomerContact(tx, item.customerId, new Date(lastExchange.received_at));
  const last = messages.at(-1)!;
  await tx.opportunity.update({
    where: { id: opportunityId },
    data: {
      lastActivity: new Date(Math.max(item.lastActivity.getTime(), Date.parse(last.received_at))),
      revision: { increment: 1 },
    },
  });
  if (item.state === 'OPEN') await refreshReplyFlag(tx, opportunityId);
}

export async function indexThread(
  db: PrismaClient,
  inboxId: string,
  threadId: string,
  messages: ResendMessage[],
) {
  const firstIn = messages.find((m) => m.direction === 'inbound');
  const latestIn = [...messages].reverse().find((m) => m.direction === 'inbound');
  const last = messages.at(-1)!;
  const sender = addressOf(firstIn?.from ?? messages[0]?.to[0]);
  const lastActivity = new Date(last.received_at);
  const values = {
    sender: sender?.email ?? '',
    name: sender?.name ?? 'Remetente desconhecido',
    subject: headerText(messages[0]?.subject) || '(Sem assunto)',
    messageCount: messages.length,
    lastActivity,
    hasFiles: messages.some((m) => m.attachments.length > 0),
    lastInboundId: latestIn?.id ?? null,
  };
  return db.$transaction(async (tx) => {
    const key = { inboxId_threadId: { inboxId, threadId } };
    const known = await tx.opportunityThread.findUnique({ where: key });
    const target = known?.opportunityId ?? (await sentOpportunity(tx, inboxId, messages));
    if (!firstIn && !target) return;
    if (!known) {
      // A targeted webhook can overlap a poll or another signed delivery.
      // Let the unique inbox/thread key select the winner before taking its lock.
      await tx.opportunityThread.createMany({
        data: [{ inboxId, threadId, ...values, lastInboundId: null }],
        skipDuplicates: true,
      });
    }
    const ref = known ?? (await tx.opportunityThread.findUniqueOrThrow({ where: key }));
    const row = await lockThread(tx, inboxId, ref.id);
    // A slower concurrent refresh must not rewind the thread after a new reply.
    if (
      row.lastActivity > lastActivity ||
      (row.lastActivity.getTime() === lastActivity.getTime() && row.messageCount > messages.length)
    )
      return;
    const changed =
      row.lastInboundId !== values.lastInboundId ||
      row.messageCount !== messages.length ||
      row.lastActivity.getTime() !== lastActivity.getTime();
    const linked = row.opportunityId ?? target;
    const updated = await tx.opportunityThread.update({
      where: { id: row.id },
      data: {
        ...values,
        opportunityId: linked,
        // An archive only covers mail already seen at the time of the decision.
        ...((linked ||
          (latestIn && last.direction === 'inbound' && latestIn.id !== row.lastInboundId)) && {
          archivedAt: null,
        }),
        ...((changed || linked !== row.opportunityId) && { revision: { increment: 1 } }),
      },
    });
    if (linked) await indexMessages(tx, updated, messages);
    if (
      latestIn &&
      last.direction === 'inbound' &&
      !updated.archivedAt &&
      row.lastInboundId !== latestIn.id
    )
      await notify(tx, updated, latestIn);
    else if (!row.opportunityId && linked) await resolveNotice(tx, row.id);
    return updated;
  });
}
