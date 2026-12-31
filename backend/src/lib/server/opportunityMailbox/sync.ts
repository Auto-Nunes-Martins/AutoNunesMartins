import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { MailboxStatus } from '@anm/types';
import { indexThread } from './indexThread.js';
import { recoverDelayedSend } from './reconcile.js';
import { MailboxError, type ResendInbox, type ThreadHead } from './resend.js';

export async function mailboxStatus(db: PrismaClient, inboxId: string): Promise<MailboxStatus> {
  const where = { inboxId, opportunityId: null };
  const [waiting, archived, progress] = await Promise.all([
    db.opportunityThread.count({ where: { ...where, archivedAt: null } }),
    db.opportunityThread.count({ where: { ...where, archivedAt: { not: null } } }),
    db.opportunityMailbox.findUnique({ where: { inboxId } }),
  ]);
  return {
    waiting,
    archived,
    checkedAt: progress?.checkedAt?.toISOString() ?? null,
    partial: !!progress?.cursor,
    unavailable: !!progress?.failedAt,
  };
}

async function needsIndex(db: PrismaClient, inboxId: string, head: ThreadHead) {
  const row = await db.opportunityThread.findUnique({
    where: { inboxId_threadId: { inboxId, threadId: head.id } },
    select: { messageCount: true, lastActivity: true },
  });
  if (row)
    return (
      row.messageCount !== head.email_count ||
      row.lastActivity.getTime() !== Date.parse(head.received_at)
    );
  if (head.folder !== 'sent') return true;
  return !!(await db.opportunityEvent.findFirst({
    where: { inboxId, kind: 'OUTBOUND_EMAIL', threadRef: null, providerId: { not: null } },
    select: { id: true },
  }));
}

// Webhook, bell and manual refresh share a short lease. I/O never holds an
// opportunity lock. Resume large backlogs by id, always checking the head first.
export async function scanMailbox(db: PrismaClient, client: ResendInbox, force = false) {
  client = client.within(25000);
  const inboxId = client.config.id;
  const now = new Date();
  const leaseId = randomUUID();
  await db.opportunityMailbox.upsert({ where: { inboxId }, create: { inboxId }, update: {} });
  const result = await db.opportunityMailbox.updateMany({
    where: {
      inboxId,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
      ...(!force && {
        AND: [
          {
            OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(now.getTime() - 30000) } }],
          },
        ],
      }),
    },
    data: { leaseId, leaseUntil: new Date(now.getTime() + 45000) },
  });
  if (!result.count) return false;
  const progress = await db.opportunityMailbox.findUniqueOrThrow({ where: { inboxId } });
  let cursor = progress.cursor;
  let started = progress.scanStartedAt ?? now;
  let failedAt = cursor ? progress.failedAt : null;
  const stopAt = progress.highWater ? progress.highWater.getTime() - 60000 : 0;
  let budget = 4;
  const seen = new Set<string>();
  async function visit(head: ThreadHead) {
    if (seen.has(head.id)) return;
    seen.add(head.id);
    if (!(await needsIndex(db, inboxId, head))) return;
    budget--;
    const messages = await client.messages(head.id).catch((error: unknown) => {
      if (error instanceof MailboxError && [401, 403, 429].includes(error.status)) throw error;
      // One absent, malformed or temporarily unavailable thread must not hide
      // other customers. Revisit it on the next pass, even across a page break.
      failedAt = now;
      started = new Date(Math.min(started.getTime(), Date.parse(head.received_at)));
      return null;
    });
    if (messages) await indexThread(db, inboxId, head.id, messages);
  }
  try {
    const front = await client.list();
    const lastLookupId = await recoverDelayedSend(db, client.within(4000), progress.lastLookupId);
    if (cursor) {
      // Do not starve older mail when new arrivals are continuous.
      for (const head of front.data.slice(0, 3)) {
        if (head.id === cursor || budget <= 2) break;
        await visit(head);
      }
    }
    const page = cursor ? await client.list(cursor) : front;
    let more = page.has_more;
    for (const head of page.data) {
      if (Date.parse(head.received_at) < stopAt) {
        more = false;
        break;
      }
      if (!budget || Date.now() - now.getTime() > 15000) {
        more = true;
        break;
      }
      await visit(head);
      cursor = head.id;
    }
    await db.opportunityMailbox.updateMany({
      where: { inboxId, leaseId },
      data: {
        checkedAt: now,
        failedAt,
        leaseUntil: null,
        leaseId: null,
        lastLookupId,
        cursor: more ? cursor : null,
        scanStartedAt: more ? started : null,
        ...(!more && { highWater: started }),
      },
    });
    return true;
  } catch (error) {
    // Removed cursors must not permanently stop future imports.
    const reset = error instanceof MailboxError && [400, 404, 422].includes(error.status);
    await db.opportunityMailbox.updateMany({
      where: { inboxId, leaseId },
      data: {
        leaseId: null,
        leaseUntil: null,
        checkedAt: now,
        failedAt: now,
        cursor: reset ? null : cursor,
        scanStartedAt: started,
      },
    });
    throw error;
  }
}
