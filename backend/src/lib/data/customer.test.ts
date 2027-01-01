import { PGlite } from '@electric-sql/pglite';
import { it, expect } from 'vitest';
import { customerDirectoryQuery, type ListCustomersParams } from './customer.js';

it('keeps accents, formatted phone numbers, cancelled sales and explicit links consistent across directory pages', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
   CREATE TABLE "Customer"(id text primary key,name text,phone text,email text,nif text,"createdAt" int,"lastContactDate" int);
   CREATE TABLE "Opportunity"("customerId" text,state text);
   CREATE TABLE "Sale"("customerId" text,"deliveryStatus" text,"cancelledAt" int);
   INSERT INTO "Customer" VALUES
    ('b','Inês  Moura','000 405 578','comum@example.invalid','900000001',1,5),
    ('a','João','000000000','comum@example.invalid','900000003',1,null),
    ('c','Inês MOURA','+351 000-111-444',null,'900000004',1,8);
   INSERT INTO "Opportunity" VALUES ('b','OPEN'),('b','OPEN'),('c','WON'),(null,'OPEN');
   INSERT INTO "Sale" VALUES ('a','PENDING',1),('a','DELIVERED',null),('b','SCHEDULED',null),('c','PENDING',null);`);
    async function run(params: ListCustomersParams, offset = 0, limit = 25) {
      const sql = customerDirectoryQuery(params, offset, limit);
      const result = await db.query<{ ids: string[]; total: number }>(sql.text, sql.values);
      return result.rows[0];
    }
    expect(await run({ q: '  INES  moura ' })).toEqual({ ids: ['b', 'c'], total: 2 });
    expect(await run({ q: 'joÃo' })).toEqual({ ids: ['a'], total: 1 });
    expect(await run({ q: '000 111-444' })).toEqual({ ids: ['c'], total: 1 });
    expect(await run({ q: '900 000 001' })).toEqual({ ids: ['b'], total: 1 });
    expect(await run({ q: '%' })).toEqual({ ids: [], total: 0 });
    expect(await run({ q: 'COMUM@', scope: 'requests' })).toEqual({ ids: ['b'], total: 1 });
    expect(await run({ scope: 'delivery' })).toEqual({ ids: ['b', 'c'], total: 2 });
    expect(await run({ scope: 'delivery', q: 'joao' })).toEqual({ ids: [], total: 0 });
    expect(await run({ sortBy: 'lastContactDate' })).toEqual({ ids: ['c', 'b', 'a'], total: 3 });
    expect(await run({}, 1, 1)).toEqual({ ids: ['b'], total: 3 });
    expect(await run({}, 3, 1)).toEqual({ ids: [], total: 3 });
  } finally {
    await db.close();
  }
}, 20000);
