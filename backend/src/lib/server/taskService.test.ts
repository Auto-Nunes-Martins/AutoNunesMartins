import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Compile dependencies during collection, before per-test fake clocks start.
import './taskService.js';

const mocks = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  queryRaw: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  emitActivity: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}));

vi.mock('../../db.js', () => ({
  prisma: {
    task: { deleteMany: mocks.deleteMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock('../data/activity.js', () => ({ emitActivity: mocks.emitActivity }));
vi.mock('../../logger.js', () => ({ logger: { warn: mocks.warn, info: mocks.info } }));

// Local dates exercise the same local-midnight policy as the production helper.
const sunday = new Date(2026, 9, 11);
const tuesday = new Date(2026, 9, 13, 12);
const actor = { actorId: 'actor', actorName: 'Test actor' };

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(tuesday);
  mocks.deleteMany.mockResolvedValue({ count: 0 });
  mocks.transaction.mockImplementation(async (callback) =>
    callback({
      $queryRaw: mocks.queryRaw,
      opportunity: { findUnique: async () => null },
      task: {
        deleteMany: mocks.deleteMany,
        create: mocks.create,
        findUnique: mocks.findUnique,
        findFirst: mocks.findFirst,
        findMany: mocks.findMany,
        update: mocks.update,
      },
    }),
  );
  mocks.create.mockImplementation(async ({ data }) => ({ id: 'created', ...data }));
  mocks.findFirst.mockResolvedValue(null);
  mocks.findMany.mockResolvedValue([]);
  mocks.update.mockImplementation(async ({ data }) => ({ id: 'task', title: 'Task', ...data }));
});

afterEach(() => vi.useRealTimers());

it('previews a request without writing and consumes it only with a confirmed task', async () => {
  const { getContactTaskDraft } = await import('./contactTaskDraft.js');
  const { createTask } = await import('./taskService.js');
  const key = 'f'.repeat(64);
  const vehicle = { id: 'one-bmw', brand: 'BMW', model: '320d' };
  const contact = {
    name: 'Ana',
    subject: 'Marcar uma visita',
    message: 'Pode ser sábado?',
    email: 'ana@example.org',
    page: '/viaturas/bmw',
    vehicleId: vehicle.id,
  };
  let stored: typeof contact | null = contact;
  const tx = {
    $queryRaw: mocks.queryRaw,
    vehicle: { findUnique: vi.fn().mockResolvedValue(vehicle) },
    contactSendAttempt: {
      findFirst: vi.fn().mockImplementation(() => (stored ? { taskDraft: stored } : null)),
      update: vi.fn().mockImplementation(() => {
        stored = null;
      }),
    },
    task: { create: mocks.create, findFirst: mocks.findFirst },
  };
  mocks.transaction.mockImplementation(async (callback) => callback(tx));
  const reader = tx as unknown as Parameters<typeof getContactTaskDraft>[0];
  expect(await getContactTaskDraft(reader, 'invalid')).toBeNull();
  expect(tx.contactSendAttempt.findFirst).not.toHaveBeenCalled();
  expect(await getContactTaskDraft(reader, key)).toMatchObject({
    title: 'Combinar visita · Ana',
    vehicle,
    description: expect.stringContaining('Pode ser sábado?'),
  });
  expect(tx.contactSendAttempt.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { key, status: 'sent', expiresAt: { gt: expect.any(Date) } },
    }),
  );
  expect(mocks.create).not.toHaveBeenCalled();
  expect(tx.contactSendAttempt.update).not.toHaveBeenCalled();
  const task = {
    title: 'Telefonar à Ana',
    status: 'TODO',
    priority: 'MEDIUM',
    recurrence: 'NONE',
    contactKey: key,
  } as const;
  await createTask(task, actor);
  expect(mocks.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ title: task.title, vehicleId: vehicle.id }),
  });
  await expect(createTask(task, actor)).rejects.toThrow('já foi utilizado ou expirou');
  expect(mocks.create).toHaveBeenCalledTimes(1);
  tx.contactSendAttempt.findFirst.mockResolvedValue({
    taskDraft: { ...contact, vehicleId: null, page: '/quem-somos', subject: 'Informações gerais' },
  });
  expect(await getContactTaskDraft(reader, key)).toMatchObject({
    title: 'Responder ao pedido de informações · Ana',
    vehicle: null,
  });
});
describe('search invalidation at the transaction boundary', () => {
  const mutations = ['create', 'update', 'status', 'move', 'delete'] as const;
  it.each(mutations)(
    'invalidates cached and in-flight search only after %s commits',
    async (kind) => {
      const service = await import('./taskService.js');
      const { cache } = await import('../data/cache.js');
      cache.clearAll();
      cache.set('search:cached', 'old', 60_000);
      let finishRead!: (value: string) => void;
      const oldRead = cache.wrap(
        'search:pending',
        60_000,
        () =>
          new Promise<string>((resolve) => {
            finishRead = resolve;
          }),
      );
      let commit!: (value: { id: string }) => void;
      mocks.transaction.mockImplementation(
        () =>
          new Promise<{ id: string }>((resolve) => {
            commit = resolve;
          }),
      );
      const action =
        kind === 'create'
          ? service.createTask({ title: 'Fixture' }, actor)
          : kind === 'update'
            ? service.updateTask('task', { assigneeId: null }, actor)
            : kind === 'status'
              ? service.changeTaskStatus('task', 'DONE', actor)
              : kind === 'move'
                ? service.moveTask('task', { status: 'TODO', expectedVersion: 1 }, actor)
                : service.deleteTask('task', actor);
      expect(cache.get('search:cached')).toBe('old');
      commit({ id: 'created' });
      await action;
      expect(cache.get('search:cached')).toBeUndefined();
      finishRead('stale');
      await oldRead;
      expect(cache.get('search:pending')).toBeUndefined();
    },
  );

  it('keeps valid cached results when the transaction rolls back', async () => {
    const service = await import('./taskService.js');
    const { cache } = await import('../data/cache.js');
    cache.set('search:valid', 'current', 60_000);
    mocks.transaction.mockRejectedValueOnce(new Error('rolled back'));
    await expect(service.updateTask('task', { title: 'Fixture' }, actor)).rejects.toThrow(
      'rolled back',
    );
    expect(cache.get('search:valid')).toBe('current');
  });
});

