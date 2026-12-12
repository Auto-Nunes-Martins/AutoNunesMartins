import { PGlite } from '@electric-sql/pglite';
import { matchBuyers } from '@anm/types';
import { expect, it } from 'vitest';
import { buyerSearchSql } from './buyerSearch.js';

it('matches the immediate picker and ranks the full directory before pagination', async () => {
  const db = new PGlite();
  const contacts = [
    {
      id: 'a',
      name: 'André Dias',
      nif: '201000000',
      phone: '00351 910 000 111',
      email: 'diogo@example.test',
    },
    { id: 'd', name: 'Diogo', nif: '219000000', phone: '+351 920 000 123', email: null },
    { id: 'm', name: 'Maria Diogo', nif: '221900000', phone: '910000222', email: null },
  ];
  try {
    await db.exec(
      'CREATE TABLE "Customer"(id text, name text, nif text, phone text, email text); CREATE TABLE "Sale"("customerId" text, "cancelledAt" timestamp)',
    );
    for (const c of contacts) {
      await db.query('INSERT INTO "Customer" VALUES ($1,$2,$3,$4,$5)', [
        c.id,
        c.name,
        c.nif,
        c.phone,
        c.email,
      ]);
    }
    async function search(q: string) {
      const query = buyerSearchSql(q);
      return (await db.query<{ id: string; total: number }>(query.text, query.values)).rows;
    }
    const cases: [string, string[]][] = [
      ['D', ['d']],
      ['di', ['d', 'a', 'm']],
      ['andre', ['a']],
      ['Diogo', ['d', 'm']],
      ['219', ['d']],
      ['PT 219 000 000', ['d']],
      ['920 000', ['d']],
      ['+351 920', ['d']],
      ['00351 910', ['a']],
      ['diogo@', ['a']],
      ['%', []],
    ];
    for (const [q, ids] of cases) {
      expect(
        matchBuyers(contacts, q).map((c) => c.id),
        q,
      ).toEqual(ids);
      expect(
        (await search(q)).map((c) => c.id),
        q,
      ).toEqual(ids);
    }
    await db.exec(
      `INSERT INTO "Customer"(id, name) SELECT n::text, 'Ana Diogo ' || n FROM generate_series(1,60) n`,
    );
    const page = await search('diogo');
    expect(page).toHaveLength(50);
    expect(page[0]).toMatchObject({ id: 'd', total: 62 });
  } finally {
    await db.close();
  }
}, 30000);
