import { afterEach, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { VehicleCreate } from '@anm/types';

const state = vi.hoisted(() => ({ pg: null as unknown as PGlite }));
function client(pg: Pick<PGlite, 'query'>) {
  return {
    db: pg,
    vehicleCreationRequest: {
      findUnique: async ({ where }: any) => (await pg.query('SELECT * FROM "VehicleCreationRequest" WHERE "actorId"=$1 AND key=$2', [where.actorId_key.actorId, where.actorId_key.key])).rows[0] ?? null,
      create: async ({ data }: any) => { await pg.query('INSERT INTO "VehicleCreationRequest" ("actorId",key,"requestHash") VALUES ($1,$2,$3)', [data.actorId, data.key, data.requestHash]); },
      update: async ({ where, data }: any) => { await pg.query('UPDATE "VehicleCreationRequest" SET "vehicleId"=$3 WHERE "actorId"=$1 AND key=$2', [where.actorId_key.actorId, where.actorId_key.key, data.vehicleId]); },
    },
    vehicle: { findUnique: async ({ where }: any) => (await pg.query('SELECT * FROM "Vehicle" WHERE id=$1', [where.id])).rows[0] ?? null },
  };
}
vi.mock('../../db.js', () => ({ prisma: new Proxy({}, { get: (_, property) => {
  if (property === '$transaction') return async (work: any) => {
    try { return await state.pg.transaction((tx) => work(client(tx))); }
    catch (error) { if ((error as any).code === '23505') (error as any).code = 'P2002'; throw error; }
  };
  return (client(state.pg) as any)[property];
} }) }));
import { createWithReceipt, creationReceipt, creationRequestHash } from './vehicleCreationReceipt.js';

async function setup() {
  state.pg = new PGlite();
  await state.pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated; CREATE TABLE "Vehicle" (id TEXT PRIMARY KEY,status TEXT); CREATE TABLE activity (id TEXT);');
  await state.pg.exec(await readFile(new URL('../../../prisma/migrations/20261203000100_vehicle_creation_receipts/migration.sql', import.meta.url), 'utf8'));
}
afterEach(async () => {
  if (state.pg) await state.pg.close();
  state.pg = null as unknown as PGlite;
});
const data = { brand: 'BMW', model: 'Demo', status: 'DRAFT', year: 2022, fuel: 'DIESEL', purchasePrice: '12000', acquisitionDate: new Date('2026-01-01') } as VehicleCreate;
let sequence = 0;
function create(fail = false) { return async (tx: any) => {
  const id = 'vehicle-' + ++sequence;
  await tx.db.query('INSERT INTO "Vehicle" VALUES ($1,$2)', [id, 'DRAFT']);
  await tx.db.query('INSERT INTO activity VALUES ($1)', [id]);
  if (fail) throw Error('Failure before commit');
  return { id };
}; }

it('commits one vehicle/activity for concurrent equal requests and safely replays after a lost response', async () => {
  await setup();
  const calls = await Promise.all([createWithReceipt('actor', 'key', data, create()), createWithReceipt('actor', 'key', data, create())]);
  expect(calls[0]).toEqual(calls[1]);
  expect((await state.pg.query('SELECT * FROM "Vehicle"')).rows).toHaveLength(1);
  expect((await state.pg.query('SELECT * FROM activity')).rows).toHaveLength(1);
  expect(await createWithReceipt('actor', 'key', data, create())).toEqual(calls[0]);
  expect(await creationReceipt('actor', 'key', creationRequestHash(data))).toMatchObject({ state: 'applied', matches: true });
  expect(await creationReceipt('actor', 'key', creationRequestHash({ ...data, model: 'Different' }))).toMatchObject({ state: 'applied', matches: false });
});

it('rolls back the receipt together with failed creation and permits a deliberate retry', async () => {
  await setup();
  await expect(createWithReceipt('actor', 'key', data, create(true))).rejects.toThrow('Failure');
  expect(await creationReceipt('actor', 'key')).toEqual({ state: 'not-found' });
  expect((await state.pg.query('SELECT * FROM "Vehicle"')).rows).toHaveLength(0);
  await createWithReceipt('actor', 'key', { ...data, model: 'Corrected' }, create());
  expect((await state.pg.query('SELECT * FROM activity')).rows).toHaveLength(1);
});

it('binds payload and actor, keeps old versions/deletions safe, and denies browser database roles', async () => {
  await setup();
  const first = await createWithReceipt('actor', 'key', data, create());
  await expect(createWithReceipt('actor', 'key', { ...data, model: 'Changed' }, create())).rejects.toMatchObject({ status: 409 });
  expect(await creationReceipt('other', 'key')).toEqual({ state: 'not-found' });
  await createWithReceipt('other', 'key', data, create());
  await state.pg.query('UPDATE "Vehicle" SET status=$2 WHERE id=$1', [first.id, 'SOLD']);
  expect(await createWithReceipt('actor', 'key', data, create())).toEqual({ id: first.id, status: 'SOLD' });
  expect(await creationReceipt('actor', 'key')).toMatchObject({ state: 'applied', status: 'SOLD' });
  await state.pg.query('DELETE FROM "Vehicle" WHERE id=$1', [first.id]);
  expect(await creationReceipt('actor', 'key')).toEqual({ state: 'unavailable' });
  await expect(createWithReceipt('actor', 'key', data, create())).rejects.toMatchObject({ status: 410 });
  const access = (await state.pg.query(`SELECT has_table_privilege('anon','"VehicleCreationRequest"','SELECT') AS anon,has_table_privilege('authenticated','"VehicleCreationRequest"','INSERT') AS authenticated`)).rows[0];
  expect(access).toEqual({ anon: false, authenticated: false });
});

it('hashes normalized dates/objects consistently and distinguishes materially changed requests', () => {
  expect(creationRequestHash(data)).toEqual(creationRequestHash(Object.fromEntries(Object.entries(data).reverse()) as VehicleCreate));
  expect(creationRequestHash(data)).not.toEqual(creationRequestHash({ ...data, purchasePrice: '13000' }));
});
