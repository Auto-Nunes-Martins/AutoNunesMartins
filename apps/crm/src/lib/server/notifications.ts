import type { RequestEvent } from '@sveltejs/kit';
import { apiJson } from './api.js';

export interface NotificationsPayload {
  alerts: {
    dueItems?: { id: string; label: string }[];
    reminderItems?: { id: string; label: string }[];
    stockItems?: { id: string; label: string }[];
    draftItems?: { id: string; label: string }[];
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
