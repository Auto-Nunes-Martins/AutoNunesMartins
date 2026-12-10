import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { expect, it } from 'vitest';
import type { BudgetQuery, ContactBudgetDatabase } from './contactBudget.js';
import { recordWebOpportunity } from './opportunityIntake.js';
import { recoverContactOpportunities } from './recoverContactOpportunities.js';
import { markContactSeen, readContactNotifications } from './contactNotifications.js';

it('recovers retained contact notices once, distinguishing usable drafts and partial evidence', async () => {
  const db = await PGlite.create();
  const recoveryDb: ContactBudgetDatabase & BudgetQuery = {
    query: async (sql, values) => (await db.query(sql, values)).rows as never[],
    transaction: (work) =>
      db.transaction((tx) =>
        work({
          query: async (sql, values) => (await tx.query(sql, values)).rows as never[],
        }),
      ),
  };
  try {
    const root = new URL('../../../prisma/migrations/', import.meta.url);
    for (const name of (await readdir(root)).filter((name) => /^\d/.test(name)).sort())
      await db.exec(await readFile(new URL(name + '/migration.sql', root), 'utf8'));
    await db.exec(`
      INSERT INTO "VehicleBrand" ("name","key","active") VALUES ('Fixture brand','fixture-brand',true);
      INSERT INTO "Vehicle" ("id","brand","model","year","fuel","purchasePrice","acquisitionDate","updatedAt","publicSlug")
        VALUES ('car-test','Fixture brand','Car fixture',2021,'GASOLINE',10000,NOW(),NOW(),'fixture-car');
      INSERT INTO "User" ("id","clerkId","email","name") VALUES ('seller','clerk-seller','seller@example.test','Test seller');
      INSERT INTO "Task" ("id","title","updatedAt") VALUES ('task','Existing task',NOW());
      UPDATE "OpportunityRouting" SET "mode"='fixed',"sellers"=ARRAY['seller'] WHERE "id"='team';
    `);
    const created = new Date('2026-10-25T10:00:00Z');
    const first = {
      name: 'Contacto de Teste',
      subject: 'Interesse',
      email: 'comprador@example.test',
      message: 'Mensagem do pedido fictício.',
      page: '/viaturas/fixture-car',
      vehicleId: 'car-test',
    };
    async function legacy(
      label: string,
      offset: number,
      options: { data?: typeof first | null; expired?: boolean; incomplete?: boolean } = {},
    ) {
      const key = label.repeat(64);
      const time = new Date(created.getTime() + offset * 1000);
      if (options.data !== undefined)
        await db.query(
          `INSERT INTO "ContactSendAttempt" ("key","payloadHash","firstAt","status","leaseUntil","expiresAt","token","taskDraft")
         VALUES ($1,$2,$3,'sent',$3,clock_timestamp()+CAST($4 AS interval),1,$5::jsonb)`,
          [
            key,
            '0'.repeat(64),
            time,
            options.expired ? '-1 day' : '1 day',
            JSON.stringify(options.data),
          ],
        );
      await db.query(
        `INSERT INTO "ActivityLog" ("id","type","entityType","entityId","message","metadata","createdAt")
         VALUES ($1,'CONTACT_REQUEST_RECEIVED','contact',$2,'Fixture',$3::jsonb,$4)`,
        [
          'contact:' + key,
          key,
          JSON.stringify({
            name: first.name,
            ...(options.incomplete ? {} : { subject: first.subject }),
          }),
          time,
        ],
      );
      return key;
    }
    await legacy('a', 0, { data: first });
    await legacy('b', 1, {
      data: { ...first, email: 'comprador@EXAMPLE.test', message: 'Segunda nota.' },
    });
    const expired = await legacy('c', 2, {
      data: { ...first, message: 'Expired private content' },
      expired: true,
    });
    const consumed = await legacy('d', 3, { data: null });
    await legacy('e', 4, { incomplete: true });
    const already = 'f'.repeat(64);
    await recoveryDb.transaction((tx) =>
      recordWebOpportunity(tx, already, '0'.repeat(64), {
        ...first,
        email: 'outro@example.test',
        page: '/',
      }),
    );
    await db.query(
      `INSERT INTO "ActivityLog" ("id","type","entityType","entityId","message","metadata","createdAt")
       VALUES ('other','VEHICLE_ADDED','vehicle',$1,'Fixture','{}',CURRENT_TIMESTAMP)`,
      ['9'.repeat(64)],
    );
    await db.query(
      `INSERT INTO "ContactNotificationRead" ("eventId","userId","seenInBell") VALUES ($1,'seller',true)`,
      ['contact:' + consumed],
    );
    expect(await recoverContactOpportunities(recoveryDb)).toEqual({
      notices: 6,
      alreadyLinked: 1,
      invalid: 1,
      eligibleWithDraft: 2,
      eligiblePreviewOnly: 2,
      imported: 0,
      created: 0,
      appended: 0,
    });
    expect(await recoverContactOpportunities(recoveryDb, true)).toMatchObject({
      imported: 4,
      created: 3,
      appended: 1,
    });
    expect(await recoverContactOpportunities(recoveryDb, true)).toMatchObject({
      alreadyLinked: 5,
      invalid: 1,
      eligibleWithDraft: 0,
      eligiblePreviewOnly: 0,
      imported: 0,
    });
    const conversations = await db.query(
      `
      SELECT o."buyerEmail",o."vehicleId",o."ownerId",o."needsReply",e."body",e."createdAt"
      FROM "Opportunity" o JOIN "OpportunityEvent" e ON e."opportunityId"=o."id"
      WHERE e."requestKey"<>$1 ORDER BY e."createdAt"`,
      [already],
    );
    expect(conversations.rows).toEqual([
      {
        buyerEmail: 'comprador@example.test',
        vehicleId: 'car-test',
        ownerId: null,
        needsReply: false,
        body: first.message,
        createdAt: created,
      },
      {
        buyerEmail: 'comprador@example.test',
        vehicleId: 'car-test',
        ownerId: null,
        needsReply: false,
        body: 'Segunda nota.',
        createdAt: new Date(+created + 1000),
      },
      {
        buyerEmail: null,
        vehicleId: null,
        ownerId: null,
        needsReply: false,
        body: null,
        createdAt: new Date(+created + 2000),
      },
      {
        buyerEmail: null,
        vehicleId: null,
        ownerId: null,
        needsReply: false,
        body: null,
        createdAt: new Date(+created + 3000),
      },
    ]);
    const visible = await readContactNotifications(recoveryDb, 'seller');
    expect(visible.items).toHaveLength(5);
    expect(visible.items.find(({ id }) => id === 'contact:' + expired)).toMatchObject({
      opportunityId: expect.any(String),
      draftKey: null,
    });
    expect(await markContactSeen(recoveryDb, 'seller', 'contact:' + expired)).toBe(true);
    expect((await db.query('SELECT count(*)::int AS count FROM "Opportunity"')).rows[0]).toEqual({
      count: 4,
    });
    expect((await db.query('SELECT count(*)::int AS count FROM "Task"')).rows[0]).toEqual({
      count: 1,
    });
  } finally {
    await db.close();
  }
}, 20000);
