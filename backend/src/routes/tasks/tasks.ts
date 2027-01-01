import { asyncHandler } from '../../middleware/asyncHandler.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  PriorityEnum,
  TaskStatusEnum,
  taskCreateSchema,
  taskUpdateSchema,
  taskMoveSchema,
} from '@anm/types';
import { prisma } from '../../db.js';
import { getTaskByIdForActor, listAllTasks, type TaskScope } from '../../lib/data/task.js';
import {
  TaskNotFound,
  TaskValidationError,
  changeTaskStatus,
  createTask,
  deleteTask,
  purgeStaleCompletedTasks,
  updateTask,
  moveTask,
  TaskBoardConflict,
} from '../../lib/server/taskService.js';
import { requireUser, type AuthedRequest } from '../../middleware/clerk.js';
import { getContactTaskDraft } from '../../lib/server/contactTaskDraft.js';
import { param } from '../../lib/http.js';

const router = Router();

const ScopeEnum = z.enum(['all', 'mine', 'general']);

const listQuerySchema = z.object({
  attention: z.enum(['due', 'reminders']).optional(),
  status: TaskStatusEnum.optional(),
  priority: PriorityEnum.optional(),
  assigneeId: z.string().optional(),
  dueBefore: z.coerce.date().optional(),
  dueAfter: z.coerce.date().optional(),
  q: z.string().optional(),
  scope: ScopeEnum.optional(),
  order: z.enum(['board', 'priority']).optional(),
  /**
   * When true, include recurring tasks currently in DONE-standby
   * (waiting for their next occurrence date). Default false hides them.
   */
  showScheduled: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

const statusChangeSchema = z.object({
  status: TaskStatusEnum,
});

/**
 * Fetch a task only if it's visible to `actorId`. Returns null when the task
 * either doesn't exist OR exists but isn't accessible — we don't differentiate
 * to avoid leaking the existence of other users' tasks.
 */
async function loadVisibleTask(taskId: string, actorId: string) {
  return getTaskByIdForActor(prisma, taskId, actorId);
}

router.get(
  '/',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Load the board after this week's deletions have committed.
    await purgeStaleCompletedTasks();

    const items = await listAllTasks(prisma, {
      ...parsed.data,
      scope: (parsed.data.scope as TaskScope | undefined) ?? 'all',
      actorId: req.user.id,
    });
    res.json({ items });
  }),
);

router.get(
  '/contact-drafts/:key',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const draft = await getContactTaskDraft(prisma, param(req, 'key'));
    if (!draft) {
      res.status(404).json({ error: 'Este pedido já foi utilizado ou expirou.' });
      return;
    }
    res.json(draft);
  }),
);

router.get(
  '/:id',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const task = await loadVisibleTask(param(req, 'id'), req.user.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  }),
);

router.post(
  '/',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = taskCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const created = await createTask(parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof TaskValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  '/:id',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = taskUpdateSchema.omit({ id: true }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const existing = await loadVisibleTask(param(req, 'id'), req.user.id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    try {
      await updateTask(param(req, 'id'), parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof TaskBoardConflict) {
        res.status(409).json({ error: err.message });
        return;
      }
      if (err instanceof TaskNotFound) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      if (err instanceof TaskValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  '/:id/status',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = statusChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const existing = await loadVisibleTask(param(req, 'id'), req.user.id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    try {
      const result = await changeTaskStatus(param(req, 'id'), parsed.data.status, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof TaskNotFound) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  '/:id/move',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const parsed = taskMoveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    try {
      const result = await moveTask(param(req, 'id'), parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof TaskNotFound) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      if (error instanceof TaskBoardConflict) {
        res.status(409).json({ error: error.message });
        return;
      }
      if (error instanceof TaskValidationError) {
        res.status(400).json({ error: error.message });
        return;
      }
      throw error;
    }
  }),
);

router.delete(
  '/:id',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const existing = await loadVisibleTask(param(req, 'id'), req.user.id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    try {
      await deleteTask(param(req, 'id'), {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof TaskNotFound) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      throw err;
    }
  }),
);

export default router;
