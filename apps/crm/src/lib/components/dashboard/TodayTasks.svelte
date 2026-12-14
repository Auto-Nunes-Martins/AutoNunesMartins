<script lang="ts">
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { onDestroy, untrack, tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { cubicInOut } from 'svelte/easing';
  import { invalidateAll } from '$app/navigation';
  import { Plus, CheckSquare, RotateCcw, UserRound, UsersRound } from 'lucide-svelte';
  import { toast } from 'svelte-sonner';
  import DashboardPanelFooter from './DashboardPanelFooter.svelte';
  import SwipeCompletionMark from './SwipeCompletionMark.svelte';
  import TaskCompletionButtonMark from './TaskCompletionButtonMark.svelte';
  import { taskSavedToast } from '$lib/components/task/taskSavedToast';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatDate } from '$lib/utils/format';
  import type { TodayTaskRow } from '$lib/server/dashboard';
  import { taskPriority, TASK_STATUS_LABELS } from '$lib/components/task/presentation';

  let {
    items = [],
    currentUserId = null,
    pending = false,
  }: {
    items?: TodayTaskRow[];
    currentUserId?: string | null;
    pending?: boolean;
  } = $props();
  let rows = $state<TodayTaskRow[]>(untrack(() => items));
  let loading = $state(false);
  let loadError = $state('');
  let actionError = $state('');
  let pendingId = $state<string | null>(null);
  let confirmed = $state(false);
  let confirmingSwipe = $state(false);
  let swipeFailure = $state<'failed' | 'returning' | null>(null);
  let departing = $state(false);
  let listHeight = $state<number | undefined>();
  let swipingId = $state<string | null>(null);
  let lastSnapshot = untrack(() => items);
  const completedIds = new Set<string>();
  let controller: AbortController | undefined;
  let destroyed = false;
  let content: HTMLDivElement;
  onDestroy(() => {
    destroyed = true;
    controller?.abort();
  });
  $effect(() => {
    if (!pendingId && !swipingId && !loading && items !== lastSnapshot) {
      lastSnapshot = items;
      replaceRows(items);
    }
  });
  function replaceRows(next: TodayTaskRow[]) {
    // A snapshot taken before the write may still be in flight.
    for (const id of completedIds) {
      if (!next.some((task) => task.id === id && task.status !== 'DONE')) completedIds.delete(id);
    }
    rows = next.filter((task) => !completedIds.has(task.id));
  }
  const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(
    new Date(),
  );
  const groupIndex = (task: TodayTaskRow) =>
    task.isOverdue ? 0 : task.dueDate?.slice(0, 10) === dateKey ? 1 : 2;
  const ordered = $derived(
    rows
      .filter((task) => task.status !== 'DONE')
      .sort((a, b) => {
        const rank: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
        return (
          groupIndex(a) - groupIndex(b) ||
          (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9) ||
          (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
        );
      }),
  );
  const visible = $derived(ordered.slice(0, 4));
  const overdueCount = $derived(ordered.filter((task) => task.isOverdue).length);
  function dueLabel(task: TodayTaskRow) {
    if (!task.dueDate) return 'Sem prazo';
    const date =
      task.dueDate.slice(0, 10) === dateKey ? 'Hoje' : formatDate(task.dueDate).slice(0, 5);
    return task.isOverdue ? `Atraso · ${date}` : date;
  }
  const busy = $derived(pending || loading);
  const locked = $derived(busy || !!pendingId || !!swipingId);
  const confirmationDuration = 1100;
  const swipeFailureDuration = 720;
  const swipeLabels = [
    { status: 'preview', label: 'Concluir' },
    { status: 'pending', label: 'A concluir…' },
    { status: 'confirmed', label: 'Concluída' },
    { status: 'failed', label: 'Por confirmar' },
  ] as const;
  const moveDuration = $derived($reducedMotion ? 0 : confirmingSwipe ? 360 : 520);
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  function swipeToComplete(node: HTMLElement, options: { task: TodayTaskRow; enabled: boolean }) {
    let press:
      | {
          id: number;
          x: number;
          y: number;
          threshold: number;
          overtravel: number;
          ready: boolean;
        }
      | undefined;
    let suppressClickUntil = 0;
    const listeners = new AbortController();
    const { signal } = listeners;
    const slot = node.parentElement;

    function resetPreview() {
      node.removeAttribute('data-swipe-preview');
      node.removeAttribute('data-swipe-ready');
      node.style.removeProperty('--swipe-x');
      slot?.style.removeProperty('--swipe-progress');
      slot?.style.removeProperty('--swipe-tint');
    }

    function release() {
      press = undefined;
      node.removeAttribute('data-swiping');
      if (swipingId === options.task.id) swipingId = null;
    }

    node.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.isPrimary) {
          if (press && event.pointerType === 'touch') {
            release();
            resetPreview();
          }
          return;
        }
        if (event.button !== 0) return;
        suppressClickUntil = 0;
        if (!options.enabled || locked || (event.target as Element).closest('button')) return;
        const width = Math.max(1, node.offsetWidth);
        const threshold = width * 0.44;
        press = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          threshold,
          overtravel: width * 0.65 - threshold,
          ready: false,
        };
      },
      { signal },
    );

    node.addEventListener(
      'pointermove',
      (event) => {
        if (press?.id !== event.pointerId || !options.enabled) return;
        const x = event.clientX - press.x;
        const y = event.clientY - press.y;
        if (swipingId !== options.task.id) {
          if (Math.abs(y) > 8 && Math.abs(y) >= Math.abs(x)) return release();
          if (Math.abs(x) < 10) return;
          if (locked) return release();
          node.setPointerCapture(event.pointerId);
          swipingId = options.task.id;
          node.setAttribute('data-swiping', '');
        }
        const excess = Math.max(0, x - press.threshold);
        const resistance = (excess * press.overtravel) / (press.overtravel + excess);
        const offset = Math.max(0, Math.min(x, press.threshold) + resistance);
        const progress = Math.min(1, offset / press.threshold);
        press.ready = progress >= 1;
        if (event.cancelable) event.preventDefault();
        node.toggleAttribute('data-swipe-preview', offset > 0);
        node.toggleAttribute('data-swipe-ready', press.ready);
        node.style.setProperty('--swipe-x', `${offset}px`);
        slot?.style.setProperty('--swipe-progress', String(progress));
        slot?.style.setProperty('--swipe-tint', `${3 + 9 * progress ** 2}%`);
      },
      { signal },
    );

    function cancel(event: PointerEvent) {
      if (press?.id !== event.pointerId) return;
      if (swipingId === options.task.id) suppressClickUntil = performance.now() + 400;
      release();
      resetPreview();
    }

    node.addEventListener(
      'pointerup',
      (event) => {
        if (press?.id !== event.pointerId) return;
        const dragged = swipingId === options.task.id;
        const commit =
          dragged && options.enabled && press.ready && event.clientX - press.x >= press.threshold;
        if (dragged) suppressClickUntil = performance.now() + 400;
        release();
        if (commit) void complete(options.task, node, true).finally(resetPreview);
        else resetPreview();
      },
      { signal },
    );
    node.addEventListener('pointercancel', cancel, { signal });
    node.addEventListener(
      'lostpointercapture',
      (event) => {
        if (event.target === node) cancel(event);
      },
      { signal },
    );
    node.addEventListener(
      'pointerleave',
      (event) => {
        if (swipingId !== options.task.id) cancel(event);
      },
      { signal },
    );
    window.addEventListener(
      'blur',
      () => {
        if (!press) return;
        release();
        resetPreview();
      },
      { signal },
    );
    node.addEventListener(
      'click',
      (event) => {
        if (event.detail === 0 || performance.now() >= suppressClickUntil) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true, signal },
    );

    return {
      update(next: typeof options) {
        options = next;
      },
      destroy() {
        listeners.abort();
        if (press) release();
      },
    };
  }

  async function refetch() {
    if (locked) return;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    loading = true;
    loadError = '';
    try {
      const res = await sessionFetch(crmPath('/api/today-tasks?scope=mine'), {
        signal,
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Unable to load tasks');
      const data = (await res.json()) as { items?: TodayTaskRow[] };
      if (signal.aborted) return;
      replaceRows(data.items ?? []);
    } catch {
      if (!signal.aborted) {
        loadError = 'Não foi possível consultar as tarefas atuais.';
      }
    } finally {
      if (!signal.aborted) loading = false;
    }
  }
  async function departCard(trigger: HTMLElement) {
    if (trigger.contains(document.activeElement)) content?.focus({ preventScroll: true });
    if (!moveDuration) return;

    // Keep the row's footprint until both the exit and the save are finished.
    const card = trigger.closest('.task-item');
    departing = true;
    await tick();
    await Promise.allSettled(card?.getAnimations().map((animation) => animation.finished) ?? []);
  }

  async function complete(task: TodayTaskRow, trigger: HTMLElement, fromSwipe = false) {
    if (
      locked ||
      !currentUserId ||
      !visible.some((row) => row.id === task.id) ||
      (task.assignee && task.assignee.id !== currentUserId)
    )
      return;
    pendingId = task.id;
    confirmingSwipe = fromSwipe;
    actionError = '';
    const swipeDeparture = fromSwipe ? departCard(trigger) : undefined;
    try {
      const res = await sessionFetch(crmPath(`/tarefas/${task.id}/status`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'DONE' }),
      });
      if (!res.ok) throw new Error('Unable to complete task');
      const { nextCleanupDate: date, nextOccurrenceDate } = (await res
        .json()
        .catch(() => ({}))) as {
        nextCleanupDate?: string | null;
        nextOccurrenceDate?: string | null;
      };
      if (destroyed) return;
      completedIds.add(task.id);
      confirmed = true;
      taskSavedToast('Tarefa concluída', {
        emphasized: true,
        description: task.title,
        cleanupDate: date,
        nextOccurrenceDate,
      });

      if (swipeDeparture) {
        if (moveDuration) {
          await tick();
          const track = trigger.closest('.task-slot')?.querySelector('.swipe-track');
          await Promise.allSettled([
            swipeDeparture,
            ...(track?.getAnimations().map((animation) => animation.finished) ?? []),
          ]);
        } else {
          await wait(confirmationDuration);
        }
      } else {
        await wait(confirmationDuration);
        if (destroyed) return;
        await departCard(trigger);
      }
      if (destroyed) return;
      rows = rows.filter((row) => row.id !== task.id);
      await tick();
      if (moveDuration) await wait(moveDuration);
      if (!destroyed) {
        void invalidateAll().catch(() => {
          if (!destroyed) toast.message('Tarefa concluída. Não foi possível atualizar o painel.');
        });
      }
    } catch {
      if (destroyed) return;
      if (swipeDeparture) {
        swipeFailure = 'failed';
        await Promise.allSettled([swipeDeparture, wait(swipeFailureDuration)]);
        if (destroyed) return;

        swipeFailure = 'returning';
        departing = false;
        if (moveDuration) {
          await tick();
          await Promise.allSettled(trigger.getAnimations().map((animation) => animation.finished));
        }
      }
      if (!destroyed) {
        actionError = 'Não foi possível confirmar a conclusão. Consulte a tarefa antes de repetir.';
      }
    } finally {
      if (!destroyed) {
        pendingId = null;
        confirmed = false;
        confirmingSwipe = false;
        swipeFailure = null;
        departing = false;
      }
    }
  }