describe('weekly completed-task cleanup', () => {
  it('deletes only DONE history strictly before Sunday, preserving recent, boundary and undated tasks after restart', async () => {
    const rows = [
      { id: 'old', status: 'DONE', completedAt: new Date(sunday.getTime() - 1) },
      { id: 'boundary', status: 'DONE', completedAt: sunday },
      { id: 'recent', status: 'DONE', completedAt: tuesday },
      { id: 'undated', status: 'DONE', completedAt: null },
      { id: 'unfinished', status: 'TODO', completedAt: new Date(2026, 8, 1) },
    ];
    mocks.deleteMany.mockImplementation(async ({ where }) => {
      // This fake models SQL's null exclusion for a strict timestamp comparison.
      const deleted = rows.filter(
        (row) =>
          row.status === where.status &&
          (!where.completedAt ||
            (row.completedAt !== null && row.completedAt < where.completedAt.lt)),
      );
      for (const row of deleted) rows.splice(rows.indexOf(row), 1);
      return { count: deleted.length };
    });
    let service = await import('./taskService.js');
    expect(await service.purgeStaleCompletedTasks()).toBe(1);
    expect(rows.map((row) => row.id)).toEqual(['boundary', 'recent', 'undated', 'unfinished']);
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { status: 'DONE', completedAt: { lt: sunday } },
    });
    expect(await service.purgeStaleCompletedTasks()).toBe(0);
    expect(mocks.deleteMany).toHaveBeenCalledTimes(1);

    vi.resetModules(); // A process restart loses the in-memory guard.
    service = await import('./taskService.js');
    expect(await service.purgeStaleCompletedTasks()).toBe(0);
    expect(mocks.deleteMany).toHaveBeenCalledTimes(2);
    expect(rows.map((row) => row.id)).toEqual(['boundary', 'recent', 'undated', 'unfinished']);
  });

  it('shares an in-flight cleanup across concurrent list requests', async () => {
    let finish!: (value: { count: number }) => void;
    mocks.deleteMany.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { purgeStaleCompletedTasks } = await import('./taskService.js');
    const first = purgeStaleCompletedTasks();
    const second = purgeStaleCompletedTasks();
    expect(second).toBe(first);
    finish({ count: 3 });
    expect(await Promise.all([first, second])).toEqual([3, 3]);
    expect(await purgeStaleCompletedTasks()).toBe(0);
    expect(mocks.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('swallows and logs a database failure, then retries the same boundary', async () => {
    const failure = new Error('database unavailable');
    mocks.deleteMany.mockRejectedValueOnce(failure).mockResolvedValueOnce({ count: 2 });
    const { purgeStaleCompletedTasks } = await import('./taskService.js');
    expect(await purgeStaleCompletedTasks()).toBe(0);
    expect(mocks.warn).toHaveBeenCalledWith({ err: failure }, expect.any(String));
    expect(await purgeStaleCompletedTasks()).toBe(2);
    expect(mocks.deleteMany).toHaveBeenCalledTimes(2);
  });

  it('runs again for the new Sunday when an in-flight cleanup crosses midnight', async () => {
    const saturday = new Date(2026, 9, 17, 23, 59);
    const nextSunday = new Date(2026, 9, 18);
    vi.setSystemTime(saturday);
    let finish!: (value: { count: number }) => void;
    mocks.deleteMany.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { purgeStaleCompletedTasks } = await import('./taskService.js');
    const first = purgeStaleCompletedTasks();
    vi.setSystemTime(new Date(2026, 9, 18, 0, 1));
    finish({ count: 0 });
    await first;
    await purgeStaleCompletedTasks();
    expect(mocks.deleteMany).toHaveBeenNthCalledWith(1, {
      where: { status: 'DONE', completedAt: { lt: sunday } },
    });
    expect(mocks.deleteMany).toHaveBeenNthCalledWith(2, {
      where: { status: 'DONE', completedAt: { lt: nextSunday } },
    });
  });
});

describe('completion timestamps', () => {
  it('schedules a late weekly task after today, shifting its start and reminder by the same cycles', async () => {
    const { changeTaskStatus } = await import('./taskService.js');
    mocks.findUnique.mockResolvedValueOnce({
      id: 'task',
      title: 'Tarefa semanal',
      status: 'TODO',
      recurrence: 'WEEKLY',
      dueDate: new Date(2026, 8, 29),
      startDate: new Date(2026, 8, 26),
      reminderDate: new Date(2026, 8, 28),
    });

    const result = await changeTaskStatus('task', 'DONE', actor);

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task' },
        data: expect.objectContaining({ status: 'DONE' }),
      }),
    );
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.create.mock.calls[0][0].data).toMatchObject({
      title: 'Tarefa semanal',
      status: 'TODO',
      recurrenceParentId: 'task',
      startDate: new Date(2026, 9, 17),
      reminderDate: new Date(2026, 9, 19),
      dueDate: new Date(2026, 9, 20),
    });
    expect(result.nextOccurrenceDate).toBe(new Date(2026, 9, 20).toISOString());
  });

  it('dates tasks created as DONE and leaves new TODO tasks undated', async () => {
    const { createTask } = await import('./taskService.js');
    await createTask({ title: 'Done task', status: 'DONE' }, actor);
    await createTask({ title: 'New task' }, actor);
    expect(mocks.create.mock.calls[0][0].data.completedAt).toEqual(tuesday);
    expect(mocks.create.mock.calls[1][0].data.completedAt).toBeNull();
  });

  it('sets completion time on DONE and clears it when reopened', async () => {
    const { changeTaskStatus } = await import('./taskService.js');
    mocks.findUnique.mockResolvedValueOnce({
      id: 'task',
      title: 'Task',
      status: 'TODO',
      recurrence: 'NONE',
      completedAt: null,
    });
    expect(await changeTaskStatus('task', 'DONE', actor)).toMatchObject({
      nextCleanupDate: '2026-10-18',
    });
    expect(mocks.update.mock.calls[0][0].data).toMatchObject({
      status: 'DONE',
      completedAt: tuesday,
    });
    mocks.findUnique.mockResolvedValueOnce({
      id: 'task',
      title: 'Task',
      status: 'DONE',
      recurrence: 'NONE',
      completedAt: tuesday,
    });
    await changeTaskStatus('task', 'TODO', actor);
    expect(mocks.update.mock.calls[1][0].data).toMatchObject({ status: 'TODO', completedAt: null });
  });

  it('reports the cleanup after a Sunday completion independently of the recurring date', async () => {
    const { moveTask } = await import('./taskService.js');
    vi.setSystemTime(new Date(2026, 9, 18, 12));
    mocks.findUnique.mockResolvedValueOnce({
      id: 'task',
      title: 'Task',
      status: 'TODO',
      boardVersion: 1,
      recurrence: 'MONTHLY',
      dueDate: new Date(2026, 9, 15, 12),
      completedAt: null,
    });
    const result = await moveTask('task', { status: 'DONE', expectedVersion: 1 }, actor);
    expect(result).toMatchObject({ spawnedTaskId: 'created', nextCleanupDate: '2026-10-25' });
    expect(new Date(result.nextOccurrenceDate!).getDate()).toBe(15);
  });
});
