import { expect, it } from 'vitest';
import { agendaRows, agendaToday } from './agenda';
it('uses Lisbon calendar days and keeps the oldest outstanding deadline before undated and completed work', () => {
  const today = agendaToday(new Date('2027-07-14T23:10:00Z'));
  expect(today).toBe('2027-07-15');
  const t = { priority: 'HIGH', status: 'TODO', dueDate: '2027-07-15T00:00:00Z' } as const;
  const ranked = agendaRows(
    [
      { ...t, id: 'e' },
      { ...t, id: 'd', priority: 'URGENT' },
      { ...t, id: 'b', dueDate: null },
      { ...t, id: 'f', status: 'DONE', dueDate: '2027-06-02' },
      { ...t, id: 'a', dueDate: '2027-07-14' },
      { ...t, id: 'c' },
      { ...t, id: 'g', dueDate: '2027-07-18' },
    ],
    today,
  );
  expect(ranked.map((r) => r.task.id)).toEqual(['a', 'd', 'c', 'e', 'g', 'b', 'f']);
  expect(ranked[1]?.label).toBe('Hoje');
});
