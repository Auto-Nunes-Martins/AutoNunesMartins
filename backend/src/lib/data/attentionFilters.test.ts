import { describe, expect, it, vi } from 'vitest';
vi.mock('./appSettings.js', () => ({ appSettings: { stockAgingDays: vi.fn() } }));
import { buildVehicleWhere } from './vehicle.js';
import { activeTaskWhere, buildTaskWhere, taskAttentionWhere } from './task.js';

describe('dashboard attention filters', () => {
  const now = new Date('2026-10-15T14:30:00Z');
  it('uses the configured stock age and limits the result to available stock', () => {
    expect(buildVehicleWhere({ agedStock: true, q: 'BMW' }, now, 45)).toMatchObject({
      status: { not: 'RETURNED' },
      AND: [
        { status: 'AVAILABLE' },
        { acquisitionDate: { lt: new Date(now.getTime() - 45 * 86_400_000) } },
      ],
      OR: expect.arrayContaining([{ brand: { contains: 'BMW', mode: 'insensitive' } }]),
    });
  });
  it('does not add an age cutoff to ordinary stock lists', () => {
    expect(buildVehicleWhere({}, now)).not.toHaveProperty('AND');
  });
  it('includes every unfinished task due through the end of today', () => {
    expect(taskAttentionWhere('due', now)).toEqual({
      status: { not: 'DONE' },
      dueDate: { lte: new Date('2026-10-15T23:59:59.999Z') },
    });
  });
  it('selects reminders for today independently of their due date', () => {
    expect(taskAttentionWhere('reminders', now)).toEqual({
      status: { not: 'DONE' },
      reminderDate: {
        gte: new Date('2026-10-15T00:00:00Z'),
        lte: new Date('2026-10-15T23:59:59.999Z'),
      },
    });
  });
  it('uses the Lisbon date near midnight during daylight saving time', () => {
    const summer = new Date('2026-06-30T23:10:00Z');
    expect(taskAttentionWhere('reminders', summer).reminderDate).toEqual({
      gte: new Date('2026-07-01T00:00:00.000Z'),
      lte: new Date('2026-07-01T23:59:59.999Z'),
    });
  });
  it('matches the personal and general agenda across Lisbon midnight without changing the legacy count', () => {
    const summer = new Date('2026-06-30T23:10:00Z');
    const agenda = activeTaskWhere('actor-a', false, summer);
    expect(agenda).toEqual({
      AND: [buildTaskWhere({ actorId: 'actor-a' }, summer), { status: { not: 'DONE' } }],
    });
    expect(agenda.AND).toContainEqual({
      AND: [
        {},
        {
          NOT: {
            AND: [
              { status: 'TODO' },
              { recurrence: { not: 'NONE' } },
              { dueDate: { gt: new Date('2026-07-01T23:59:59.999Z') } },
            ],
          },
        },
        { OR: [{ assigneeId: null }, { assigneeId: 'actor-a' }] },
      ],
    });
    expect(activeTaskWhere('actor-b', true, summer)).toEqual({
      AND: [
        { AND: [{}, { OR: [{ assigneeId: null }, { assigneeId: 'actor-b' }] }] },
        { status: { not: 'DONE' } },
      ],
    });
  });
  it('retains the requesting user visibility restriction when filtering reminders', () => {
    const where = buildTaskWhere({ attention: 'reminders', actorId: 'admin-a', q: 'seguro' });
    expect(where.AND).toEqual(
      expect.arrayContaining([
        { OR: [{ assigneeId: null }, { assigneeId: 'admin-a' }] },
        expect.objectContaining({ status: { not: 'DONE' }, reminderDate: expect.any(Object) }),
        expect.objectContaining({
          OR: expect.arrayContaining([{ title: { contains: 'seguro', mode: 'insensitive' } }]),
        }),
      ]),
    );
  });
});
