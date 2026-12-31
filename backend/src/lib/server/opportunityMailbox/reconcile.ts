import type { PrismaClient } from '@prisma/client';
import { MailboxError, type ResendInbox } from './resend.js';
import { indexThread } from './indexThread.js';

export async function rememberSentReference(
  db: PrismaClient,
  client: ResendInbox,
  eventId: string,
  providerId: string,
  recipient: string,
) {
  const value = await client.sentReference(providerId, recipient).catch(() => null);
  if (!value) return null;
  await db.opportunityEvent.updateMany({
    where: { id: eventId, inboxId: client.config.id, providerId, internetId: null },
    data: { internetId: value },
  });
  return value;
}

// Sending returns a provider email id, not a thread id. Searching by address
// just narrows the candidates. Only exact message identity establishes a link.
export async function reconcileSent(
  db: PrismaClient,
  client: ResendInbox,
  eventId: string,
  providerId: string,
  recipient: string,
  threadId?: string,
  savedInternetId?: string | null,
) {
  let internetId = savedInternetId ?? null;
  let tried = !!internetId;
  async function remember() {
    if (tried) return;
    tried = true;
    internetId = await rememberSentReference(db, client, eventId, providerId, recipient);
  }
  const candidates = threadId ? [{ id: threadId }] : (await client.recentSent(recipient)).data;
  for (const candidate of candidates) {
    const messages = await client.messages(candidate.id).catch((error: unknown) => {
      if (error instanceof MailboxError && error.status === 404) return [];
      throw error;
    });
    if (!messages.length) continue;
    const sent = messages.filter((m) => m.direction === 'outbound');
    if (!sent.some((m) => m.id === providerId)) {
      await remember();
      if (!internetId || !sent.some((m) => m.message_id === internetId)) continue;
    }
    await indexThread(db, client.config.id, candidate.id, messages);
    return;
  }
  // The message can already be retrievable while the sent thread is not yet
  // searchable. Save its second identifier for the next inbox scan.
  await remember();
}

// Recover one delayed send for each successful polling cycle. Cycling by key
// prevents one missing/deleted remote message from blocking newer deliveries.
export async function recoverDelayedSend(
  db: PrismaClient,
  client: ResendInbox,
  lastLookupId: string | null,
) {
  const match = await db.opportunityEvent.findFirst({
    where: {
      inboxId: client.config.id,
      kind: 'OUTBOUND_EMAIL',
      emailStatus: { in: ['ACCEPTED', 'DELIVERED'] },
      messageId: null,
      providerId: { not: null },
      ...(lastLookupId && { id: { gt: lastLookupId } }),
    },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      providerId: true,
      internetId: true,
      opportunity: { select: { buyerEmail: true } },
      thread: { select: { threadId: true } },
    },
  });
  if (!match) return null;
  if (match.providerId && match.opportunity.buyerEmail) {
    await reconcileSent(
      db,
      client,
      match.id,
      match.providerId,
      match.opportunity.buyerEmail,
      match.thread?.threadId,
      match.internetId,
    ).catch(() => {});
  }
  return match.id;
}
