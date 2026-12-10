import type { BudgetQuery, ContactBudgetDatabase } from './contactBudget.js';
import { lockContactBudget } from './contactBudget.js';
import { persistOpportunityMessage } from './opportunityIntake.js';
import { z } from 'zod';

const preview = z.object({
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(120),
  opportunityId: z.string().uuid().optional(),
});
const draft = preview.extend({
  email: z.string().trim().email().max(254),
  message: z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .refine((value) => !value.includes('\0')),
  page: z
    .string()
    .max(300)
    .regex(/^\/[a-zA-Z0-9/_-]*$/),
  vehicleId: z.string().max(100).nullish(),
});

interface RetainedNotice {
  id: string;
  key: string;
  createdAt: Date;
  metadata: unknown;
  taskDraft: unknown;
  linked: boolean;
}

export async function recoverContactOpportunities(db: ContactBudgetDatabase, apply = false) {
  return db.transaction(async (tx: BudgetQuery) => {
    if (apply) await lockContactBudget(tx);
    // Expired or consumed payloads are deliberately excluded even if the storage row remains.
    const rows = await tx.query<RetainedNotice>(
      `SELECT e."id", e."entityId" AS "key", e."createdAt", e."metadata",
          CASE WHEN a."status"='sent' AND a."expiresAt">clock_timestamp() THEN a."taskDraft" END AS "taskDraft",
          (o."id" IS NOT NULL OR jsonb_exists(e."metadata", 'opportunityId')) AS "linked"
       FROM "ActivityLog" e
       LEFT JOIN "ContactSendAttempt" a ON a."key"=e."entityId"
       LEFT JOIN "OpportunityEvent" o ON o."requestKey"=e."entityId"
       WHERE e."type"='CONTACT_REQUEST_RECEIVED' AND e."entityType"='contact' AND e."actorId" IS NULL
         AND e."entityId" ~ '^[0-9a-f]{64}$' AND e."id"='contact:'||e."entityId"
         AND (a."key" IS NULL OR a."status"='sent')
       ORDER BY e."createdAt", e."id"${apply ? ' FOR UPDATE OF e' : ''}`,
    );
    const result = {
      notices: rows.length,
      alreadyLinked: 0,
      invalid: 0,
      eligibleWithDraft: 0,
      eligiblePreviewOnly: 0,
      imported: 0,
      created: 0,
      appended: 0,
    };
    for (const row of rows) {
      if (row.linked) {
        result.alreadyLinked++;
        continue;
      }
      const metadata = preview.safeParse(row.metadata);
      if (!metadata.success) {
        result.invalid++;
        continue;
      }
      const parsed = draft.safeParse(row.taskDraft);
      const full =
        parsed.success &&
        parsed.data.name === metadata.data.name &&
        parsed.data.subject === metadata.data.subject
          ? parsed.data
          : null;
      if (full) result.eligibleWithDraft++;
      else result.eligiblePreviewOnly++;
      if (!apply) continue;

      const opportunity = await persistOpportunityMessage(tx, row.key, full ?? metadata.data, {
        createdAt: row.createdAt,
        vehicleId: full?.vehicleId,
      });
      await tx.query(
        `UPDATE "ActivityLog" SET "metadata"=jsonb_set("metadata",'{opportunityId}',to_jsonb($2::text))
         WHERE "id"=$1 AND NOT jsonb_exists("metadata",'opportunityId') RETURNING "id"`,
        [row.id, opportunity.id],
      );
      if (!opportunity.inserted) {
        result.alreadyLinked++;
        continue;
      }
      result.imported++;
      if (opportunity.created) result.created++;
      else result.appended++;
    }
    return result;
  });
}
