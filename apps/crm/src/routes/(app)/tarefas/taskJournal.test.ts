import { describe, expect, it } from 'vitest';
import { describeTaskEvent, taskEventType } from './taskJournal';

describe('activity on the tasks board', () => {
  it('only accepts the three task activity types fetched by this page', () => {
    expect(taskEventType(null)).toBe('');
    expect(taskEventType('SALE_CREATED')).toBe('');
    expect(taskEventType('TASK_COMPLETED,SALE_CREATED')).toBe('');
    expect(taskEventType('TASK_COMPLETED')).toBe('TASK_COMPLETED');
  });

  it('retains the exact title while showing the recorded move in Portuguese', () => {
    const item = describeTaskEvent({
      type: 'TASK_STATUS_CHANGED',
      message: 'Estado alterado: DONE → TODO (Registo (IMT) · Ana)',
    });
    expect(item).toEqual({
      title: 'Registo (IMT) · Ana',
      action: 'Concluída → A fazer',
      removed: false,
    });
  });

  it('distinguishes a title from a recorded action, including deleted tasks', () => {
    expect(describeTaskEvent({ type: 'TASK_COMPLETED', message: 'Confirmar a entrega' })).toEqual({
      title: 'Confirmar a entrega',
      action: 'Tarefa concluída',
      removed: false,
    });
    expect(
      describeTaskEvent({
        type: 'TASK_CREATED',
        message: 'Tarefa criada: Tarefa eliminada: teste',
      }),
    ).toEqual({
      title: 'Tarefa eliminada: teste',
      action: 'Tarefa criada',
      removed: false,
    });
    expect(
      describeTaskEvent({
        type: 'TASK_STATUS_CHANGED',
        message: 'Tarefa eliminada: Alinhar a direção',
      }),
    ).toEqual({
      title: 'Alinhar a direção',
      action: 'Tarefa eliminada',
      removed: true,
    });
    expect(
      describeTaskEvent({ type: 'TASK_STATUS_CHANGED', message: 'Estado alterado: campo antigo' })
        .title,
    ).toBe('Estado alterado: campo antigo');
  });
});
