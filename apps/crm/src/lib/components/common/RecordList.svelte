<script lang="ts">
  import { tick, onDestroy, type Snippet } from 'svelte';
  import { page, navigating } from '$app/stores';
  import { disableScrollHandling, onNavigate } from '$app/navigation';
  import { inventoryArrival, pageChange } from '$lib/components/vehicle/inventoryPaging';
  import NavigationProgress from '../../../../../../shared/ui/NavigationProgress.svelte';
  import ExportMenu from './ExportMenu.svelte';
  import ListTitle from './ListTitle.svelte';
  import Pagination from './Pagination.svelte';

  type Results = {
    total: number;
    page: number;
    pageSize: number;
    totalPages?: number;
    pageCount?: number;
    _error?: string;
  };
  let {
    title,
    count,
    filtered = false,
    exportUrl,
    actions,
    toolbar,
    children,
    results,
    updating = false,
    anchor,
  }: {
    title: string;
    count: string;
    filtered?: boolean;
    exportUrl?: string;
    actions?: Snippet;
    toolbar: Snippet;
    children: Snippet;
    results?: Results;
    updating?: boolean;
    anchor?: string;
  } = $props();

  const busy = $derived(
    !results || updating || $navigating?.to?.url.pathname === $page.url.pathname,
  );
  const pages = $derived(results?.totalPages ?? results?.pageCount ?? 0);
  const label = $derived(
    filtered && count && results
      ? results.total + (results.total === 1 ? ' resultado' : ' resultados')
      : count,
  );
  let frame: HTMLElement;
  let width = $state(0);
  let arrival: ReturnType<typeof inventoryArrival> | undefined;
  let target = $state<number>();

  onDestroy(() => arrival?.cancel());
  onNavigate(({ from, to, type }) => {
    arrival?.cancel();
    target = undefined;
    if (!from || !to || (type !== 'link' && type !== 'popstate')) return;
    const url = new URL(to.url);
    if (anchor && url.hash === '#' + anchor) url.hash = '';
    const change = pageChange(from.url, url);
    if (!change) return;
    disableScrollHandling();
    arrival = inventoryArrival(frame, {
      rows: '.records',
      focus:
        '[data-record] .row-link, [data-record].row-link, [data-record] .more-button, .record-message :is(button, a)',
    });
    target = change.next;
  });

  // Cached pages may be ready at navigation time. Cold pages can still be
  // showing the previous rows until the list store publishes the new page.
  $effect.pre(() => {
    if (
      !target ||
      !arrival ||
      !results ||
      Number($page.url.searchParams.get('page') || 1) !== target
    )
      return;
    if (updating && results.page !== target) return;
    const motion = arrival;
    target = undefined;
    void motion.arrive(async () => {
      await tick();
      return motion === arrival;
    });
  });
</script>

