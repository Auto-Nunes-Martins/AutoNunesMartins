// CRM task fields represent calendar dates stored at UTC midnight. Select the
// Lisbon calendar day first, independently of the server's own time zone.
const lisbonDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Lisbon',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function taskDay(now = new Date()) {
  const start = new Date(lisbonDay.format(now) + 'T00:00:00Z');
  return { start, end: new Date(start.getTime() + 86_400_000 - 1) };
}
