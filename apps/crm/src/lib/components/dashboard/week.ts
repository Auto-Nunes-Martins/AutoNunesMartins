// Task due dates are calendar dates. Step through date keys at UTC noon,
// independent of the client's zone and Lisbon's winter/summer time changes.
const lisbonDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' });
const shortDay = new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', weekday: 'short' });
const longDay = new Intl.DateTimeFormat('pt-PT', {
  timeZone: 'UTC',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

export function upcomingWeek(now: Date) {
  const first = new Date(lisbonDay.format(now) + 'T12:00:00Z');
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(first);
    date.setUTCDate(date.getUTCDate() + i);
    return {
      day: date.toISOString().slice(0, 10),
      number: date.getUTCDate(),
      text: i === 0 ? 'Hoje' : shortDay.format(date).slice(0, 3),
      label: longDay.format(date),
    };
  });
}
export type DueEntry = { id: string; title: string; day: string; time?: string; shared: boolean };

export function orderedAppointments(rows: DueEntry[]) {
  // Sorting is stable. Preserve the task board priority within the same slot.
  return [...rows].sort(
    (a, b) => a.day.localeCompare(b.day) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99'),
  );
}
