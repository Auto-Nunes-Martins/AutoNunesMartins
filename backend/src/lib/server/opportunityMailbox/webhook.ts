import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { indexThread } from './indexThread.js';
import { rememberSentReference } from './reconcile.js';
import { addressOf, MailboxError, type ResendInbox, type ResendMessage } from './resend.js';

const uuid = z.string().uuid();
export const inboxMailType = z.object({
  type: z.enum(['inbox.email.received', 'inbox.email.sent']),
});

// Snapshot objects can disappear before delivery. Only the envelope identifies
// what to read. Never use a webhook subject, address, body or attachment as CRM data.
export const inboxMailEvent = inboxMailType
  .extend({
    created_at: z.string().datetime({ offset: true }),
    data: z.object({
      inbox_id: uuid,
      thread_id: uuid,
      email_id: uuid,
      thread: z.object({ id: uuid }).nullish(),
      email: z.object({ id: uuid, direction: z.enum(['inbound', 'outbound']) }).nullish(),
    }),
  })
  .refine(
    ({ type, data }) =>
      (!data.thread || data.thread.id === data.thread_id) &&
      (!data.email ||
        (data.email.id === data.email_id &&
          data.email.direction === (type === 'inbox.email.received' ? 'inbound' : 'outbound'))),
  );

async function correlateOutgoing(
  db: PrismaClient,
  client: ResendInbox,
  threadId: string,
  messages: ResendMessage[],
) {
  // A webhook may beat the sender's own lookup. The recipients narrow the
  // lookup only. The thread index still requires an exact sent ID or Message-ID.
  const sent = messages.filter((m) => m.direction === 'outbound' && m.to.length === 1);
  const addresses = [
    ...new Set(
      sent.flatMap((m) => {
        const recipient = addressOf(m.to[0]);
        return recipient && m.message_id ? [recipient.email] : [];
      }),
    ),
  ];
  if (!addresses.length) return;
  const waiting = await db.opportunityEvent.findMany({
    where: {
      inboxId: client.config.id,
      kind: 'OUTBOUND_EMAIL',
      messageId: null,
      internetId: null,
      providerId: { not: null },
      opportunity: { buyerEmail: { in: addresses } },
      OR: [{ threadRef: null }, { thread: { threadId } }],
    },
    select: { id: true, providerId: true, opportunity: { select: { buyerEmail: true } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 3,
  });
  for (const row of waiting) {
    if (!row.providerId || !row.opportunity.buyerEmail || sent.some((m) => m.id === row.providerId))
      continue;
    await rememberSentReference(db, client, row.id, row.providerId, row.opportunity.buyerEmail);
  }
}

// Only run after verification of the signed raw request. Re-read the current
// thread through the configured inbox, including when a delivery is replayed or
// out of order. Neither this path nor the polling path sends any email.
export async function syncInboxEvent(
  db: PrismaClient,
  client: ResendInbox,
  event: z.infer<typeof inboxMailEvent>,
) {
  const { inbox_id: inboxId, thread_id: threadId, email_id: emailId } = event.data;
  if (inboxId !== client.config.id) return;
  const reader = client.within(8000);
  const folder = await reader.threadFolder(threadId);
  if (folder !== 'inbox' && folder !== 'sent') return;
  const messages = await reader.messages(threadId);
  const direction = event.type === 'inbox.email.received' ? 'inbound' : 'outbound';
  const target = messages.find((m) => m.id === emailId);
  // A signed notification can arrive before the list endpoint is consistent.
  // Leave the index untouched and let the provider retry.
  if (!target || target.direction !== direction) throw new MailboxError();
  await correlateOutgoing(db, reader, threadId, messages);
  await indexThread(db, inboxId, threadId, messages);
}
