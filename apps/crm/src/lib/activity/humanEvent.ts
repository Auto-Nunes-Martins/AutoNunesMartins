import { VEHICLE_LABELS } from '../components/brand/vehicleLabels';
import { TASK_STATUS_LABELS } from '../components/task/presentation';

const states: Record<string, string> = {
  ...VEHICLE_LABELS,
  ...TASK_STATUS_LABELS,
  PENDING: 'Por marcar',
  SCHEDULED: 'Agendada',
};
const label = (code: string) => (Object.hasOwn(states, code) ? states[code] : code);

// Translate only known audit shapes. Preserve user-entered titles and notes.
export function humanEvent(message: string) {
  const event = message.replace(/^Entrega actualizada/, 'Entrega atualizada');
  const move = /^Estado alterado: ([A-Z_]+) → ([A-Z_]+) \((.*)\)$/s.exec(event);
  if (move?.[1] && move[2]) {
    const from = move[1],
      to = move[2],
      title = move[3];
    if (from === 'TODO' && to === 'IN_PROGRESS') return 'Iniciou a tarefa «' + title + '»';
    if (from === 'IN_PROGRESS' && to === 'TODO') return 'Voltou a pôr «' + title + '» em «A fazer»';
    if (from === 'DONE' && (to === 'IN_PROGRESS' || to === 'TODO'))
      return 'Reabriu «' + title + '» · ' + label(to);
    return title + ' · ' + label(from) + ' → ' + label(to);
  }
  if (/^Entrega atualizada/.test(event))
    return event.replace(/→ ([A-Z_]+)$/, (_, code) => '→ ' + label(code));
  return event;
}
