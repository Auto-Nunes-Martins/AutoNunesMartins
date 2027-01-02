import { it, expect } from 'vitest';
import { humanEvent } from './humanEvent';

it('decodes transitions from the journal without changing what the operator wrote', () => {
  expect(humanEvent('Estado alterado: IN_PROGRESS → TODO (Fotografar o Golf)')).toBe(
    'Voltou a pôr «Fotografar o Golf» em «A fazer»',
  );
  expect(humanEvent('Estado alterado: TODO → IN_PROGRESS (Chamada (cliente))')).toBe(
    'Iniciou a tarefa «Chamada (cliente)»',
  );
  expect(humanEvent('Estado alterado: SOLD → DELIVERED (Mazda CX-30)')).toBe(
    'Mazda CX-30 · Vendida → Entregue',
  );
  expect(humanEvent('Entrega actualizada · Mazda CX-30 → DELIVERED')).toBe(
    'Entrega atualizada · Mazda CX-30 → Entregue',
  );
  for (const text of [
    'Nota do cliente → DELIVERED',
    'Tarefa criada: TODO → IN_PROGRESS',
    'O manual diz DONE',
  ]) {
    expect(humanEvent(text)).toBe(text);
  }
});
