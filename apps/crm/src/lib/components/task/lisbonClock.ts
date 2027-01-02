import { readable } from 'svelte/store';
import { agendaToday } from './agenda';

const wall = new Intl.DateTimeFormat('pt-PT', {
  timeZone: 'Europe/Lisbon',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function localMinute(now = new Date()) {
  return { day: agendaToday(now), hour: wall.format(now) };
}
export type LocalMinute = ReturnType<typeof localMinute>;

// Compare an explicitly entered time only. Day-only deadlines, reminder dates,
// completion and business rules remain independent of this presentation clock.
export function appointmentState(
  due: { dueDate?: string | null; dueTime?: string | null; status?: string } | null | undefined,
  clock: LocalMinute,
) {
  if (!due?.dueTime || due.status === 'DONE' || due.dueDate?.slice(0, 10) !== clock.day) return;
  return due.dueTime < clock.hour ? 'past' : due.dueTime === clock.hour ? 'now' : 'next';
}
export const lisbonClock = readable<LocalMinute>(localMinute(), (set) => {
  set(localMinute());
  if (typeof document === 'undefined') return;
  let timer: ReturnType<typeof setTimeout>;
  function sync() {
    clearTimeout(timer);
    set(localMinute());
    timer = setTimeout(sync, 60000 - (Date.now() % 60000) + 16);
  }
  sync();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pageshow', sync);
  };
});

export function todayLabel(state: ReturnType<typeof appointmentState>) {
  return state === 'past' ? 'Hora passada' : state === 'now' ? 'Agora' : 'Hoje';
}
