import type { PrismaClient } from '@prisma/client';
import type { OpportunityAttachmentInfo } from '@anm/types';
import { type ResendInbox, letter, safeReply } from './resend.js';

interface IndexedEvent {
  id: string;
  inboxId: string | null;
  messageId: string | null;
  emailStatus: string | null;
  thread: { id: string; threadId: string; inboxId: string; opportunityId: string | null } | null;
}

type Content = {
  body: string | null;
  attachments: OpportunityAttachmentInfo[];
  threadRef?: string;
  unavailable?: boolean;
  syncPending?: boolean;
  replyRestricted?: boolean;
};

// Load each distinct thread once per visible history page, without writing content
// to the database or handing out an inbox key, provider cursor or temporary URL.
export async function visibleMail(
  entries: IndexedEvent[],
  opportunityId: string,
  buyer: string | null,
  client?: ResendInbox,
) {
  const result = new Map<string, Content>();
  const groups = new Map<string, IndexedEvent[]>();
  for (const entry of entries) {
    if (!entry.inboxId) continue;
    const thread = entry.thread;
    result.set(entry.id, {
      body: null,
      attachments: [],
      unavailable: true,
      threadRef: thread?.id,
      syncPending:
        !entry.messageId && (entry.emailStatus === 'ACCEPTED' || entry.emailStatus === 'DELIVERED'),
    });
    if (
      !client ||
      !thread ||
      client.config.id !== entry.inboxId ||
      thread.inboxId !== entry.inboxId ||
      thread.opportunityId !== opportunityId ||
      !entry.messageId
    )
      continue;
    const group = groups.get(thread.threadId) ?? [];
    group.push(entry);
    groups.set(thread.threadId, group);
  }
  if (!client) return result;
  const reader = client.within(8000);
  const jobs = [...groups];
  const worker = async () => {
    for (let group = jobs.shift(); group; group = jobs.shift()) {
      const [thread, rows] = group;
      try {
        const messages =
          rows.length === 1
            ? [await reader.message(thread, rows[0]!.messageId!)]
            : await reader.messages(thread);
        const byId = new Map(messages.map((m) => [m.id, m]));
        for (const row of rows) {
          const message = row.messageId && byId.get(row.messageId);
          if (message)
            result.set(row.id, {
              ...letter(message),
              threadRef: row.thread!.id,
              replyRestricted: !buyer || !safeReply(message, buyer),
            });
        }
      } catch {
        // Other threads, the original form and follow-up actions remain available.
      }
    }
  };
  await Promise.all([worker(), worker()]);
  return result;
}

export async function downloadFile(
  db: PrismaClient,
  client: ResendInbox,
  threadRef: string,
  entryId: string,
  fileId: string,
) {
  const thread = await db.opportunityThread.findFirst({
    where: { id: threadRef, inboxId: client.config.id },
  });
  if (!thread) return null;
  // An unassigned email uses the remote message id. Once attached, require the
  // local event and the exact opportunity/thread it belongs to.
  const entry = thread.opportunityId
    ? await db.opportunityEvent.findFirst({
        where: {
          id: entryId,
          threadRef,
          inboxId: thread.inboxId,
          opportunityId: thread.opportunityId,
        },
        select: { messageId: true, providerId: true },
      })
    : { messageId: entryId, providerId: null };
  if (!entry?.messageId) return null;
  return client.attachment(thread.threadId, entry.messageId, fileId, entry.providerId);
}
