<script lang="ts">
  import { invalidate } from '$app/navigation';
  import { navigating, page } from '$app/stores';
  import { ArrowUp, ChevronRight, RefreshCw, Trash2 } from 'lucide-svelte';
  import StaffSignature from '$lib/components/common/StaffSignature.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import { activityHref } from '$lib/activity/activityNavigation';
  import { activityStyle } from '$lib/activity/activityPresentation';
  import { formatLisbonDateTime } from '$lib/utils/format';
  import type { ActivityListResult, ActivityRow } from '$lib/server/activity';
  import { describeTaskEvent, taskEventFilters, taskEventType } from './taskJournal';

  let { activity, selected }: { activity: ActivityListResult | null; selected: string } = $props();
  const day = new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  });
  const hour = new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  });
  let retrying = $state(false);
  const target = $derived($navigating?.to?.url);
  const current = $derived(
    target?.pathname === $page.url.pathname
      ? taskEventType(target.searchParams.get('activityType'))
      : selected,
  );
  const groups = $derived.by(() => {
    const list: { date: string; rows: ActivityRow[] }[] = [];
    for (const row of activity?.items ?? []) {
      const date = day.format(new Date(row.createdAt));
      const last = list.at(-1);
      if (last?.date === date) last.rows.push(row);
      else list.push({ date, rows: [row] });
    }
    return list;
  });
  function filterLink(id: string) {
    const params = new URLSearchParams($page.url.searchParams);
    if (id) params.set('activityType', id);
    else params.delete('activityType');
    params.delete('activityPage');
    return $page.url.pathname + (params.size ? '?' + params : '') + '#task-activity';
  }
  async function retry() {
    retrying = true;
    try {
      await invalidate('crm:overview');
    } finally {
      retrying = false;
    }
  }
</script>

