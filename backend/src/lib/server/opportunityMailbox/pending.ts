import type { Prisma } from '@prisma/client';

// A lead can contain several unrelated threads. Answering the most recent
// email must not hide another question, or a reply received during the send.
// Compare message keys in the same order used for history pagination.
export async function outstandingMessages(tx: Prisma.TransactionClient, opportunityId: string) {
  return tx.$queryRaw<{ id: string; threadRef: string | null }[]>`
    WITH latest AS (
      SELECT DISTINCT ON ("threadRef") "id", "threadRef", "createdAt"
      FROM "OpportunityEvent"
      WHERE "opportunityId"=${opportunityId} AND "kind" IN ('WEB', 'INBOUND_EMAIL')
      ORDER BY "threadRef", "createdAt" DESC, "id" DESC
    )
    SELECT m."id", m."threadRef" FROM latest m
    WHERE NOT EXISTS (
      SELECT 1 FROM "OpportunityEvent" sent
      LEFT JOIN "OpportunityEvent" parent
        ON parent."id"=sent."replyToEventId" AND parent."opportunityId"=sent."opportunityId"
      WHERE sent."opportunityId"=${opportunityId} AND (
        (sent."kind"='CONTACT' AND sent."createdAt" >= m."createdAt") OR
        (sent."kind"='OUTBOUND_EMAIL' AND sent."emailStatus" IN ('ACCEPTED','DELIVERED') AND (
          (parent."id" IS NOT NULL AND parent."threadRef" IS NOT DISTINCT FROM m."threadRef"
            AND (parent."createdAt",parent."id") >= (m."createdAt",m."id"))
          OR (parent."id" IS NULL AND (sent."inboxId" IS NULL OR sent."threadRef" IS NOT NULL)
            AND sent."threadRef" IS NOT DISTINCT FROM m."threadRef"
            AND sent."createdAt" >= m."createdAt")
        ))
      )
    )
    ORDER BY m."createdAt" DESC, m."id" DESC
  `;
}

export async function refreshReplyFlag(tx: Prisma.TransactionClient, opportunityId: string) {
  const pending = await outstandingMessages(tx, opportunityId);
  await tx.opportunity.updateMany({
    where: { id: opportunityId, state: 'OPEN' },
    data: { needsReply: pending.length !== 0 },
  });
}
