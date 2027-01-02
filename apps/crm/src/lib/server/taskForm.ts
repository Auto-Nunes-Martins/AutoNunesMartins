export function readTaskForm(form: FormData) {
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    contactKey: field('contactKey') || undefined,
    title: field('title'),
    description: field('description') || undefined,
    status: field('status') || 'TODO',
    priority: field('priority') || 'MEDIUM',
    assigneeId: field('assigneeId') || undefined,
    startDate: field('startDate') || undefined,
    dueDate: field('dueDate') || undefined,
    ...(field('dueTime') && { dueTime: field('dueTime') }),
    reminderDate: field('reminderDate') || undefined,
    recurrence: field('recurrence') || 'NONE',
  };
}