<!-- A cached list can outlive the navigation. Continue the existing indication while its data is pending. -->
{#if updating && !$navigating && results}<NavigationProgress pending />{/if}
<section
  class="list-frame record-list"
  bind:clientWidth={width}
  bind:this={frame}
  aria-label={title}
>
  <header class="list-heading">
    <ListTitle {title} />
    <span class="record-count" role="status" aria-atomic="true"
      >{busy && !results?.total ? '' : label}</span
    >
    {#if exportUrl || actions}
      <div class="actions">
        {#if exportUrl}
          <div class="export">
            <ExportMenu baseHref={exportUrl} extraQuery={$page.url.search} />
          </div>
        {/if}
        {@render actions?.()}
      </div>
    {/if}
  </header>
  <div class="controls">{@render toolbar()}</div>
  <div class="records" aria-busy={busy} tabindex="-1" id={anchor}>
    {@render children()}
    {#if results && !results._error && pages > 1 && results.page <= pages}
      <div data-sveltekit-keepfocus>
        <Pagination
          touchLayout
          currentPage={results.page}
          totalPages={pages}
          total={results.total}
          pageSize={results.pageSize}
          {anchor}
          compactPages={width < 540}
          label={anchor === 'despesas' ? 'Paginação das despesas' : 'Paginação'}
        />
      </div>
    {/if}
  </div>
</section>

<style>
  .record-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding-block: 24px 64px;
  }
  .list-heading,
  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
  }
  .list-heading {
    margin-bottom: 16px;
  }
  .actions {
    margin-inline-start: auto;
  }
  .actions :global(.crm-action) {
    font-weight: 600;
  }
  .record-count {
    color: var(--color-text-muted);
    font: 500 12px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .record-list .controls :global(.panel-surface) {
    background: transparent;
    border: 0;
    box-shadow: none;
    overflow: visible;
  }
  .controls :global(.filter-bar.inline-summary) {
    padding: 0;
    background: none;
  }
  .controls :global(.inline-summary .clear-filters) {
    width: 44px;
    padding: 0;
  }
  .controls :global(.clear-filters span) {
    display: none;
  }
  .controls :global(.inline-summary .filter-toggle) {
    position: relative;
    isolation: isolate;
  }
  .controls :global(.inline-summary .filter-toggle[aria-expanded='true']) {
    background: var(--color-bg-0);
    border-color: var(--color-border);
    border-radius: var(--radius-card);
  }
  .controls :global(.inline-summary .filter-toggle)::before {
    content: '';
    position: absolute;
    inset: 2px;
    z-index: -1;
    border-radius: var(--radius-btn);
    background: var(--color-bg-3);
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
    opacity: 0;
    pointer-events: none;
  }
  .controls :global(.inline-summary .filter-toggle[aria-expanded='true'])::before {
    opacity: 1;
  }
  .controls :global(.filter-options) {
    padding-bottom: 12px;
  }
  /* The direct group holds the four date presets. Keep complete rows at tablet and phone widths. */
  @container list-controls (max-width: 950px) {
    .controls :global(.filter-options > .filter-choice-group .choices) {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @container list-controls (max-width: 510px) {
    .controls :global(.filter-options > .filter-choice-group .choices) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .records {
    min-width: 0;
    container: records / inline-size;
    margin-top: 8px;
    scroll-margin-top: 98px;
    overflow-anchor: none;
    font: 500 13px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .records :global(.record-stack) {
    display: grid;
    gap: 8px;
    grid-template-columns: minmax(0, 1fr);
  }
  .records :global([data-record]) {
    color: var(--color-text);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    min-width: 0;
    overflow-wrap: anywhere;
    scroll-margin-block: 100px;
  }
  .records :global(.record-title) {
    font: 600 16px/1.25 var(--font-sans);
    letter-spacing: -0.018em;
  }
  .records :global(.subline) {
    color: var(--color-text-muted);
    font: 500 12px/1.4 var(--font-sans);
  }
  .records :global(.amount) {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    text-align: right;
  }
  .records :global(.column-head) {
    min-height: 42px;
    color: var(--color-text-muted);
    font-size: 12px;
    font-weight: 550;
  }
  .records :global(.row-actions :is(.edit-link, .more-button)) {
    background: transparent;
    color: var(--color-text-muted);
    box-shadow: none;
    border-color: transparent;
  }
  .records :global(.row-actions .more-button) {
    width: 44px;
    height: 44px;
  }
  .records :global(.row-actions .more-button svg) {
    width: 18px;
    height: 18px;
  }
  .records
    :global(.row-actions :is(.edit-link, .more-button):is(:focus-visible, [aria-expanded='true'])) {
    background: var(--color-bg-3);
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
  .records :global(.row-actions .action-menu) {
    padding: 6px;
  }
  .records :global(.action-menu [role='menuitem']) {
    gap: 11px;
    font-size: 13px;
  }
  .records :global(.action-menu .danger:not(:first-child)) {
    position: relative;
    margin-top: 9px;
  }
  .records :global(.action-menu .danger:not(:first-child))::before {
    position: absolute;
    content: '';
    inset: -5px 8px auto;
    height: 1px;
    background: var(--color-border);
  }
  .records :global(.sort-label) {
    display: none;
  }
  @container records (width < 700px) {
    .records :global(.column-head.order) {
      display: flex;
      gap: 0;
      justify-content: flex-end;
      align-items: center;
      padding-inline: 0;
      margin: 4px 0 8px;
      border: 0;
    }
    .records :global(.column-head.order .sort-label) {
      display: inline;
      margin-right: auto;
      white-space: nowrap;
      font-size: 12px;
      color: var(--color-text-muted);
      padding: 0;
    }
  }
  .records :global(.pagination) {
    border: 0;
    padding: 14px 1px 6px;
  }
  .records :global(.page-links .page-control[aria-current='page']) {
    border-color: color-mix(in srgb, var(--color-red) 58%, var(--color-border-strong));
    background-color: color-mix(in srgb, var(--color-red) 14%, var(--color-bg-1));
  }
  @media (hover: hover) {
    .records:not(:global([data-pointer-still]))
      :global([data-record]:is(.linked-row, .row-link):hover) {
      background: var(--color-bg-2);
      border-color: var(--color-border-strong);
    }
    .records:not(:global([data-pointer-still])) :global(.linked-row:hover .record-title) {
      color: var(--color-red-soft);
    }
    .records :global(.row-actions :is(.edit-link, .more-button):hover),
    .records :global(.page-links .page-control[href]:not([aria-current]):hover) {
      background: var(--color-bg-3);
      color: var(--color-text);
      border-color: var(--color-border-strong);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .controls :global(.inline-summary .filter-toggle)::before {
      transition: opacity 180ms;
    }
    .records :global([data-record]),
    .records :global(.record-title) {
      transition:
        background-color 150ms,
        color 150ms,
        border-color 150ms;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .records :global(.skel) {
      animation: none;
    }
  }
  @media (min-width: 768px) and (max-width: 900px) {
    .actions :global(.crm-action),
    .export :global(button) {
      padding-inline: 9px;
    }
    .list-heading,
    .actions {
      gap: 6px;
    }
  }
  @media (max-width: 767px) {
    .record-list {
      padding-block: 12px 32px;
    }
    .list-heading :global(h1) {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .list-heading {
      min-height: 28px;
      margin: 6px 0 0;
      gap: 6px;
    }
    .controls {
      grid-row: 1;
    }
    .export :global(button) {
      width: 44px;
      gap: 0;
      font-size: 0;
      padding: 0;
    }
    .export :global(button svg:last-child) {
      display: none;
    }
    .export :global([role='menu']) {
      right: -56px;
    }
    .actions :global(.crm-action) {
      padding-inline: 12px;
    }
    .records {
      scroll-margin-top: 72px;
    }
  }
</style>
