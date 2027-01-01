import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';

type Reader = Prisma.TransactionClient | PrismaClient;
type Schedule = { taskId: string; localTime: string };

// A read from a pre-migration installation must never invent a time or break
// the existing agenda. A requested time, in contrast, must be saved or fail.
export async function supportsAppointments(db: Reader) {
  const rows = await db.$queryRaw<
    { installed: boolean }[]
  >`SELECT to_regclass('"TaskAppointment"') IS NOT NULL AS installed`;
  return rows?.[0]?.installed === true;
}

export async function appointmentTimes(db: Reader, ids: string[], enabled?: boolean) {
  const times = new Map<string, string>();
  if (!ids.length || !(enabled ?? (await supportsAppointments(db)))) return times;
  const rows = await db.$queryRaw<
    Schedule[]
  >`SELECT "taskId","localTime" FROM "TaskAppointment" WHERE "taskId" IN (${Prisma.join(ids)})`;
  for (const row of rows) times.set(row.taskId, row.localTime);
  return times;
}

export async function addAppointmentTimes<T extends { id: string; dueDate: Date | null }>(
  db: Reader,
  rows: T[],
) {
  const times = await appointmentTimes(
    db,
    rows.filter((t) => t.dueDate).map((t) => t.id),
  );
  return rows.map((t) => ({ ...t, dueTime: t.dueDate ? (times.get(t.id) ?? null) : null }));
}

// The caller already checked visibility and locked the task board. The clock
// is a Lisbon wall time, never an offset from UTC midnight or a notification.
export async function setAppointment(
  tx: Prisma.TransactionClient,
  taskId: string,
  time: string | null,
) {
  if (!(await supportsAppointments(tx))) return !time;
  if (time) {
    await tx.$executeRaw`INSERT INTO "TaskAppointment" ("taskId","localTime") VALUES (${taskId}, ${time})
      ON CONFLICT ("taskId") DO UPDATE SET "localTime"=EXCLUDED."localTime"`;
  } else {
    await tx.$executeRaw`DELETE FROM "TaskAppointment" WHERE "taskId"=${taskId}`;
  }
  return true;
}

// Do not truncate before sorting. Preserve the existing order within a day
// without times, and include every appointment today even on busy mornings.
type DueRow = {
  id: string;
  priority: string;
  status: string;
  dueDate: Date | null;
  dueTime: string | null;
};
const priorityRank: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
export function todayAgenda<T extends DueRow>(rows: T[], start: Date, end: Date): T[] {
  const group = (task: T) =>
    task.dueDate && task.dueDate < start ? 0 : task.dueDate && task.dueDate <= end ? 1 : 2;
  return rows
    .sort((a, b) => {
      const segment = group(a) - group(b);
      if (segment) return segment;
      if (group(a) === 1 && (a.dueTime || b.dueTime)) {
        const time = (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99');
        if (time) return time;
      }
      const progress = Number(b.status === 'IN_PROGRESS') - Number(a.status === 'IN_PROGRESS');
      const priority = (priorityRank[a.priority] ?? 99) - (priorityRank[b.priority] ?? 99);
      const date = (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity);
      return progress || priority || date;
    })
    .filter((task, i) => i < 8 || (group(task) === 1 && task.dueTime));
}
