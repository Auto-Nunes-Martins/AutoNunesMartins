import { describe, expect, it } from 'vitest';
import { localMinute, appointmentState, todayLabel } from './lisbonClock';
import { agendaRows } from './agenda';
describe('hora combinada em Lisboa', () => {
  it('muda no minuto certo, inclusive no horário de verão, sem começar o dia pelo fuso do dispositivo', () => {
    const due = { dueDate: '2027-07-14T00:00:00Z', dueTime: '15:30' };
    const minute = (m: string) => localMinute(new Date('2027-07-14T14:' + m + ':00Z'));
    expect(appointmentState(due, minute('29'))).toBe('next');
    expect(appointmentState(due, minute('30'))).toBe('now');
    expect(todayLabel(appointmentState(due, minute('31')))).toBe('Hora passada');
    expect(localMinute(new Date('2027-07-14T23:00:00Z'))).toEqual({
      day: '2027-07-15',
      hour: '00:00',
    });
  });
  it('não infere uma hora do prazo, do dia anterior nem de um trabalho concluído', () => {
    const clock = { day: '2027-01-01', hour: '23:59' };
    expect(appointmentState({ dueDate: clock.day }, clock)).toBeUndefined();
    expect(appointmentState({ dueDate: '2026-12-31', dueTime: '00:00' }, clock)).toBeUndefined();
    expect(
      appointmentState({ dueDate: clock.day, dueTime: '00:00', status: 'DONE' }, clock),
    ).toBeUndefined();
    expect(appointmentState({ dueDate: clock.day, dueTime: '00:00' }, clock)).toBe('past');
  });
  it('mantém a sequência por hora e o desempate por prioridade e id, sem mover o quadro', () => {
    const common = { priority: 'HIGH', status: 'TODO', dueDate: '2027-01-01' } as const;
    const rows = [
      { ...common, id: 'z' },
      { ...common, id: 'c', dueTime: '15:30' },
      { ...common, id: 'b', dueTime: '15:30' },
      { ...common, id: 'd', priority: 'URGENT' as const, dueTime: '15:30' },
      { ...common, id: 'a', dueTime: '14:30' },
    ];
    expect(agendaRows(rows, common.dueDate).map((x) => x.task.id)).toEqual([
      'a',
      'd',
      'b',
      'c',
      'z',
    ]);
    expect(rows[0]?.id).toBe('z');
  });
});
