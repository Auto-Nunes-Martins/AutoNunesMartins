<script lang="ts">
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { page } from '$app/stores';

  interface Props {
    currentPage: number;
    totalPages: number;
    total: number;
    pageSize: number;
    pageParam?: string;
    anchor?: string;
    label?: string;
    compactPages?: boolean;
    touchLayout?: boolean;
  }

  let {
    currentPage,
    totalPages,
    total,
    pageSize,
    pageParam = 'page',
    anchor,
    label = 'Paginação',
    compactPages = false,
    touchLayout = false,
  }: Props = $props();

  const fragment = $derived(anchor ? '#' + anchor : '');
  const resultEnd = $derived(Math.min(currentPage * pageSize, total));
  const resultStart = $derived(total === 0 ? 0 : Math.min((currentPage - 1) * pageSize + 1, total));

  const pages = $derived.by(() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
    if (compactPages) return [1, Math.max(2, Math.min(currentPage, totalPages - 1)), totalPages];
    const first = Math.max(2, Math.min(currentPage - 1, totalPages - 3));
    return [1, first, first + 1, first + 2, totalPages];
  });

  function buildHref(targetPage: number): string {
    const params = new URLSearchParams($page.url.searchParams);
    if (targetPage <= 1) params.delete(pageParam);
    else params.set(pageParam, String(targetPage));
    const query = params.toString();
    return $page.url.pathname + (query ? '?' + query : '') + fragment;
  }
</script>

<nav class="pagination" class:touch={touchLayout} aria-label={label}>
  <span class="pagination-count">{resultStart}–{resultEnd} de {total}</span>

  {#if totalPages > 1}
    <div class="pagination-actions">
      <div class="page-links" class:many-pages={totalPages > 5 && !compactPages}>
        <a
          class="crm-secondary page-control"
          href={currentPage > 1 ? buildHref(currentPage - 1) : undefined}
          aria-label="Página anterior"
          aria-disabled={currentPage <= 1}><ChevronLeft size={15} aria-hidden="true" /></a
        >
        {#each pages as number, index (number)}
          {#if number - (pages[index - 1] ?? number) > 1}
            <span class="page-gap" aria-hidden="true">…</span>
          {/if}
          <a
            class="page-control"
            class:crm-secondary={number !== currentPage}
            class:neighbour={number !== currentPage && number > 1 && number < totalPages}
            href={buildHref(number)}
            aria-current={number === currentPage ? 'page' : undefined}
            aria-label={'Página ' + number}>{number}</a
          >
        {/each}
        <a
          class="crm-secondary page-control"
          href={currentPage < totalPages ? buildHref(currentPage + 1) : undefined}
          aria-label="Página seguinte"
          aria-disabled={currentPage >= totalPages}><ChevronRight size={15} aria-hidden="true" /></a
        >
      </div>
    </div>
  {/if}
</nav>

<style>
  .pagination {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 10px 14px;
    border-top: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font: 500 12px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .pagination-actions,
  .page-links {
    display: flex;
    align-items: center;
  }
  .page-links {
    flex-wrap: wrap;
    gap: 3px;
  }
  .page-control {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 32px;
    height: 34px;
    padding-inline: 5px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    transition:
      color 140ms ease,
      background-color 140ms ease,
      border-color 140ms ease;
  }
  .page-control[href] {
    cursor: pointer;
  }
  .page-control[href]:hover {
    color: var(--color-text);
    border-color: var(--color-border-strong);
    background-color: var(--color-interaction-hover);
    box-shadow: none;
  }
  .page-control[aria-current='page'] {
    color: var(--color-text);
    border-color: color-mix(in srgb, var(--color-red) 40%, var(--color-border));
    background: color-mix(in srgb, var(--color-red) 10%, transparent);
    font-weight: 650;
  }
  .page-control[aria-disabled='true'] {
    opacity: 0.4;
  }
  .page-gap {
    padding-inline: 1px;
  }
  @media (max-width: 520px) {
    .pagination {
      padding-inline: 8px;
    }
    .pagination-actions {
      width: 100%;
      justify-content: space-between;
    }
    .many-pages .neighbour {
      display: none;
    }
  }
  @media (pointer: coarse) {
    .page-control {
      min-width: 36px;
      height: 38px;
    }
  }
  @media (max-width: 767px) {
    .touch .pagination-actions {
      width: auto;
      margin-inline: auto 0;
      max-width: 100%;
    }
    .touch .page-links {
      justify-content: center;
      gap: 4px;
    }
    .touch .page-control {
      min-width: 44px;
      height: 44px;
      font-size: 13px;
    }
    .touch:has(.page-control:nth-of-type(5)) {
      justify-content: center;
    }
    .touch:has(.page-control:nth-of-type(5)) .pagination-actions {
      justify-content: center;
      width: 100%;
    }
  }
  @media (max-width: 405px) {
    .page-links:has(.page-control:nth-of-type(6)) .neighbour {
      display: none;
    }
    .page-links {
      gap: 2px;
      justify-content: center;
    }
    .pagination-actions {
      justify-content: center;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .page-control {
      transition: none;
    }
  }

  .page-links a.page-control {
    isolation: isolate;
    position: relative;
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    min-height: 44px;
    min-width: 44px;
  }
  .page-control::before {
    content: '';
    position: absolute;
    inset: 3px 0;
    z-index: -1;
    background: currentColor;
    opacity: 0;
    border-radius: var(--radius-btn);
  }
  .page-links a[aria-current] {
    color: var(--color-red-soft);
  }
  .page-control[aria-current]::before {
    opacity: 0.12;
  }
  .page-control[href]:is(:hover, :focus-visible)::before {
    opacity: 0.1;
  }
  .page-links a:global([data-crm-press])::before {
    opacity: 0.23;
  }
  @media (prefers-reduced-motion: no-preference) {
    .page-control::before {
      transition:
        opacity 140ms,
        scale 0.2s var(--ease-brand);
    }
    .page-control:global([data-crm-press])::before {
      scale: 0.82;
      transition-duration: 70ms;
    }
  }
</style>
