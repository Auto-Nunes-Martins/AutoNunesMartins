import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';
import type { ActivityRow } from './activity.js';

import type { TaskStatus, Priority } from '@anm/types';

export type AlertGroup = 'due' | 'reminders' | 'stock' | 'drafts';

export interface AlertItem {
  id: string;
  label: string;
  opportunityId?: string;
  saleId?: string;
  alsoReminder?: boolean;
  dueDate?: string | null;
  dueTime?: string | null;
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
    items: Array<{
      opportunityId?: string;
      inboxThreadId?: string;
      draftKey?: string | null;
      id: string;
      name: string;
      subject: string;
      createdAt: string;
    }>;
  };
  total: number;
  recent: ActivityRow[];
}

type Ev = Pick<RequestEvent, 'locals' | 'fetch'>;

export const notificationsApi = {
  get(event: Ev): Promise<NotificationsPayload> {
    return apiJson<NotificationsPayload>(event, '/api/notifications');
  },
};
