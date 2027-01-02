import { vehiclesFilters } from '$lib/lists/listFilters';
import type { RequestEvent } from '@sveltejs/kit';
import { apiFailure } from '$lib/server/api';
import { vehiclesApi, type VehicleListResponse } from '$lib/server/vehicles';

export type VehicleListStream =
  | (VehicleListResponse & { _error?: undefined; _status?: undefined })
  | {
      items: VehicleListResponse['items'];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      _error: string;
      _status: number;
    };

export const load = (event: RequestEvent) => {
  const params = vehiclesFilters(event.url);

  // Streamed: returning a promise (not awaiting) lets SvelteKit render the page
  // shell + skeleton immediately, then stream the data into the {#await}.
  const listPromise: Promise<VehicleListStream> = vehiclesApi
    .list(event, { ...params, catalogue: 1 })
    .catch(
      (err): VehicleListStream => ({
        items: [],
        total: 0,
        page: 1,
        pageSize: 25,
        totalPages: 0,
        ...apiFailure(err),
      }),
    );

  // The separate draft panel is independent of inventory filters. The explicit
  // draft view already lists drafts in the main, paginated table.
  const draftsPromise: Promise<VehicleListStream> =
    params.status === 'DRAFT'
      ? Promise.resolve({ items: [], total: 0, page: 1, pageSize: 100, totalPages: 0 })
      : vehiclesApi
          .list(event, {
            status: 'DRAFT',
            page: 1,
            pageSize: 100,
            sortBy: 'createdAt',
            sortDir: 'desc',
          })
          .catch(
            (err): VehicleListStream => ({
              items: [],
              total: 0,
              page: 1,
              pageSize: 100,
              totalPages: 0,
              ...apiFailure(err),
            }),
          );

  return {
    filters: params,
    list: listPromise,
    drafts: draftsPromise,
  };
};
