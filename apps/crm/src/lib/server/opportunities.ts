import { apiJson } from './api.js';
import type { RequestEvent } from '@sveltejs/kit';
import type {
  OpportunityDetail,
  OpportunityFilter,
  OpportunityHistoryQuery,
  OpportunityList,
  OpportunityOptions,
  OpportunityRouting,
  OpportunitySaleMatch,
  InboxPage,
  InboxQuery,
} from '@anm/types';

type Event = Pick<RequestEvent, 'locals' | 'fetch'>;
const path = '/api/opportunities';

export const opportunitiesApi = {
  list: (
    event: Event,
    filter: OpportunityFilter,
    page: number,
    q = '',
    order = 'priority',
    owner = '',
    preview = false,
  ) =>
    apiJson<OpportunityList>(
      event,
      `${path}?filter=${filter}&page=${page}` +
        (q ? '&q=' + encodeURIComponent(q) : '') +
        (order === 'recent' ? '&order=recent' : '') +
        (owner ? '&owner=' + encodeURIComponent(owner) : '') +
        (preview ? '&preview=1' : ''),
    ),
  inbox: (event: Event, query: InboxQuery) =>
    apiJson<InboxPage>(
      event,
      path +
        '/inbox?' +
        new URLSearchParams({
          page: String(query.page),
          folder: query.folder,
          q: query.q,
          ...(query.thread && { thread: query.thread }),
        }),
    ),
  options: (event: Event) => apiJson<OpportunityOptions>(event, path + '/options'),
  get: (event: Event, id: string, history: OpportunityHistoryQuery = {}) =>
    apiJson<OpportunityDetail>(
      event,
      path +
        '/' +
        encodeURIComponent(id) +
        '?' +
        new URLSearchParams(
          Object.entries(history).filter(
            (entry): entry is [string, string] => entry[1] !== undefined,
          ),
        ),
    ),
  settings: (event: Event) => apiJson<OpportunityRouting>(event, path + '/settings'),
  saleMatches: (event: Event, vehicleId: string, customerId: string, saleId?: string) =>
    apiJson<{ items: OpportunitySaleMatch[] }>(
      event,
      path +
        '/sale-matches?' +
        new URLSearchParams({ vehicleId, customerId, ...(saleId && { saleId }) }),
    ),
};
