<script lang="ts">
  import { humanEvent } from '$lib/activity/humanEvent';
  import type { Snippet } from 'svelte';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { Activity, User as UserIcon } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import { formatDate, formatLisbonDateTime } from '$lib/utils/format';
  import type { RecentActivityRow } from '$lib/server/dashboard';
  import { activityStyle as styleFor, activityContextText } from '$lib/activity/activityPresentation';

  interface Props {
    items: RecentActivityRow[];
    /** Header title (default: "Atividade Recente"). Overridden by the tasks
     *  page to read "Atividade de Tarefas" so the panel context is clear. */
    title?: string;
    dashboard?: boolean;
    taskBoard?: boolean;
    footer?: Snippet;
  }

  let { items, title = 'Atividade Recente', dashboard = false, taskBoard = false, footer }: Props = $props();
  const feedId = $props.id();
  const durationList = new Intl.ListFormat('pt-PT', { type: 'conjunction' });
  let detailTime = $state(0);
  let detailId = $state<string>();
  let followPointer = $state(false);

  function showTimeDetail(id: string, fromPointer = false) {
    detailTime = Date.now();
    detailId = id;
    followPointer = fromPointer;
  }

  function positionTimeDetail(event: PointerEvent & { currentTarget: HTMLLIElement }) {
    if (event.pointerType !== 'mouse') return;
    const above = event.clientY > 90;
    const style = event.currentTarget.style;
    style.setProperty('--tooltip-x', `${event.clientX}px`);
    style.setProperty('--tooltip-y', `${event.clientY + (above ? -12 : 16)}px`);
    style.setProperty('--tooltip-offset', above ? '-100%' : '0');
  }

  function elapsedTime(timestamp: number, now: number): string {
    const seconds = Math.floor((now - timestamp) / 1000);
    if (seconds <= 0) return 'Agora';
    const parts = [
      [Math.floor(seconds / 86400), 'dia', 'dias'],
      [Math.floor(seconds / 3600) % 24, 'hora', 'horas'],
      [Math.floor(seconds / 60) % 60, 'minuto', 'minutos'],
      [seconds < 60 ? seconds : 0, 'segundo', 'segundos'],
    ] as const;
    const units = parts
      .filter(([count]) => count > 0)
      .map(([count, singular, plural]) => `${count} ${count === 1 ? singular : plural}`);
    return `Há ${durationList.format(units)}`;
  }

  function relativeTime(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return 'agora';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d`;
    return formatDate(iso);
  }
</script>

<svelte:window onkeydown={(event) => {
  if (event.key === 'Escape') detailId = undefined;
}} />

{#snippet time(iso: string)}
  <time
    datetime={iso}
    class="activity-time"
  >{relativeTime(iso)}</time>
{/snippet}

<Panel class="!overflow-visible">
  <div class:dashboard-activity={dashboard} class:task-activity={taskBoard}>
    <PanelHeader
      variant={dashboard ? 'dashboard' : 'default'}
      icon={Activity}
      iconClass={dashboard ? 'text-[var(--color-info)]' : 'text-[var(--color-text)]'}
      {title}
      meta={`${items.length} ${items.length === 1 ? 'evento' : 'eventos'}`}
    />

    {#if items.length === 0}
      <div
        class="activity-body p-8 text-center crm-field-caption"
      >
        Sem eventos recentes
      </div>
    {:else}
      {#if taskBoard}
        <div class="task-activity-labels" aria-hidden="true">
          <span>Alteração</span><span>Por</span><span>Quando</span>
        </div>
      {/if}
      <ul class="activity-body divide-y divide-[var(--color-border)]">
        {#each items as item (item.id)}
          {@const s = styleFor(item.type, item.semanticAction)}
          {@const Icon = s.icon}
          {@const href = hrefFor(item)}
          {@const actorLabel = item.actor?.name ?? 'Sistema'}
          {@const exactTime = formatLisbonDateTime(item.createdAt)}
          {@const tooltipId = exactTime ? `${feedId}-${item.id}` : undefined}
          <li
            class="activity-entry"
            class:show-detail={detailId === tooltipId && !!tooltipId}
            class:follow-pointer={followPointer}
            onpointerenter={(event) => {
              if (!tooltipId || event.pointerType !== 'mouse') return;
              positionTimeDetail(event);
              showTimeDetail(tooltipId, true);
            }}
            onpointermove={positionTimeDetail}
            onfocusin={() => tooltipId && showTimeDetail(tooltipId)}
          >
            {#if href}
              <a
                {href}
                aria-describedby={tooltipId}
                class="activity-row activity-link flex items-center gap-3 px-4 py-2.5"
              >
                <Icon class="activity-icon h-4 w-4 flex-shrink-0" style="color: {s.color};" />
                {@render time(item.createdAt)}
                <span
                  class="activity-message text-[13px] text-[var(--color-text-muted)] min-w-0 break-words flex-1"
                >
                  {humanEvent(item.message)}{#if activityContextText(item)}<span
                      class="block text-[12px] font-normal text-[var(--color-text-muted)] mt-1"
                      >{activityContextText(item)}</span
                    >{/if}
                </span>
                <span
                  class="activity-actor hidden md:flex text-xs text-[var(--color-text-muted)] flex-shrink-0 items-center gap-1.5"
                >
                  <UserIcon class="h-3 w-3 opacity-70" />
                  {actorLabel}
                </span>
              </a>
            {:else}
              <div class="activity-row flex items-center gap-3 px-4 py-2.5">
                <Icon class="activity-icon h-4 w-4 flex-shrink-0" style="color: {s.color};" />
                {#if tooltipId}
                  <button
                    type="button"
                    class="activity-time activity-time-trigger"
                    aria-label="Ver data e hora do evento"
                    aria-describedby={tooltipId}
                    onclick={() => showTimeDetail(tooltipId)}
                  ><time datetime={item.createdAt}>{relativeTime(item.createdAt)}</time></button>
                {:else}
                  {@render time(item.createdAt)}
                {/if}
                <span
                  class="activity-message text-[13px] text-[var(--color-text-muted)] min-w-0 break-words flex-1"
                >
                  {humanEvent(item.message)}{#if activityContextText(item)}<span
                      class="block text-[12px] font-normal text-[var(--color-text-muted)] mt-1"
                      >{activityContextText(item)}</span
                    >{/if}
                </span>
                <span
                  class="activity-actor hidden md:flex text-xs text-[var(--color-text-muted)] flex-shrink-0 items-center gap-1.5"
                >
                  <UserIcon class="h-3 w-3 opacity-70" />
                  {actorLabel}
                </span>
              </div>
            {/if}
            {#if tooltipId}
              <div id={tooltipId} class="activity-time-detail" role="tooltip">
                <strong>{exactTime}</strong>
                {#if detailTime}
                  <span>{elapsedTime(Date.parse(item.createdAt), detailTime)}</span>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  {@render footer?.()}
</Panel>

<style>
  :is(.dashboard-activity, .task-activity) .activity-body {
    background: var(--color-control, var(--color-bg-0));
    border-end-start-radius: var(--radius-card);
    border-end-end-radius: var(--radius-card);
  }
  .activity-entry {
    position: relative;
  }
  .activity-entry:last-child .activity-row {
    border-end-start-radius: var(--radius-card);
    border-end-end-radius: var(--radius-card);
  }
  .activity-link {
    transition: background-color 150ms ease-out;
  }
  .task-activity {
    --task-activity-columns: 18px minmax(0, 1fr) minmax(96px, 0.3fr) 84px;
  }
  .task-activity-labels {
    display: grid;
    grid-template-columns: var(--task-activity-columns);
    gap: 12px;
    padding: 8px 18px;
    border-bottom: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font: 550 12px/1.35 var(--font-sans);
  }
  .task-activity-labels span:first-child {
    grid-column: 2;
  }
  .task-activity-labels span:last-child {
    text-align: end;
  }
  .task-activity .activity-row {
    display: grid;
    grid-template-columns: var(--task-activity-columns);
    gap: 6px 12px;
    min-height: 60px;
    align-items: start;
    align-content: center;
    padding: 14px 18px;
  }
  .task-activity .activity-row > :global(.activity-icon) {
    margin-top: 2px;
  }
  .task-activity .activity-time {
    grid-column: 4;
    grid-row: 1;
    padding-top: 2px;
  }
  .task-activity .activity-message {
    grid-column: 2;
    grid-row: 1;
  }
  .task-activity .activity-actor {
    display: flex;
    grid-column: 3;
    grid-row: 1;
    overflow-wrap: anywhere;
    padding-top: 2px;
  }
  .activity-time-detail {
    position: absolute;
    z-index: 4;
    inset-block-end: 100%;
    inset-inline-end: 12px;
    display: grid;
    gap: 3px;
    max-width: calc(100% - 24px);
    padding: 8px 11px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    color: var(--color-text-muted);
    box-shadow: var(--shadow-panel);
    font-size: 12px;
    line-height: 1.4;
    opacity: 0;
    pointer-events: none;
    visibility: hidden;
    transition: opacity 140ms ease, visibility 140ms;
  }
  .activity-time-detail strong {
    color: var(--color-text);
    font-weight: 600;
  }
  .follow-pointer .activity-time-detail {
    --tooltip-width: min(226px, calc(100vw - 16px));
    position: fixed;
    inset: auto;
    left: clamp(8px, calc(var(--tooltip-x) + 12px), calc(100vw - var(--tooltip-width) - 8px));
    top: var(--tooltip-y);
    width: var(--tooltip-width);
    max-width: none;
    transform: translateY(var(--tooltip-offset));
  }
  .show-detail:focus-within .activity-time-detail {
    opacity: 1;
    visibility: visible;
  }
  @media (hover: hover) {
    .activity-link:hover {
      background-color: color-mix(in oklab, var(--color-red) 5%, transparent);
    }
    :is(.dashboard-activity, .task-activity) .activity-link:hover {
      background-color: color-mix(in srgb, var(--color-text) 6%, transparent);
    }
    .activity-link:hover .activity-message {
      color: var(--color-text);
    }
    .dashboard-activity .activity-link:hover .activity-message {
      color: var(--color-text-muted);
    }
    .show-detail:hover .activity-time-detail {
      opacity: 1;
      visibility: visible;
      transition-delay: 180ms;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .activity-link,
    .activity-time-detail {
      transition: none;
    }
  }
  .activity-time {
    min-width: 2.5rem;
    flex-shrink: 0;
    color: var(--color-text-faint);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    text-align: end;
    white-space: nowrap;
  }
  .activity-time-trigger {
    border-radius: 2px;
    box-shadow: none;
    cursor: pointer;
  }
  .activity-time-trigger:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .dashboard-activity .activity-row {
    display: grid;
    grid-template-columns: 16px max-content minmax(0, 1fr) auto;
    align-items: start;
    column-gap: 14px;
    padding: 15px 20px;
  }
  .dashboard-activity :global(.activity-icon) {
    margin-top: 2px;
  }
  .dashboard-activity .activity-message {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.55;
    color: var(--color-text-muted);
  }
  .dashboard-activity .activity-time {
    min-width: 38px;
    padding-top: 3px;
  }
  .dashboard-activity .activity-actor {
    display: flex;
    padding-top: 2px;
    font-size: 11px;
  }
  .activity-row:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -3px;
  }
  @media (max-width: 640px) {
    .dashboard-activity .activity-row {
      grid-template-columns: 16px minmax(0, 1fr) auto;
      gap: 5px 10px;
    }
    .dashboard-activity .activity-message {
      grid-column: 2;
      grid-row: 1;
    }
    .dashboard-activity .activity-time {
      grid-column: 3;
      grid-row: 1;
      min-width: 0;
    }
    .dashboard-activity .activity-actor {
      grid-column: 2 / 4;
      grid-row: 2;
    }
    .task-activity-labels {
      display: none;
    }
    .task-activity .activity-row {
      grid-template-columns: 16px minmax(0, 1fr) auto;
      padding-inline: 14px;
    }
    .task-activity .activity-time {
      grid-column: 3;
    }
    .task-activity .activity-actor {
      grid-column: 2 / 4;
      grid-row: 2;
    }
  }
</style>
