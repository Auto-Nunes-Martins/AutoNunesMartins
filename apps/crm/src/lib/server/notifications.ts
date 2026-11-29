import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';

import type { TaskStatus, Priority } from '@anm/types';

export type AlertGroup = 'due' | 'reminders' | 'stock' | 'drafts';

export interface AlertItem {
  id: string;
  label: string;
  dueDate?: string | null;
  overdue?: boolean;
  reminderDate?: string | null;
  status?: TaskStatus;
  priority?: Priority;
  assignee?: string | null;
  vehicle?: string | null;
  plate?: string | null;
  daysInStock?: number;
  updatedAt?: string;
}

export interface NotificationsPayload {
  alerts: {
    dueItems?: AlertItem[];
    reminderItems?: AlertItem[];
    stockItems?: AlertItem[];
    draftItems?: AlertItem[];
    stockAged: number;
    singleStockId?: string | null;
    singleDueId?: string | null;
    singleReminderId?: string | null;
    singleDraftId?: string | null;
    stockAgingDays?: number;
    tasksDueOrOverdue: number;
    remindersToday: number;
    /** DRAFT vehicles awaiting completion. */
    draftVehicles: number;
  };
  contacts?: {
    unread: number;
    items: Array<{ draftKey?: string | null; id: string; name: string; subject: string; createdAt: string }>;
  };
  total: number;
  recent: Array<{
    id: string;
    type: string;
    entityType: string;
    entityId: string;
    message: string;
    createdAt: string;
    actor: { id: string; name: string } | null;
  }>;
}

type Ev = Pick<RequestEvent, 'locals' | 'fetch'>;

export const notificationsApi = {
  get(event: Ev): Promise<NotificationsPayload> {
    return apiJson<NotificationsPayload>(event, '/api/notifications');
  },
};
