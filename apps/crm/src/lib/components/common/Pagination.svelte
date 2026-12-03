<script lang="ts">
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';

  interface Props {
    currentPage: number;
    totalPages: number;
    total: number;
    pageSize: number;
    pageParam?: string;
    anchor?: string;
    label?: string;
  }

  let {
    currentPage,
    totalPages,
    total,
    pageSize,
    pageParam = 'page',
    anchor,
    label = 'Paginação',
  }: Props = $props();

  const fragment = $derived(anchor ? '#' + anchor : '');
  const otherParams = $derived([...$page.url.searchParams].filter(([key]) => key !== pageParam));
  const resultEnd = $derived(Math.min(currentPage * pageSize, total));
  const resultStart = $derived(total === 0 ? 0 : Math.min((currentPage - 1) * pageSize + 1, total));

  const pages = $derived.by(() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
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

  function jump(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const target = Number(new FormData(event.currentTarget).get(pageParam));
    if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) {
      void goto(buildHref(target));
    }
  }
</script>

<nav class="pagination" aria-label={label}>
  <span class="pagination-count">{resultStart}–{resultEnd} de {total}</span>

  {#if totalPages > 1}
    <div class="pagination-actions">
      <div class="page-links" class:many-pages={totalPages > 5}>
        <a
          class="crm-secondary page-control"
          href={currentPage > 1 ? buildHref(currentPage - 1) : undefined}
          aria-label="Página anterior"
          aria-disabled={currentPage <= 1}
        ><ChevronLeft size={15} aria-hidden="true" /></a>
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
            aria-label={'Página ' + number}
          >{number}</a>
        {/each}
        <a
          class="crm-secondary page-control"
          href={currentPage < totalPages ? buildHref(currentPage + 1) : undefined}
          aria-label="Página seguinte"
          aria-disabled={currentPage >= totalPages}
        ><ChevronRight size={15} aria-hidden="true" /></a>
      </div>

      {#if totalPages > 5}
        <form class="page-jump" method="GET" action={$page.url.pathname + fragment} onsubmit={jump}>
          {#each otherParams as [name, value]}
            <input type="hidden" {name} {value} />
          {/each}
          <label>
            <span>Página</span>
            {#key currentPage}
              <input
                type="number"
                data-inline-edit
                aria-label="Número da página"
                name={pageParam}
                value={currentPage}
                inputmode="numeric"
                min="1"
                max={totalPages}
                step="1"
                required
              />
            {/key}
          </label>
          <button type="submit" class="crm-secondary page-control">Ir</button>
        </form>
      {/if}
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
  .page-links,
  .page-jump,
  .page-jump label {
    display: flex;
    align-items: center;
  }
  .pagination-actions {
    flex-wrap: wrap;
    gap: 6px 12px;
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
    transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease;
  }
  .page-control[href],
  button.page-control {
    cursor: pointer;
  }
  .page-control[href]:hover,
  button.page-control:hover {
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
  .page-jump,
  .page-jump label {
    gap: 6px;
  }
  .page-jump input[type='number'] {
    width: 58px;
    min-height: 34px;
    height: 34px;
    padding: 4px 6px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-control, var(--color-bg-0));
    color: var(--color-text);
    font-size: 12px;
  }
  .page-jump input:focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: 2px;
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
  @media (prefers-reduced-motion: reduce) {
    .page-control {
      transition: none;
    }
  }
</style>
