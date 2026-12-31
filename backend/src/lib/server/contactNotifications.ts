import type { BudgetQuery, ContactBudgetDatabase } from './contactBudget.js';

export interface ContactNotification {
  opportunityId?: string;
  inboxThreadId?: string;
  draftKey: string | null;
  id: string;
  name: string;
  subject: string;
  createdAt: string;
}
export async function readContactNotifications(db: BudgetQuery, userId: string) {
  const rows = await db.query<{
    id: string;
    metadata: { name: string; subject: string; opportunityId?: string; inboxThreadId?: string };
    createdAt: Date;
    unread: number;
    draftKey: string | null;
  }>(
    // The badge and the complete visible list come from the same snapshot.
    `SELECT e."id",e."metadata",e."createdAt",
      (SELECT a."key" FROM "ContactSendAttempt" a WHERE a."key"=e."entityId" AND a."status"='sent'
        AND a."expiresAt">CURRENT_TIMESTAMP AND a."taskDraft" IS NOT NULL) AS "draftKey",
      count(*) OVER ()::int AS unread
    FROM "ActivityLog" e
    WHERE e."type"='CONTACT_REQUEST_RECEIVED'
      AND COALESCE(e."metadata"->>'resolved','') <> 'true'
      AND EXISTS (SELECT 1 FROM "User" WHERE "id"=$1 AND "deactivatedAt" IS NULL)
      AND NOT EXISTS (SELECT 1 FROM "ContactNotificationRead" r WHERE r."eventId"=e."id" AND r."userId"=$1 AND r."seenInBell")
    ORDER BY e."createdAt" DESC,e."id" DESC`,
    [userId],
  );
  return {
    unread: rows[0]?.unread ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      ...(row.metadata.opportunityId && { opportunityId: row.metadata.opportunityId }),
      ...(row.metadata.inboxThreadId && { inboxThreadId: row.metadata.inboxThreadId }),
      draftKey: row.draftKey,
      name: row.metadata.name,
      subject: row.metadata.subject,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
  };
}
export function markContactSeen(db: ContactBudgetDatabase, userId: string, eventId: string) {
  return db.transaction(async (tx) => {
    // Serialize readers of this notice before counting the team's remaining unread receipts.
    const notice = await tx.query(
      `SELECT e."id" FROM "ActivityLog" e
       WHERE e."id"=$1 AND e."type"='CONTACT_REQUEST_RECEIVED'
         AND EXISTS (SELECT 1 FROM "User" WHERE "id"=$2 AND "deactivatedAt" IS NULL)
       FOR UPDATE OF e`,
      [eventId, userId],
    );
    if (!notice.length) return false;

    await tx.query(
      `INSERT INTO "ContactNotificationRead" ("eventId","userId","seenInBell") VALUES ($1,$2,true)
       ON CONFLICT ("eventId","userId") DO UPDATE SET "seenInBell"=true RETURNING "eventId"`,
      [eventId, userId],
    );
    await tx.query(
      `DELETE FROM "ActivityLog" e WHERE e."id"=$1
       AND NOT EXISTS (
         SELECT 1 FROM "User" u WHERE u."deactivatedAt" IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM "ContactNotificationRead" r
           WHERE r."eventId"=e."id" AND r."userId"=u."id" AND r."seenInBell"
         )
       ) RETURNING e."id"`,
      [eventId],
    );
    return true;
  });
}
// Removing a notice also cascades its legacy receipts; emails and send attempts stay intact.
export async function deleteContactNotification(db: BudgetQuery, userId: string, eventId: string) {
  const rows = await db.query<{ id: string }>(
    `WITH removed AS (
       DELETE FROM "ActivityLog" e
       WHERE e."id"=$1 AND e."type"='CONTACT_REQUEST_RECEIVED'
         AND EXISTS (SELECT 1 FROM "User" WHERE "id"=$2 AND "deactivatedAt" IS NULL)
       RETURNING e."entityId"
     )
     INSERT INTO "ActivityLog" ("id","actorId","type","entityType","entityId","message","createdAt")
     SELECT gen_random_uuid()::text,$2,'CONTACT_NOTICE_REMOVED','contact',"entityId",
            'Aviso de contacto eliminado para todos',CURRENT_TIMESTAMP
     FROM removed RETURNING "id"`,
    [eventId, userId],
  );
  return rows.length > 0;
}
