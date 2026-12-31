import { randomUUID } from 'node:crypto';
import type { BudgetQuery } from './contactBudget.js';
import type { ContactEmailData } from './contactEmail.js';

// Keep the local part as submitted. Domains are case-insensitive; aliases and dots
// have provider-specific meanings and cannot safely identify the same buyer.
export function buyerAddress(email: string): string {
  const at = email.lastIndexOf('@');
  return email.slice(0, at + 1) + email.slice(at + 1).toLowerCase();
}

interface HistoricalContact {
  createdAt: Date;
  vehicleId?: string | null;
}

type OpportunityMessage = Pick<ContactEmailData, 'name' | 'subject'> & {
  email?: string;
  message?: string;
  page?: string;
};

/** Use the same assignment rules for forms and for a confirmed inbox enquiry. */
export async function initialAssignment(tx: BudgetQuery, historical = false) {
  const [routing] = await tx.query<{
    mode: string;
    sellers: string[];
    paused: string[];
    lastSellerId: string | null;
  }>(`SELECT * FROM "OpportunityRouting" WHERE "id"='team' FOR UPDATE`);
  if (!routing) throw new Error('Opportunity routing was not initialized');
  const [stage] = await tx.query<{ id: string }>(
    'SELECT "id" FROM "OpportunityStage" ORDER BY "position", "id" LIMIT 1',
  );
  if (!stage) throw new Error('Opportunity stages were not initialized');

  let ownerId: string | null = null;
  if (!historical && routing.mode !== 'manual') {
    const active = await tx.query<{ id: string }>(
      'SELECT "id" FROM "User" WHERE "id"=ANY($1::text[]) AND "deactivatedAt" IS NULL FOR SHARE',
      [routing.sellers],
    );
    const eligible = new Set(
      active.map(({ id }) => id).filter((id) => !routing.paused.includes(id)),
    );
    const next =
      routing.mode === 'rotation' ? routing.sellers.indexOf(routing.lastSellerId ?? '') + 1 : 0;
    ownerId =
      [...routing.sellers.slice(next), ...routing.sellers.slice(0, next)].find((seller) =>
        eligible.has(seller),
      ) ?? null;
    if (routing.mode === 'rotation' && ownerId)
      await tx.query(`UPDATE "OpportunityRouting" SET "lastSellerId"=$1 WHERE "id"='team'`, [
        ownerId,
      ]);
  }
  return { ownerId, stage };
}

/** The caller serializes receipts with the contact budget lock, even during recovery. */
export async function persistOpportunityMessage(
  tx: BudgetQuery,
  key: string,
  data: OpportunityMessage,
  historical?: HistoricalContact,
) {
  const [duplicate] = await tx.query<{ opportunityId: string }>(
    'SELECT "opportunityId" FROM "OpportunityEvent" WHERE "requestKey"=$1',
    [key],
  );
  if (duplicate) return { id: duplicate.opportunityId, created: false, inserted: false };

  const buyerEmail = data.email ? buyerAddress(data.email) : null;
  const slug = data.page?.match(/^\/viaturas\/([a-z0-9_-]+)\/?$/)?.[1];
  // A historical draft's vehicle was resolved at receipt. Never guess from a slug now.
  const vehicleReference = historical ? historical.vehicleId : slug;
  const [vehicle] = vehicleReference
    ? await tx.query<{ id: string; label: string }>(
        `SELECT "id", concat_ws(' ', "brand", "model") AS label
         FROM "Vehicle" WHERE ${historical ? '"id"' : '"publicSlug"'}=$1 FOR KEY SHARE`,
        [vehicleReference],
      )
    : [];
  const [open] =
    vehicle && buyerEmail
      ? await tx.query<{ id: string; customerId: string | null }>(
          `SELECT "id","customerId" FROM "Opportunity" WHERE "vehicleId"=$1 AND "buyerEmail"=$2 AND "state"='OPEN'
         FOR UPDATE`,
          [vehicle.id, buyerEmail],
        )
      : [];
  const id = open?.id ?? randomUUID();
  const createdAt = historical?.createdAt ?? null;
  if (open) {
    await tx.query(
      `UPDATE "Opportunity" SET
         "needsReply"=CASE WHEN $2::timestamp IS NULL THEN true ELSE "needsReply" END,
         "lastActivity"=GREATEST("lastActivity",COALESCE($2::timestamp,clock_timestamp()::timestamp)),
         "revision"="revision"+1
       WHERE "id"=$1`,
      [id, createdAt],
    );
  } else {
    const { ownerId, stage } = await initialAssignment(tx, Boolean(historical));
    await tx.query(
      `INSERT INTO "Opportunity" ("id","buyerName","buyerEmail","subject","vehicleId","vehicleLabel","ownerId","stageId","createdAt","lastActivity","needsReply")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::timestamp,CURRENT_TIMESTAMP),COALESCE($9::timestamp,CURRENT_TIMESTAMP),$10)`,
      [
        id,
        data.name,
        buyerEmail,
        data.subject,
        vehicle?.id ?? null,
        vehicle?.label ?? null,
        ownerId,
        stage.id,
        createdAt,
        !historical,
      ],
    );
  }
  await tx.query(
    `INSERT INTO "OpportunityEvent" ("id","opportunityId","kind","senderName","subject","body","source","requestKey","createdAt")
     VALUES ($1,$2,'WEB',$3,$4,$5,$6,$7,COALESCE($8::timestamp,clock_timestamp()))`,
    [
      randomUUID(),
      id,
      data.name,
      data.subject,
      data.message ?? null,
      data.page ?? null,
      key,
      createdAt,
    ],
  );
  if (open?.customerId && !historical) {
    await tx.query(
      `UPDATE "Customer" SET "lastContactDate"=GREATEST("lastContactDate",CURRENT_TIMESTAMP)
         WHERE "id"=$1`,
      [open.customerId],
    );
  }
  return { id, created: !open, inserted: true };
}

/** Called inside the same transaction that reserves the public form attempt. */
export async function recordWebOpportunity(
  tx: BudgetQuery,
  key: string,
  payloadHash: string,
  data: ContactEmailData,
) {
  const opportunity = await persistOpportunityMessage(tx, key, data);
  if (!opportunity.inserted) return;
  await tx.query(
    `INSERT INTO "ActivityLog" ("id","type","entityType","entityId","message","metadata","createdAt")
       VALUES ($1,'CONTACT_REQUEST_RECEIVED','contact',$2,$3,$4::jsonb,clock_timestamp())
       ON CONFLICT ("id") DO NOTHING`,
    [
      'contact:' + key,
      key,
      'Novo contacto de ' + data.name,
      JSON.stringify({
        name: data.name,
        subject: data.subject,
        payloadHash,
        opportunityId: opportunity.id,
      }),
    ],
  );
}
