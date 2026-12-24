import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { prismaForPglite } from '../../test/prismaForPglite.js';
import { publicVehicleOrder, publicVehicleWhere } from './publicVehicle.js';

it('preserves legacy listings and ranks actual publication transitions across page boundaries', async () => {
  const db = await PGlite.create();
  try {
    const root = resolve('prisma/migrations');
    const migration = '20261224000100_vehicle_web_publication_date';
    const migrate = (dir: string) =>
      db.exec(readFileSync(resolve(root, dir, 'migration.sql'), 'utf8'));
    for (const dir of readdirSync(root)
      .filter((d) => /^\d/.test(d) && d < migration)
      .sort())
      await migrate(dir);

    await db.exec(`
      INSERT INTO "Vehicle" (id, brand, model, year, fuel, "purchasePrice", "acquisitionDate",
                             "createdAt", "updatedAt", "webPublished", "publicSlug")
      SELECT n::text, 'BMW', 'Test', 2020, 'DIESEL', 100, DATE '2020-01-01' + n,
             DATE '2020-01-01' + n, now(), n <> 40, 'test-' || n FROM generate_series(1,40) n;
      UPDATE "Vehicle" SET status = 'RESERVED' WHERE id = '2';
      UPDATE "Vehicle" SET "soldDate" = now() WHERE id = '39';
      INSERT INTO "ActivityLog" (id, type, "entityType", "entityId", message, metadata, "createdAt")
      SELECT n::text, 'VEHICLE_UPDATED', 'vehicle', car, 'test', jsonb_build_object('webPublished', flag),
             DATE '2021-01-01' + day
      FROM (VALUES (1,'1',true,6), (2,'2',true,1), (3,'2',false,2), (4,'2',true,5),
                   (5,'3',true,4), (6,'3',true,9), (7,'4',true,3), (8,'5',true,3),
                   (9,'6',true,1), (10,'39',true,8), (11,'40',true,8)) e(n,car,flag,day);
    `);
    await migrate(migration);

    const { vehicle } = prismaForPglite(db);
    const page = async (order: 'publicacao_desc' | 'relevancia', skip = 0) => {
      const rows = await vehicle.findMany({
        where: publicVehicleWhere(),
        orderBy: publicVehicleOrder(order),
        take: 30,
        skip,
      });
      return rows.map(({ id }: { id: string }) => id);
    };
    expect(await page('relevancia')).not.toContain('1');
    const latest = await page('publicacao_desc');
    expect(latest.slice(0, 7)).toEqual(['1', '2', '3', '5', '4', '6', '38']);
    expect(new Set([...latest, ...(await page('publicacao_desc', 30))]).size).toBe(38);

    const listing = (id: string) => vehicle.findUnique({ where: { id } });
    await db.exec(`UPDATE "Vehicle" SET "webPublished" = true WHERE id IN ('3', '38');`);
    expect((await listing('3')).webPublishedAt).toEqual(new Date('2021-01-05T00:00:00Z'));
    expect(await listing('38')).toMatchObject({ webPublishedAt: null, webPublished: true });
    await db.exec(`UPDATE "Vehicle" SET "webPublished" = false WHERE id = '3';`);
    expect(await page('publicacao_desc')).not.toContain('3');
    await db.exec(`UPDATE "Vehicle" SET "webPublished" = true WHERE id = '3';`);
    expect((await page('publicacao_desc'))[0]).toBe('3');
    expect((await listing('3')).publicSlug).toBe('test-3');
  } finally {
    await db.close();
  }
}, 30_000);
