import type { ComponentType } from 'svelte';
import { linkedSuccessToast } from '$lib/components/common/linkedSuccessToast';
import { crmPath } from '$lib/paths';
import { formatDate } from '$lib/utils/format';
import TaskCleanupDescription from './TaskCleanupDescription.svelte';

export const taskNoticeId = 'crm-task-saved';
export function taskSavedToast(
  title: string,
  {
    description,
    cleanupDate,
    nextOccurrenceDate,
    emphasized = false,
  }: {
    description?: string;
    cleanupDate?: string | null;
    nextOccurrenceDate?: string | null;
    emphasized?: boolean;
  } = {},
) {
  return linkedSuccessToast(title, crmPath('/tarefas'), 'Abrir página de Tarefas', {
    id: taskNoticeId,
    classes: emphasized ? { toast: 'task-move-toast' } : undefined,
    description,
    ...(cleanupDate && {
      description: TaskCleanupDescription as unknown as ComponentType,
      componentProps: {
        label: 'Eliminação das tarefas concluídas a partir de',
        date: cleanupDate,
        formattedDate: formatDate(`${cleanupDate}T00:00:00`),
        nextOccurrenceDate: nextOccurrenceDate ?? undefined,
      },
    }),
  });
}
