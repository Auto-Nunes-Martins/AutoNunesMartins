import type { AlertItem, NotificationsPayload } from '$lib/server/notifications';

type AlertData = NotificationsPayload['alerts'];

// A deadline and its reminder are two reasons to open the same task.
// Keep each reason visible, but only count and show the task once.
export function currentAlerts(alerts: AlertData | undefined) {
  const reminders = alerts?.reminderItems ?? [];
  const reminderIds = new Set(reminders.map((item) => item.id));
  const dueIds = new Set((alerts?.dueItems ?? []).map((item) => item.id));
  const due = (alerts?.dueItems ?? [])
    .map((item) => ({
      ...item,
      alsoReminder: reminderIds.has(item.id),
    }))
    .sort(compareDates);
  const later = reminders.filter((item) => !dueIds.has(item.id)).sort(compareDates);
  const overlap = reminders.length - later.length;
  const actions = Math.max(
    0,
    (alerts?.tasksDueOrOverdue ?? 0) + (alerts?.remindersToday ?? 0) - overlap,
  );
  return { due, later, overlap, actions };
}

function compareDates(a: AlertItem, b: AlertItem) {
  return (
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    (a.dueTime ?? '24:00').localeCompare(b.dueTime ?? '24:00') ||
    a.id.localeCompare(b.id)
  );
}
