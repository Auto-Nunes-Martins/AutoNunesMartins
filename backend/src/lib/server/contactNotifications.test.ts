import { afterEach, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { contactBudgetFixture } from '../../../test/contactBudgetFixture.js';
import { readContactNotifications, deleteContactNotification, markContactSeen } from './contactNotifications.js';

const fixtures: Awaited<ReturnType<typeof contactBudgetFixture>>[] = [];
async function setup() {
  const f = await contactBudgetFixture();
  fixtures.push(f);
  await f.db.exec(
    `INSERT INTO "User" (id,"deactivatedAt") VALUES ('alice',NULL),('bob',NULL),('inactive',NOW())`,
  );
  const query = {
    query: async <T>(sql: string, values: unknown[] = []) =>
      (await f.db.query(sql, values)).rows as T[],
  };
  return { ...f, query };
}
afterEach(async () => {
  for (const f of fixtures.splice(0)) await f.db.close();
});

it('broadcasts accepted contacts and deletes them globally without retaining individual reads', async () => {
  const f = await setup();
  const store = f.store();
  const first = await store.reserve('visitor', randomUUID(), 'private@example.org private body');
  if (first.kind !== 'send') throw Error('missing reservation');
  await store.finish(first.key, first.token, true, {
    name: 'Conceição <script>',
    subject: 'Revisão ç & visita',
  });
  await store.finish(first.key, first.token, true, {
    name: 'Conceição <script>',
    subject: 'Revisão ç & visita',
  });
  const second = await store.reserve('other', randomUUID(), 'other body');
  if (second.kind !== 'send') throw Error('missing reservation');
  await store.finish(second.key, second.token, true, { name: 'João', subject: 'Outra visita' });
  const alice = await readContactNotifications(f.query, 'alice');
  const bob = await readContactNotifications(f.query, 'bob');
  expect(alice.unread).toBe(2);
  expect(bob.unread).toBe(2);
  expect(new Set(alice.items.map((n) => n.id)).size).toBe(2);
  expect(alice.items.find((n) => n.name.startsWith('Conceição'))?.subject).toBe(
    'Revisão ç & visita',
  );
  expect(await deleteContactNotification(f.query, 'inactive', 'contact:' + first.key)).toBe(false);
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(2);
  expect(await deleteContactNotification(f.query, 'alice', 'contact:' + first.key)).toBe(true);
  const afterRead = await readContactNotifications(f.query, 'alice');
  expect(afterRead.unread).toBe(1);
  expect(afterRead.items.map((item) => item.id)).toEqual(['contact:' + second.key]);
  expect((await readContactNotifications(f.query, 'alice')).items).toEqual(afterRead.items);
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(1);
  expect((await readContactNotifications(f.query, 'bob')).items).toEqual(afterRead.items);
  expect((await readContactNotifications(f.query, 'inactive')).items).toEqual([]);
  expect(await deleteContactNotification(f.query, 'inactive', 'contact:' + first.key)).toBe(false);
  expect(await deleteContactNotification(f.query, 'alice', 'contact:' + first.key)).toBe(false);
  expect(
    (await f.db.query('SELECT count(*)::int AS n FROM "ContactNotificationRead"')).rows[0],
  ).toEqual({ n: 0 });
  const stored = await f.db.query("SELECT * FROM \"ActivityLog\" WHERE type='CONTACT_REQUEST_RECEIVED'");
  expect(stored.rows).toHaveLength(1);
  expect(JSON.stringify(stored.rows)).not.toMatch(/private@example.org|private body|other body/);
  expect(await deleteContactNotification(f.query, 'alice', 'contact:' + second.key)).toBe(true);
  expect(await readContactNotifications(f.query, 'alice')).toEqual({ unread: 0, items: [] });
  expect((await f.db.query("SELECT * FROM \"ActivityLog\" WHERE type='CONTACT_REQUEST_RECEIVED'")).rows).toHaveLength(0);
});
it('marks contacts seen only for the active actor, idempotently and independently of shared deletion', async () => {
  const f = await setup(), store = f.store();
  const attempt = await store.reserve('client', randomUUID(), 'payload');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  await store.finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' });
  const id = 'contact:' + attempt.key;
  expect(await markContactSeen(f.database, 'inactive', id)).toBe(false);
  expect(await markContactSeen(f.database, 'alice', id)).toBe(true);
  expect(await markContactSeen(f.database, 'alice', id)).toBe(true);
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(0);
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(1);
  expect(await deleteContactNotification(f.query, 'bob', id)).toBe(true);
  expect(await markContactSeen(f.database, 'alice', id)).toBe(false);
});

it('removes the notice and its receipts on the last active reader, retaining the send record', async () => {
  const f = await setup();
  const requestId = randomUUID();
  const attempt = await f.store().reserve('visitor', requestId, 'payload');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  await f.store().finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' });
  const id = 'contact:' + attempt.key;
  await f.db.query('INSERT INTO "ContactNotificationRead" ("eventId","userId") VALUES ($1,$2)', [id, 'bob']);
  const mark = (user: string) => markContactSeen(f.database, user, id);
  expect(await Promise.all([mark('alice'), mark('bob')])).toEqual([true, true]);
  expect((await f.db.query('SELECT id FROM "ActivityLog"')).rows).toEqual([]);
  expect((await f.db.query('SELECT "eventId" FROM "ContactNotificationRead"')).rows).toEqual([]);
  expect(await mark('bob')).toBe(false);
  expect(await f.store().reserve('visitor', requestId, 'payload')).toEqual({ kind: 'sent' });
});

it('offers a task link only for a live unused draft without returning its contents', async () => {
  const f = await setup();
  const store = f.store();
  const attempt = await store.reserve('visitor', randomUUID(), 'contact');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  const draft = { name: 'Ana', subject: 'Visita', email: 'ana@example.org', message: 'Mensagem privada', page: '/' };
  await store.finish(attempt.key, attempt.token, true, { name: draft.name, subject: draft.subject, draft });
  await f.db.exec(`UPDATE "ContactSendAttempt" SET "expiresAt"=NOW()+INTERVAL '1 day'`);
  const notices = await readContactNotifications(f.query, 'alice');
  expect(notices.items[0]?.draftKey).toBe(attempt.key);
  expect(JSON.stringify(notices)).not.toMatch(/ana@example|Mensagem privada/);
  await f.db.exec(`UPDATE "ContactSendAttempt" SET "expiresAt"=NOW()-INTERVAL '1 day'`);
  expect((await readContactNotifications(f.query, 'alice')).items[0]?.draftKey).toBeNull();
  await f.db.exec(`UPDATE "ContactSendAttempt" SET "expiresAt"=NOW()+INTERVAL '1 day', "taskDraft"=NULL`);
  expect((await readContactNotifications(f.query, 'alice')).items[0]?.draftKey).toBeNull();
});

it('does not create notifications for pending or failed sends and rolls acceptance back if event persistence fails', async () => {
  const f = await setup();
  const id = randomUUID();
  const store = f.store();
  const attempt = await store.reserve('visitor', id, 'payload');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(0);
  await store.finish(attempt.key, attempt.token, false);
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(0);
  await f.db.exec('ALTER TABLE "ActivityLog" RENAME TO "UnavailableActivityLog"');
  await expect(
    store.finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' }),
  ).rejects.toThrow();
  expect((await f.db.query('SELECT status FROM "ContactSendAttempt"')).rows).toEqual([
    { status: 'failed' },
  ]);
  await f.db.exec('ALTER TABLE "UnavailableActivityLog" RENAME TO "ActivityLog"');
  const retry = await store.reserve('visitor', id, 'payload');
  if (retry.kind !== 'send') throw Error('missing retry');
  await store.finish(retry.key, retry.token, true, { name: 'Ana', subject: 'Visita' });
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(1);
  expect(await store.reserve('visitor', id, 'payload')).toEqual({ kind: 'sent' });
});

it('retains accepted idempotency through the CRM event after expiring attempt metadata', async () => {
  const f = await setup();
  const id = randomUUID();
  const store = f.store();
  const attempt = await store.reserve('visitor', id, 'payload');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  await Promise.all([
    store.finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' }),
    store.finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' }),
  ]);
  await f.db.exec('DELETE FROM "ContactSendAttempt"');
  expect(await store.reserve('visitor', id, 'payload')).toEqual({ kind: 'sent' });
  expect((await store.reserve('visitor', id, 'changed payload')).kind).toBe('conflict');
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(1);
});

it('concurrent global deletions remove the notice once and leave accepted-send deduplication intact', async () => {
  const f = await setup(),
    requestId = randomUUID();
  const accepted = await f.store().reserve('visitor', requestId, 'payload');
  if (accepted.kind !== 'send') throw Error('missing reservation');
  await f.store().finish(accepted.key, accepted.token, true, { name: 'Ana', subject: 'Visita' });
  const id = 'contact:' + accepted.key;
  await f.db.query(
    'INSERT INTO "ContactNotificationRead" ("eventId","userId","readAt") VALUES ($1,$2,NOW())',
    [id, 'bob'],
  );
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(1);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => deleteContactNotification(f.query, 'alice', id)),
  );
  expect(results.filter(Boolean)).toHaveLength(1);
  const audit = await f.db.query(`SELECT "actorId",message,metadata FROM "ActivityLog" WHERE type='CONTACT_NOTICE_REMOVED'`);
  expect(audit.rows).toEqual([{ actorId: 'alice', message: 'Aviso de contacto eliminado para todos', metadata: null }]);
  expect((await f.db.query('SELECT * FROM "ContactNotificationRead"')).rows).toHaveLength(0);
  expect(await readContactNotifications(f.query, 'alice')).toEqual({ unread: 0, items: [] });
  expect(await readContactNotifications(f.query, 'bob')).toEqual({ unread: 0, items: [] });
  expect(await f.store().reserve('visitor', requestId, 'payload')).toEqual({ kind: 'sent' });
  await f.store().finish(accepted.key, accepted.token, true, { name: 'Ana', subject: 'Visita' });
  expect((await f.db.query("SELECT * FROM \"ActivityLog\" WHERE type='CONTACT_REQUEST_RECEIVED'")).rows).toHaveLength(0);
});