</script>

<section class="work" aria-label="Tarefas">
  <header>
    <div>
      <h3>Tarefas</h3>
      <p class="task-summary" aria-live="polite">
        {#if busy}A atualizar…
        {:else if ordered.length}{ordered.length} por tratar{#if overdueCount}<span
              class="overdue-summary"
            >
              · {overdueCount} em atraso</span
            >{/if}
        {:else}Minhas e gerais{/if}
      </p>
    </div>
    <button
      class="refresh-tasks"
      class:spinning={loading}
      type="button"
      aria-label="Atualizar tarefas"
      title="Atualizar tarefas"
      disabled={locked}
      onclick={() => void refetch()}><RotateCcw size={16} aria-hidden="true" /></button
    >
    <a class="create" href={crmPath('/tarefas/nova')} aria-label="Nova tarefa"
      ><Plus size={16} /><span>Nova tarefa</span></a
    >
  </header>
  <div
    class="task-content"
    role="region"
    aria-label="Tarefas atuais · minhas e gerais"
    tabindex="-1"
    bind:this={content}
    aria-busy={busy}
  >
    <div
      class="task-viewport"
      style:height={listHeight === undefined ? undefined : `${listHeight}px`}
      style:--task-move-duration={`${moveDuration}ms`}
      style:--swipe-confirmation-duration={`${confirmationDuration}ms`}
    >
      <div class="task-layout" bind:offsetHeight={listHeight}>
        {#if pending}
          <div role="status">
            <span class="sr-only">A carregar tarefas…</span>
            {#each Array(4) as _}
              <div class="pending-row" aria-hidden="true">
                <span class="pending-copy"><span></span><span></span></span><span
                  class="pending-check"
                ></span>
              </div>
            {/each}
          </div>
        {:else}
          <ul class="task-list">
            {#each visible as task (task.id)}
              {@const priority = taskPriority(task.priority)}
              {@const canComplete =
                !!currentUserId && (!task.assignee || task.assignee.id === currentUserId)}
              {@const swipeCommitted = pendingId === task.id && confirmingSwipe}
              {@const swipeConfirmed = swipeCommitted && confirmed}
              {@const swipeFailed = swipeCommitted && swipeFailure !== null}
              {@const swipeStatus = swipeFailed
                ? 'failed'
                : swipeConfirmed
                  ? 'confirmed'
                  : swipeCommitted
                    ? 'pending'
                    : 'preview'}
              {@const buttonPending = pendingId === task.id && !confirmed && !confirmingSwipe}
              {@const buttonLabel =
                pendingId === task.id && confirmed
                  ? 'Tarefa concluída'
                  : buttonPending
                    ? 'A concluir tarefa'
                    : 'Concluir tarefa'}
              <li
                class="task-slot"
                class:confirming-swipe={swipeCommitted}
                class:confirmed-swipe={swipeConfirmed}
                class:failed-swipe={swipeFailed}
                class:returning-swipe={swipeFailed && swipeFailure === 'returning'}
                class:departing={pendingId === task.id && departing}
                inert={swipeConfirmed || swipeFailed || (pendingId === task.id && departing)}
                style:--task-priority={priority.color}
                animate:flip={{ duration: moveDuration, easing: cubicInOut }}
                in:fly={{ y: 16, duration: moveDuration, easing: cubicInOut }}
              >
                {#if canComplete}
                  <span class="swipe-track status-fade" aria-hidden="true">
                    <span class="check-target">
                      <SwipeCompletionMark status={swipeStatus} />
                    </span>
                    <span class="swipe-labels">
                      {#each swipeLabels as { status, label } (status)}
                        <span class="swipe-label" class:active={swipeStatus === status}
                          >{label}</span
                        >
                      {/each}
                    </span>
                  </span>
                {/if}
                <div
                  class="task-item linked-row"
                  class:swipeable={canComplete}
                  class:confirmed={pendingId === task.id && confirmed}
                  class:status-fade={pendingId === task.id && confirmed}
                  aria-busy={pendingId === task.id && !confirmed && !swipeFailed}
                  use:linkedRow
                  use:swipeToComplete={{ task, enabled: canComplete }}
                >
                  <div class="task-details">
                    {#if canComplete}
                      <button
                        class="complete-task"
                        type="button"
                        aria-disabled={locked}
                        aria-busy={buttonPending}
                        aria-label={`${buttonLabel}: ${task.title}`}
                        title={buttonLabel}
                        onclick={(event) => void complete(task, event.currentTarget)}
                      >
                        <span class="check-target" class:waiting={buttonPending}>
                          <TaskCompletionButtonMark
                            pending={buttonPending}
                            confirmed={pendingId === task.id && confirmed && !confirmingSwipe}
                          />
                        </span>
                      </button>
                    {/if}

                    <div class="copy">
                      <a
                        class="task-copy row-link"
                        href={crmPath(`/tarefas/${task.id}/editar`)}
                        title={task.title}
                        draggable="false"
                      >
                        <span class="task-title">{task.title}</span>
                      </a>
                      <div class="task-meta">
                        <span class="task-priority">{priority.label}</span>
                        {#if task.status === 'IN_PROGRESS'}<span class="progress-label"
                            >{TASK_STATUS_LABELS.IN_PROGRESS}</span
                          >{/if}
                        <span class="task-assignee" title={task.assignee?.name ?? 'Geral'}>
                          {#if task.assignee}<UserRound
                              size={13}
                              aria-hidden="true"
                            />{:else}<UsersRound size={13} aria-hidden="true" />{/if}
                          <span>{task.assignee?.name ?? 'Geral'}</span>
                        </span>
                      </div>
                    </div>
                    <span
                      class="due"
                      class:overdue={task.isOverdue}
                      title={task.dueDate ? formatDate(task.dueDate) : undefined}
                    >
                      {#if task.dueDate}<time datetime={task.dueDate}>{dueLabel(task)}</time
                        >{:else}{dueLabel(task)}{/if}
                    </span>
                  </div>
                </div>
              </li>
            {/each}
          </ul>
          {#if loadError}
            <div class="task-empty" role="status">
              <p>{loadError}</p>
              <button type="button" onclick={() => void refetch()}>Tentar novamente</button>
            </div>
          {:else if !visible.length}
            <div
              class="task-empty"
              in:fade={{ duration: moveDuration, delay: confirmed && moveDuration ? 140 : 0 }}
            >
              <CheckSquare size={24} aria-hidden="true" />
              <p class="empty-title">Tudo em dia</p>
              <p>Sem tarefas a pedir atenção.</p>
            </div>
          {/if}
        {/if}
      </div>
    </div>
  </div>
  <DashboardPanelFooter
    href={crmPath('/tarefas')}
    label="Ver todas"
    summary={ordered.length > visible.length
      ? `${visible.length} de ${ordered.length} nesta lista`
      : undefined}
  />
  {#if actionError}<p class="action-error" role="alert">{actionError}</p>{/if}
</section>

<style>
  .work {
    min-width: 0;
    container: work / inline-size;
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border);
    background: var(--color-bg-1);
    overflow: clip;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 17px 20px;
    background: linear-gradient(115deg, var(--color-bg-2), transparent);
    border-bottom: 1px solid var(--color-border);
  }
  header > div {
    flex: 1;
  }
  h3 {
    font: 670 17px/1.35 var(--font-sans);
    letter-spacing: -0.03em;
  }
  .create {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: center;
    min-height: 36px;
    min-width: 36px;
    padding: 0 12px;
    color: var(--color-text);
    background: var(--color-bg-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    font: 600 13px/1 var(--font-sans);
  }
  .create:hover {
    border-color: var(--color-border-strong);
    background: var(--color-interaction-hover);
  }
  .task-summary {
    font: 500 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 3px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .create {
      transition:
        background-color 180ms,
        border-color 180ms;
    }
    .refresh-tasks :global(svg) {
      transition: rotate 280ms var(--ease-brand);
    }
    .refresh-tasks:hover :global(svg) {
      rotate: -35deg;
    }
    .spinning :global(svg) {
      animation: turn 900ms linear infinite;
    }
    @keyframes turn {
      to {
        rotate: -360deg;
      }
    }
  }

  .refresh-tasks {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 32px;
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .refresh-tasks {
    width: 32px;
    cursor: pointer;
    border-radius: var(--radius-btn);
    background-color: transparent;
    box-shadow: none;
  }
  .task-copy:hover .task-title {
    color: var(--color-text);
  }
  .refresh-tasks:not(:disabled):focus-visible {
    color: var(--color-text);
    background-color: var(--color-interaction-hover);
  }
  @media (hover: hover) {
    .refresh-tasks:not(:disabled):hover {
      color: var(--color-text);
      background-color: var(--color-interaction-hover);
    }
  }
  .refresh-tasks:not(:disabled):active {
    background-color: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .refresh-tasks {
      transition:
        color 140ms ease,
        background-color 140ms ease;
    }
  }
  .task-content {
    flex: 1;
    background: var(--color-control, var(--color-bg-0));
    outline-offset: -2px;
  }
  .task-viewport {
    overflow: clip;
    overflow-clip-margin: 3px;
  }
  .task-layout {
    display: flow-root;
  }
  .task-list {
    position: relative;
    display: grid;
    gap: 1px;
    background: var(--color-border);
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .task-slot {
    position: relative;
    min-width: 0;
  }
  .task-slot,
  .pending-row {
    --dashboard-task-bg: var(--color-control, var(--color-bg-0));
  }
  .task-slot.departing {
    pointer-events: none;
  }
  .task-item {
    position: relative;
    translate: var(--swipe-x, 0) 0;
  }
  .task-item,
  .pending-row {
    --task-details-bg: var(--dashboard-task-bg);
    box-shadow: none;
  }
  .departing .task-item {
    opacity: 0;
  }
  .swipeable {
    touch-action: pan-y pinch-zoom;
  }
  .swipeable:global([data-swiping]) {
    cursor: grabbing;
    user-select: none;
  }
  .task-item:not(.confirmed),
  .pending-row {
    background-color: var(--task-details-bg);
  }
  .task-item {
    --task-hover-bg: color-mix(in srgb, var(--color-text) 5%, var(--task-details-bg));
  }
  .task-item:not(.confirmed):has(.task-copy:focus-visible) {
    background-color: var(--task-hover-bg);
  }
  @media (hover: hover) {
    .task-item:not(.confirmed):hover:not(:has(.complete-task:hover)):not(:global([data-swiping])) {
      background-color: var(--task-hover-bg);
    }
  }
  .task-item.confirmed {
    --status-fade-accent: var(--color-success);
    --status-fade-strength: 14%;
    --status-fade-base: var(--task-details-bg);
    border-color: color-mix(in srgb, var(--color-success) 45%, var(--color-border));
    --task-priority: var(--color-success);
  }
  .swipe-track {
    --swipe-accent: var(--color-success);
    --status-fade-accent: var(--swipe-accent);
    --status-fade-strength: var(--swipe-tint, 3%);
    --status-fade-base: var(--dashboard-task-bg);
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    align-items: center;
    column-gap: 10px;
    padding-inline: 14px;
    opacity: 0;
    pointer-events: none;
    color: var(--color-text-muted);
    box-shadow: inset 0 0 0 1px var(--color-border);
    font: 600 13px/1.35 var(--font-sans);
    white-space: nowrap;
  }
  .swipe-track .check-target {
    width: 32px;
    height: 32px;
    color: var(--swipe-accent);
    border-color: color-mix(in srgb, var(--swipe-accent) 42%, var(--color-border));
  }
  .swipe-labels {
    display: grid;
    justify-items: start;
    min-width: 0;
  }
  .swipe-label {
    grid-area: 1 / 1;
    opacity: 0;
  }
  .swipe-label.active {
    opacity: 1;
  }
  .task-slot:has(:global([data-swipe-preview])) .swipe-track {
    opacity: calc(0.28 + 0.72 * var(--swipe-progress, 0));
  }
  .task-slot.confirming-swipe .swipe-track {
    opacity: 1;
    --status-fade-strength: 12%;
  }
  .task-slot:is(.confirmed-swipe, .failed-swipe) .swipe-track {
    --status-fade-strength: 14%;
    color: var(--color-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--swipe-accent) 45%, var(--color-border));
  }
  .task-slot:is(.confirmed-swipe, .failed-swipe) .swipe-track .check-target {
    border-color: var(--swipe-accent);
    background-color: color-mix(in srgb, var(--swipe-accent) 14%, transparent);
  }
  .failed-swipe .swipe-track {
    --swipe-accent: var(--color-danger);
  }
  .task-slot.returning-swipe .swipe-track {
    opacity: 0;
  }
  .returning-swipe .task-item {
    translate: 0;
  }
  .task-details,
  .pending-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 20px;
    min-height: 76px;
  }
  .copy {
    min-width: 0;
    flex: 1;
  }
  .task-copy {
    color: var(--color-text);
  }
  .task-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font: 600 14px/1.4 var(--font-sans);
    overflow-wrap: anywhere;
    letter-spacing: -0.01em;
  }
  .task-meta,
  .task-priority {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .task-meta {
    font: 500 12px/1.4 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 5px;
    flex-wrap: wrap;
    column-gap: 13px;
  }
  .task-priority::before {
    content: '';
    height: 6px;
    width: 6px;
    border-radius: 50%;
    background: var(--task-priority);
  }
  .progress-label {
    color: var(--color-text);
  }
  .due {
    font: 500 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  @container work (width < 455px) {
    header {
      padding: 14px;
    }
    .task-details {
      display: grid;
      grid-template-columns: 32px minmax(0, 1fr);
      gap: 4px 8px;
      padding: 13px 15px;
    }
    .copy,
    .due {
      grid-column: 2;
    }
    .task-details:not(:has(.complete-task)) {
      grid-template-columns: 0 minmax(0, 1fr);
      column-gap: 0;
    }
    .create {
      padding: 0 8px;
    }
    .create span {
      display: none;
    }
  }
  .task-assignee {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .task-assignee > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .task-assignee :global(svg) {
    flex-shrink: 0;
  }
  .due {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .due.overdue {
    color: var(--color-priority-urgent);
    font-weight: 600;
  }
  .confirmed .due.overdue {
    color: var(--color-text-muted);
  }
  .complete-task {
    grid-column: 1;
    grid-row: 1 / span 2;
    margin-inline: -10px -2px;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    border-radius: var(--radius-btn);
    box-shadow: none;
    color: var(--color-text-muted);
    cursor: pointer;
  }
  .check-target {
    width: 22px;
    height: 22px;
    border: 1px solid var(--color-border-strong);
    border-radius: 6px;
    display: grid;
    place-items: center;
    transition:
      color 140ms ease,
      border-color 140ms ease,
      background-color 140ms ease;
  }
  .complete-task[aria-disabled='false']:is(:hover, :focus-visible) .check-target {
    color: var(--color-success);
    border-color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 9%, transparent);
  }
  .complete-task[aria-disabled='true'] {
    cursor: default;
  }
  .complete-task:not(:hover, :focus-visible, [aria-busy='true'])
    .check-target:not(.waiting)
    :global(svg:not(.confirmed)) {
    opacity: 0;
  }
  .complete-task .check-target {
    border-color: color-mix(in srgb, var(--color-text-muted) 50%, transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .complete-task :global(svg) {
      transition: opacity 150ms;
    }
  }
  .check-target.waiting {
    color: light-dark(#535353, #a8a8a8);
    border-color: color-mix(in srgb, currentColor 52%, var(--color-border));
    background: color-mix(in srgb, currentColor 8%, transparent);
  }
  .confirmed .check-target {
    color: var(--color-success);
    border-color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .task-viewport {
      transition: height var(--task-move-duration) cubic-bezier(0.65, 0, 0.35, 1);
    }
    .task-item {
      transition:
        background-color 260ms ease,
        border-color 260ms ease,
        translate 410ms cubic-bezier(0.25, 0.46, 0.4, 1),
        opacity 200ms ease;
    }
    .due.overdue {
      transition: color 150ms ease-out;
    }
    .task-item:global([data-swiping]) {
      transition: none;
    }
    .departing .task-item {
      translate: calc(100% + 24px) 0;
      transition:
        background-color 260ms ease,
        border-color 260ms ease,
        translate var(--task-move-duration) cubic-bezier(0.18, 0.62, 0.35, 1),
        opacity 250ms ease-in 230ms;
    }
    .swipe-track {
      transition:
        opacity 240ms ease-out,
        background-color 260ms ease,
        color 150ms ease,
        box-shadow 150ms ease;
    }
    .swipe-label {
      transition: opacity 95ms ease-out;
    }
    .swipe-label.active {
      transition: opacity 150ms var(--ease-brand) 50ms;
    }
    .task-slot:has(:global([data-swiping])) .swipe-track {
      transition:
        opacity 140ms ease-out,
        background-color 150ms ease-out;
    }
    .confirming-swipe.departing .task-item {
      transition-duration: 180ms, 180ms, var(--task-move-duration), 200ms;
      transition-delay: 0ms, 0ms, 0ms, 120ms;
    }
    .confirming-swipe .swipe-track {
      transition:
        opacity 100ms ease-out,
        background-color 100ms ease-out;
    }
    .task-slot.confirmed-swipe .swipe-track {
      opacity: 0;
      transition:
        opacity 120ms ease-in var(--swipe-confirmation-duration),
        background-color 100ms var(--ease-brand);
    }
    .task-slot.returning-swipe .swipe-track {
      transition: opacity 270ms ease-out;
    }
  }
  button:disabled {
    cursor: wait;
    opacity: 0.55;
  }
  .task-empty {
    min-height: 160px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 10px;
    padding: 20px;
    text-align: center;
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .task-empty p {
    margin: 0;
    max-width: 34ch;
    line-height: 1.6;
  }
  .task-empty .empty-title {
    color: var(--color-text);
    font-size: 15px;
    font-weight: 500;
  }
  .task-empty button {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    text-decoration: underline;
    text-underline-offset: 3px;
    color: var(--color-text);
  }
  .action-error {
    padding: 10px 16px;
    margin: 0;
    border-top: 1px solid var(--color-border);
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-red);
  }
  .overdue-summary {
    color: var(--color-priority-urgent);
  }
  .pending-copy {
    flex: 1;
    display: grid;
    gap: 7px;
  }
  .pending-copy > span {
    height: 12px;
    width: 80%;
    background: var(--color-bg-2);
    border-radius: 2px;
  }
  .pending-copy > span + span {
    height: 9px;
    width: 52%;
  }
  .pending-check {
    width: 18px;
    height: 18px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    margin-inline: 11px;
  }
  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: 2px;
  }
  .complete-task:focus-visible {
    outline: none;
  }
  .complete-task:focus-visible .check-target {
    outline: 2px solid var(--color-text);
    outline-offset: 2px;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (max-width: 640px) {
    .refresh-tasks {
      min-height: 44px;
    }
    .refresh-tasks {
      min-width: 44px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .confirmed-swipe .task-item,
    .failed-swipe:not(.returning-swipe) .task-item {
      opacity: 0;
    }
  }
</style>
