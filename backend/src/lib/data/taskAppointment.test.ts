import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { taskCreateSchema, taskTimeSchema } from '@anm/types';
import {
  appointmentTimes,
  setAppointment,
  todayAgenda,
  supportsAppointments,
} from './taskAppointment.js';
import { taskDay } from '../server/taskDay.js';

const schema = readFileSync(
  new URL(
    '../../../prisma/migrations/20270101000100_task_appointment/migration.sql',
    import.meta.url,
  ),
  'utf8',
);

it('upgrades without changing whole days and keeps local midnight distinct from a missing time', async () => {
  const pg = new PGlite();
  const exec = (strings: TemplateStringsArray | Prisma.Sql, ...args: unknown[]) => {
    const query = 'sql' in strings ? strings : Prisma.sql(strings, ...(args as Prisma.Sql[]));
    return pg.query(query.text, query.values);
  };
  const db = {
    $queryRaw: async (...args: Parameters<typeof exec>) => (await exec(...args)).rows,
    $executeRaw: exec,
  } as unknown as Prisma.TransactionClient;
  try {
    await pg.exec(`CREATE TABLE "Task"(id text primary key, "dueDate" timestamp);
   INSERT INTO "Task" VALUES ('day','2027-03-28'),('call','2027-03-28');`);
    expect(await supportsAppointments(db)).toBe(false);
    expect(await setAppointment(db, 'call', '15:30')).toBe(false);
    expect(await appointmentTimes(db, ['day', 'call'])).toEqual(new Map());
    await pg.exec(schema);
    expect(await supportsAppointments(db)).toBe(true);
    await setAppointment(db, 'call', '15:30');
    expect(await appointmentTimes(db, ['day', 'call'])).toEqual(new Map([['call', '15:30']]));
    await setAppointment(db, 'call', '00:00');
    await pg.exec(`UPDATE "Task" SET "dueDate"='2027-10-31' WHERE id='call'`);
    expect(await appointmentTimes(db, ['call'])).toEqual(new Map([['call', '00:00']]));
    await expect(setAppointment(db, 'call', '24:05')).rejects.toThrow();
    await setAppointment(db, 'call', null);
    expect(await appointmentTimes(db, ['call'])).toEqual(new Map());
    expect((await pg.query('SELECT count(*)::int AS n FROM "Task"')).rows[0]).toEqual({ n: 2 });
  } finally {
    await pg.close();
  }
}, 20000);

it('keeps appointments in the Lisbon calendar even if older tasks fill the first 30 slots', () => {
  const { start, end } = taskDay(new Date('2027-06-10T23:10:00Z'));
  expect(start.toISOString().slice(0, 10)).toBe('2027-06-11');
  const row = { id: 'a', status: 'TODO', priority: 'LOW', dueDate: start, dueTime: null };
  const items = [
    { ...row, id: 'last', dueTime: '15:45' },
    row,
    { ...row, id: 'next', dueTime: '09:15' },
  ];
  expect(todayAgenda(items, start, end).map((t) => t.id)).toEqual(['next', 'last', 'a']);
  const older = Array.from({ length: 35 }, (_, i) => ({
    ...row,
    id: 'o' + i,
    dueDate: new Date(start.getTime() - 86400000),
  }));
  expect(
    todayAgenda([...older, ...items], start, end)
      .slice(8)
      .map((t) => t.id),
  ).toEqual(['next', 'last']);
  for (const time of ['1:30', '23:60', '24:00', '13:9'])
    expect(taskTimeSchema.safeParse(time).success).toBe(false);
  expect(taskCreateSchema.safeParse({ title: 'Ligar', dueTime: '15:45' }).success).toBe(false);
  expect(
    taskCreateSchema.safeParse({ title: 'Ligar', dueDate: '2027-06-11', dueTime: '15:45' }).success,
  ).toBe(true);
});