it('keeps badge and list in one snapshot when a shared deletion commits during loading', async () => {
  const f = await setup(),
    attempt = await f.store().reserve('first', randomUUID(), 'fixture');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  await f
    .store()
    .finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Concorrência' });
  let interleaved = false;
  const interleavedQuery = {
    query: async <T>(sql: string, values: unknown[] = []) => {
      const rows = await f.query.query<T>(sql, values);
      if (!interleaved && sql.includes('FROM "ActivityLog"')) {
        interleaved = true;
        await deleteContactNotification(f.query, 'alice', 'contact:' + attempt.key);
      }
      return rows;
    },
  };
  const snapshot = await readContactNotifications(interleavedQuery, 'alice');
  expect(interleaved).toBe(true);
  expect(snapshot.unread).toBe(snapshot.items.length);
  expect(await readContactNotifications(f.query, 'alice')).toEqual({ unread: 0, items: [] });
});

it('counts all unread contacts while limiting the displayed previews to twenty', async () => {
  const f = await setup();
  await f.db.exec(`INSERT INTO "ActivityLog" (id,type,metadata,"createdAt")
    SELECT 'contact:'||lpad(i::text,64,'0'),'CONTACT_REQUEST_RECEIVED',
      jsonb_build_object('name','Fixture '||i,'subject','Test'),now()+i*interval '1 second'
    FROM generate_series(1,25) i`);
  const result = await readContactNotifications(f.query, 'alice');
  expect(result.unread).toBe(25);
  expect(result.items).toHaveLength(20);
});

it('keeps old shared notices visible until the team explicitly deletes them', async () => {
  const f = await setup(),
    requestId = randomUUID();
  const attempt = await f.store().reserve('visitor', requestId, 'payload');
  if (attempt.kind !== 'send') throw Error('missing reservation');
  await f.store().finish(attempt.key, attempt.token, true, { name: 'Ana', subject: 'Visita' });
  await f.db.query('UPDATE "ActivityLog" SET "createdAt"=$1 WHERE id=$2', [
    '2025-01-01',
    'contact:' + attempt.key,
  ]);
  expect((await readContactNotifications(f.query, 'alice')).unread).toBe(1);
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(1);
  expect((await f.db.query('SELECT count(*)::int AS n FROM "ActivityLog"')).rows).toEqual([
    { n: 1 },
  ]);
  expect(await deleteContactNotification(f.query, 'inactive', 'contact:' + attempt.key)).toBe(
    false,
  );
  expect(await deleteContactNotification(f.query, 'alice', 'contact:' + attempt.key)).toBe(true);
  expect((await readContactNotifications(f.query, 'bob')).unread).toBe(0);
});
