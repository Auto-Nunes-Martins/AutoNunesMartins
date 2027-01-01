import { z } from 'zod';
import { PriorityEnum, RecurrenceEnum, TaskStatusEnum } from './enums.js';

export const taskTimeSchema = z
  .string()
  .regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/, 'Indique uma hora entre 00:00 e 23:59.');

export const taskCreateFields = z.object({
  title: z.string().min(1, 'Título obrigatório').max(160),
  description: z.string().max(6500).optional(),
  contactKey: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  status: TaskStatusEnum.default('TODO'),
  priority: PriorityEnum.default('MEDIUM'),
  assigneeId: z.string().optional(),
  startDate: z.coerce.date().optional(),
  dueDate: z.coerce.date().optional(),
  dueTime: taskTimeSchema.optional(),
  reminderDate: z.coerce.date().optional(),
  recurrence: RecurrenceEnum.default('NONE'),
});

export function validateTaskRecurrence(
  data: Pick<z.infer<typeof taskCreateFields>, 'recurrence' | 'dueDate' | 'dueTime'>,
  ctx: z.RefinementCtx,
) {
  if (data.dueTime && !data.dueDate) {
    ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'Escolha o dia da marcação.' });
  }
  // Recurring tasks need a dueDate — the day-of-month of that date is
  // what we shift forward each cycle, so without it we can't reschedule.
  if (data.recurrence !== 'NONE' && !data.dueDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dueDate'],
      message: 'Tarefas recorrentes precisam de uma data de prazo.',
    });
  }
}

export const taskCreateSchema = taskCreateFields.superRefine(validateTaskRecurrence);
export type TaskCreate = z.infer<typeof taskCreateSchema>;

// `.partial()` doesn't exist on ZodEffects, so we rebuild the base shape
// as partial here. The recurrence-needs-dueDate invariant is enforced in
// the service layer for updates, since it requires the existing task's
// state to know whether the resulting record will be valid.
const taskBaseShape = z.object({
  // Use the board revision for narrow edits as well as drag/drop. Existing
  // clients that have not loaded a revision can still submit a patch.
  expectedVersion: z.number().int().nonnegative().optional(),
  title: z.string().min(1, 'Título obrigatório').max(160),
  description: z.string().max(6500).optional(),
  status: TaskStatusEnum.optional(),
  priority: PriorityEnum.optional(),
  assigneeId: z.string().optional(),
  startDate: z.coerce.date().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  dueTime: taskTimeSchema.nullable().optional(),
  reminderDate: z.coerce.date().nullable().optional(),
  recurrence: RecurrenceEnum.optional(),
});

export const taskUpdateSchema = taskBaseShape.partial().extend({ id: z.string().min(1) });
export type TaskUpdate = z.infer<typeof taskUpdateSchema>;

export const taskStatusChangeSchema = z.object({
  id: z.string().min(1),
  status: TaskStatusEnum,
});
export type TaskStatusChange = z.infer<typeof taskStatusChangeSchema>;

const taskMoveAnchorSchema = z.object({
  id: z.string().min(1).max(100),
  version: z.number().int().nonnegative(),
});

/** Neighbours are from the visible projection, never an entire client-supplied board. */
export const taskMoveSchema = z
  .object({
    status: TaskStatusEnum,
    expectedVersion: z.number().int().nonnegative(),
    before: taskMoveAnchorSchema.nullable(),
    after: taskMoveAnchorSchema.nullable(),
  })
  .strict()
  .refine(
    (move) => !move.before || !move.after || move.before.id !== move.after.id,
    'Os vizinhos da tarefa têm de ser distintos.',
  );
export type TaskMove = z.infer<typeof taskMoveSchema>;
