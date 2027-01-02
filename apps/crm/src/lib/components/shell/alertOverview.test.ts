import { describe, expect, it } from 'vitest';
import { currentAlerts } from './alertOverview';

const totals = { stockAged: 1, draftVehicles: 1, tasksDueOrOverdue: 4, remindersToday: 2 };
const dueDate = '2027-01-02T00:00:00.000Z';
const shared = { id: 'both', label: 'Recolher documentos', dueDate, dueTime: '15:30' };

describe('alertas da agenda', () => {
  it('preserves both reasons, distinguishes different ids and does not infer a time for a date', () => {
    const result = currentAlerts({
      ...totals,
      dueItems: [
        shared,
        { id: 'late', label: 'Recolher documentos', dueDate: '2026-12-29T00:00:00.000Z' },
        { id: 'today', label: 'Recolher documentos', dueDate },
        { id: 'early', label: 'Chamada', dueDate, dueTime: '09:15' },
      ],
      reminderItems: [shared, { id: 'next', label: 'Preparar campanha' }],
    });
    expect(result.actions).toBe(5);
    expect(result.due.map((item) => item.id)).toEqual(['late', 'early', 'both', 'today']);
    expect(result.due[2]?.alsoReminder).toBe(true);
    expect(result.due[3]?.dueTime).toBeUndefined();
    expect(result.later.map((item) => item.id)).toEqual(['next']);
  });
  it('keeps totals without item ids in a legacy payload', () => {
    expect(currentAlerts(totals)).toMatchObject({ actions: 6, overlap: 0 });
    expect(currentAlerts(undefined)).toMatchObject({ actions: 0, overlap: 0, due: [], later: [] });
  });
});