<section id="task-activity" aria-labelledby="activity-title" tabindex="-1">
  <header>
    <div>
      <h2 id="activity-title">Atividade das tarefas</h2>
      {#if activity}
        <span class="total">{activity.total} {activity.total === 1 ? 'evento' : 'eventos'}</span>
      {/if}
    </div>
    <nav
      aria-label="Tipo de atividade"
      style:--position={taskEventFilters.findIndex((f) => f.id === current)}
    >
      {#each taskEventFilters as filter (filter.id)}
        <a
          href={filterLink(filter.id)}
          aria-current={current === filter.id ? 'page' : undefined}
          data-sveltekit-keepfocus>{filter.label}</a
        >
      {/each}
    </nav>
    <a
      class="back"
      href="#task-top"
      aria-label="Voltar ao início das tarefas"
      title="Voltar ao início das tarefas"
      ><ArrowUp size={18} aria-hidden="true" /><span>Topo</span></a
    >
  </header>
  {#if !activity}
    <div class="notice" role="alert">
      Não foi possível carregar a atividade.
      <button type="button" disabled={retrying} onclick={retry}
        ><RefreshCw size={16} />Tentar novamente</button
      >
    </div>
  {:else if !groups.length}
    <div class="notice">
      {activity.page > 1
        ? 'Sem eventos nesta página.'
        : selected
          ? 'Sem eventos deste tipo.'
          : 'Ainda não há atividade registada.'}
      {#if selected || activity.page > 1}<a href={filterLink('')}>Ver toda a atividade</a>{/if}
    </div>
  {:else}
    {#each groups as group (group.date)}
      <div class="day">
        <h3>{group.date}</h3>
        <ol>
          {#each group.rows as item (item.id)}
            {@const event = describeTaskEvent(item)}
            {@const href = event.removed ? null : activityHref(item)}
            {@const style = activityStyle(item.type, item.semanticAction)}
            {@const Icon = event.removed ? Trash2 : style.icon}
            <li>
              {#snippet cells()}
                <time datetime={item.createdAt} title={formatLisbonDateTime(item.createdAt)}
                  >{hour.format(new Date(item.createdAt))}</time
                >
                <span class="event">
                  <span class="action"
                    ><Icon
                      size={16}
                      strokeWidth={1.8}
                      color={event.removed ? 'currentColor' : style.color}
                      aria-hidden="true"
                    />{event.action}</span
                  >
                  {#if event.title}<span class="subject">{event.title}</span>{/if}
                </span>
                <span class="author"><StaffSignature person={item.actor} size={26} /></span>
                {#if href}<ChevronRight
                    size={16}
                    aria-hidden="true"
                    class="arrow"
                  />{:else if !event.removed}
                  <span class="unavailable">Indisponível</span>
                {/if}
              {/snippet}
              {#if href}<a class="event-row" {href}>{@render cells()}</a>
              {:else}<div class="event-row">{@render cells()}</div>{/if}
            </li>
          {/each}
        </ol>
      </div>
    {/each}
    {#if activity.pageCount > 1}
      <Pagination
        currentPage={activity.page}
        totalPages={activity.pageCount}
        pageSize={activity.pageSize}
        total={activity.total}
        pageParam="activityPage"
        anchor="task-activity"
        label="Paginação da atividade das tarefas"
        touchLayout
        compactPages
      />
    {/if}
  {/if}
</section>

<style>
  section {
    margin-top: 34px;
    padding-top: 24px;
    border-top: 1px solid var(--color-border);
    scroll-margin-top: 100px;
    container: journal / inline-size;
  }
  section:focus {
    outline: none;
  }
  /* Keep the filters under the pointer even when only one event remains. */
  section:target {
    min-height: calc(100svh - 110px);
  }
  @container journal (min-width:1010px) {
    h3 {
      position: sticky;
      top: 82px;
      align-self: start;
    }
  }
  header,
  header div,
  nav a,
  .back,
  .action,
  .notice,
  .notice button,
  .notice a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    gap: 12px 24px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }
  header div {
    align-items: baseline;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  h2 {
    font: 715 24px/1.2 var(--font-display);
    letter-spacing: -0.02em;
  }
  .total,
  .back,
  time,
  .action,
  .author,
  .unavailable,
  .notice {
    font: 500 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  nav {
    margin-left: auto;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    background: var(--color-bg-1);
    position: relative;
    isolation: isolate;
    border-radius: 25px;
  }
  nav::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc((100% - 6px) / 4);
    background: var(--color-text);
    border-radius: 24px;
    transform: translateX(calc(100% * var(--position)));
    z-index: -1;
  }
  nav a,
  .back,
  .notice button,
  .notice a {
    min-height: 44px;
    justify-content: center;
    min-width: 44px;
    gap: 5px;
    border-radius: var(--radius-btn);
    font: 575 13px/1.3 var(--font-sans);
    color: var(--color-text-muted);
  }
  nav a {
    padding: 0 12px;
  }
  nav a[aria-current] {
    color: var(--color-bg-1);
    font-weight: 680;
  }
  nav a:global([data-crm-press]),
  .back:global([data-crm-press]) {
    color: var(--action-ink);
    background: var(--action-pressed);
  }
  .notice a,
  .notice button {
    color: var(--color-text);
  }
  .notice {
    gap: 12px;
    justify-content: center;
    padding: 32px 0;
    flex-wrap: wrap;
  }
  .day {
    display: grid;
    grid-template-columns: minmax(140px, 18%) 1fr;
    gap: 20px;
    border-top: 1px solid var(--color-border);
  }
  h3 {
    font: 600 14px/1.4 var(--font-sans);
    padding-top: 22px;
  }
  ol {
    min-width: 0;
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  .event-row {
    display: grid;
    align-items: center;
    grid-template-columns: 46px minmax(0, 1fr) minmax(145px, 22%) 20px;
    gap: 14px;
    min-height: 68px;
    padding: 12px 10px 12px 0;
    overflow-wrap: anywhere;
    position: relative;
    isolation: isolate;
  }
  .event-row:has(.unavailable) {
    grid-template-columns: 46px minmax(0, 1fr) minmax(145px, 22%) max-content;
  }
  time {
    font-variant-numeric: tabular-nums;
  }
  .event {
    display: grid;
    align-items: center;
    grid-template-columns: clamp(150px, 19cqi, 222px) minmax(0, 1fr);
    gap: 4px 14px;
  }
  .action :global(svg) {
    flex: none;
  }
  .subject {
    font: 600 15px/1.4 var(--font-sans);
    letter-spacing: -0.01em;
  }
  .author {
    color: var(--color-text);
    min-width: 0;
  }
  .event-row :global(.arrow) {
    color: var(--color-text-muted);
  }
  a.event-row::before {
    content: '';
    position: absolute;
    inset: 3px 0 3px -10px;
    border-radius: var(--radius-btn);
    z-index: -1;
  }
  @media (hover: hover) and (pointer: fine) {
    nav a:hover,
    .back:hover,
    a.event-row:hover :global(.arrow) {
      color: var(--color-text);
    }
    a.event-row:hover::before {
      background: var(--color-bg-2);
    }
    .notice a:hover,
    .notice button:hover,
    .back:hover span {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    nav::before {
      transition: transform 0.19s var(--ease-brand);
    }
    nav a,
    .back,
    a.event-row::before,
    .event-row :global(.arrow) {
      transition:
        background-color 0.14s,
        color 0.14s;
    }
  }
  @container journal (width<1010px) {
    .day {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    h3 {
      color: var(--color-text-muted);
      font-size: 13px;
      padding: 16px 0 5px;
    }
    .event {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container journal (width<850px) {
    header {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 6px;
      margin-bottom: 16px;
    }
    .back {
      grid-row: 1;
      grid-column: 2;
    }
    nav {
      margin: 0;
      grid-column: 1/-1;
    }
    nav a {
      padding: 0;
    }
    h2 {
      font-size: 22px;
    }
  }
  @container journal (width<560px) {
    .event-row,
    .event-row:has(.unavailable) {
      grid-template-columns: 42px minmax(0, 1fr) 18px;
      gap: 6px 10px;
      align-items: start;
      padding: 14px 0;
    }
    .event-row :global(.arrow) {
      grid-column: 3;
      grid-row: 1/3;
      align-self: center;
    }
    .author,
    .unavailable {
      grid-column: 2;
    }
    .author {
      color: var(--color-text-muted);
    }
    .author :global(.avatar) {
      width: 21px;
      height: 21px;
    }
    .back span {
      display: none;
    }
    .subject {
      font-size: 15px;
    }
    h2 {
      font-size: 21px;
    }
    a.event-row::before {
      inset: 3px -6px;
    }
  }
  @container journal (width<340px) {
    nav {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    nav::before {
      width: calc((100% - 6px) / 2);
      bottom: auto;
      height: calc(50% - 3px);
      transform: translateX(calc(var(--position) * 100%));
    }
    nav:has(a:nth-child(3)[aria-current])::before {
      transform: translate(0, 100%);
    }
    nav:has(a:nth-child(4)[aria-current])::before {
      transform: translate(100%, 100%);
    }
  }
  @media (max-width: 767px) {
    section {
      scroll-margin-top: 76px;
      margin-top: 24px;
      padding-top: 16px;
    }
    section:target {
      min-height: calc(100svh - 140px);
    }
  }
</style>
