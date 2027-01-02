<script lang="ts">
  import { scrollCues } from '$lib/interactions/scrollCues';
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import BrandLogo from '../vehicle/BrandLogo.svelte';
  import WeekPlanner from './WeekPlanner.svelte';
  import SelectionRail from './SelectionRail.svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { onDestroy, untrack, tick } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { invalidateAll } from '$app/navigation';
  import {
    Play,
    Pause,
    LoaderCircle,
    Flag,
    CarFront,
    Plus,
    CheckSquare,
    RotateCcw,
    ArrowLeft,
    ArrowRight,
  } from 'lucide-svelte';
  import { toast } from 'svelte-sonner';
  import SwipeCompletionMark from './SwipeCompletionMark.svelte';
  import TaskCompletionButtonMark from './TaskCompletionButtonMark.svelte';
  import { taskSavedToast } from '$lib/components/task/taskSavedToast';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatDate } from '$lib/utils/format';
  import type { TodayTaskRow } from '$lib/server/dashboard';
  import { taskPriority, TASK_STATUS_LABELS } from '$lib/components/task/presentation';

  import type { LayoutId } from './layouts';
  let {
    view = 'original',
    items = [],
    currentUserId = null,
    pending = false,
  }: {
    items?: TodayTaskRow[];
    view?: LayoutId;
    currentUserId?: string | null;
    pending?: boolean;
  } = $props();
  let rows = $state<TodayTaskRow[]>(untrack(() => items));
  let loading = $state(false);
  let loadError = $state('');
  let actionError = $state('');
  let progressId = $state<string | null>(null);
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
    if (!progressId && !pendingId && !swipingId && !loading && items !== lastSnapshot) {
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
    if (!rows.some((row) => row.status !== 'DONE')) filter = 'Todas';
  }
  const dateKey = $derived($lisbonClock.day);
  const late = (task: TodayTaskRow) =>
    task.isOverdue || appointmentState(task, $lisbonClock) === 'past';
  const rank: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const groupIndex = (task: TodayTaskRow) =>
    task.isOverdue
      ? 0
      : task.dueDate?.slice(0, 10) === dateKey
        ? 1
        : task.reminderDate?.slice(0, 10) === dateKey
          ? 2
          : 3;
  const ordered = $derived(
    rows
      .filter((task) => task.status !== 'DONE')
      .sort(
        (a, b) =>
          groupIndex(a) - groupIndex(b) ||
          (a.dueDate?.slice(0, 10) ?? '9999').localeCompare(b.dueDate?.slice(0, 10) ?? '9999') ||
          (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
          Number(b.status === 'IN_PROGRESS') - Number(a.status === 'IN_PROGRESS') ||
          (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9),
      ),
  );
  let activeDay = $state(0);
  const showingAnotherDay = $derived(view === 'agenda' && activeDay > 0);
  $effect(() => {
    if (view !== 'agenda') activeDay = 0;
  });
  const baseFilters = ['Todas', 'Em atraso', 'Em curso'] as const;
  const filters = $derived(
    view === 'galeria' ? ([...baseFilters, 'Viaturas'] as const) : baseFilters,
  );
  let filter = $state<(typeof filters)[number]>('Todas');
  $effect(() => {
    if (view !== 'galeria' && filter === 'Viaturas') filter = 'Todas';
  });
  const counts = $derived([
    ordered.length,
    ordered.filter(late).length,
    ordered.filter((t) => t.status === 'IN_PROGRESS').length,
    ordered.filter((t) => !!t.vehicle).length,
  ]);
  const visible = $derived(
    ordered.filter(
      (task) =>
        filter === 'Todas' ||
        (filter === 'Em atraso'
          ? late(task)
          : filter === 'Viaturas'
            ? !!task.vehicle
            : task.status === 'IN_PROGRESS'),
    ),
  );
  let rail = $state<HTMLUListElement>();
  let pageSize = $state(1);
  let start = $state(0);
  let hasOverflow = $state(false);
  const end = $derived(Math.min(start + pageSize, visible.length));
  const railId = $props.id();
  const vertical = $derived(
    view === 'original' || view === 'agenda' || view === 'pulso' || view === 'cockpit',
  );
  function revealRow(index: number) {
    if (!rail) return;
    const target = rail.children[index] as HTMLElement | undefined;
    if (!target) return;
    const top = target.offsetTop,
      end = top + target.offsetHeight;
    rail.scrollTo({
      top: top < rail.scrollTop ? top : Math.max(rail.scrollTop, end - rail.clientHeight),
      behavior: $reducedMotion ? 'instant' : 'smooth',
    });
  }
  let direction = $state(1);
  let frameId = 0;
  let destination: number | undefined;
  function cancelSeek() {
    cancelAnimationFrame(frameId);
    rail?.removeAttribute('data-settling');
    destination = undefined;
  }
  // Moving cards must keep their text at its natural size, even if a neighbouring
  // card disappears and the rest of the rail gets wider.
  function reposition(_node: Element, { from, to }: { from: DOMRect; to: DOMRect }) {
    if (vertical) {
      return {
        duration: moveDuration,
        easing: cubicOut,
        css: (_t: number, u: number) => 'transform:translateY(' + (from.top - to.top) * u + 'px)',
      };
    }
    const resized = Math.abs(from.width - to.width) > 1;
    const dx = resized ? Math.sign(from.left - to.left) * 14 : from.left - to.left;
    return {
      duration: moveDuration,
      easing: cubicOut,
      css: (t: number, u: number) =>
        'transform:translateX(' + dx * u + 'px);opacity:' + (resized ? t : 1),
    };
  }

  // A filter changes the collection, so reveal the first match. Completing a task
  // stays on the current group, including when a card at the end disappears.
  function selectFilter(next: typeof filter) {
    if (filter === next || locked) return;
    const options: readonly string[] = filters;
    direction = options.indexOf(next) > options.indexOf(filter) ? 1 : -1;
    filter = next;
    cancelSeek();
    rail?.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }
  function cardStep(list: HTMLUListElement) {
    const first = list.children[0] as HTMLElement | undefined;
    const second = list.children[1] as HTMLElement | undefined;
    return (first && second && second.offsetLeft - first.offsetLeft) || list.clientWidth || 1;
  }
  function updatePosition() {
    if (!rail) return;
    if (vertical) {
      hasOverflow = false;
      pageSize = visible.length;
      start = 0;
      return;
    }
    const step = cardStep(rail);
    pageSize = Math.max(1, Math.round(rail.clientWidth / step));
    hasOverflow = visible.length > pageSize;
    start = Math.max(0, Math.min(visible.length - pageSize, Math.round(rail.scrollLeft / step)));
  }
  $effect(() => {
    if (!rail) return;
    // Re-measure both when the number of matches changes and when the rail
    // crosses a container breakpoint, e.g. after collapsing the sidebar.
    visible.length;
    vertical;
    const observer = new ResizeObserver(updatePosition);
    observer.observe(rail);
    const frame = requestAnimationFrame(updatePosition);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });

  function seek(index: number) {
    if (!rail) return;
    if (vertical) return revealRow(index);
    const list = rail;
    const origin = list.scrollLeft;
    const step = cardStep(list);
    const indexToShow = Math.max(0, Math.min(visible.length - pageSize, index));
    const offset = Math.min(indexToShow * step, list.scrollWidth - list.clientWidth) - origin;
    cancelAnimationFrame(frameId);
    if ($reducedMotion || Math.abs(offset) < 1) {
      list.scrollLeft = origin + offset;
      cancelSeek();
      return;
    }
    destination = indexToShow;
    list.setAttribute('data-settling', '');
    const startTime = performance.now();
    const duration = Math.min(400, 200 + 110 * Math.abs(offset / step));
    function move(now: number) {
      const t = Math.min(1, Math.max(0, (now - startTime) / duration));
      list.scrollLeft = origin + offset * cubicOut(t);
      if (t < 1) frameId = requestAnimationFrame(move);
      else cancelSeek();
    }
    frameId = requestAnimationFrame(move);
  }

  function browse(event: KeyboardEvent) {
    if (!rail || !(event.target instanceof Element)) return;
    const card = event.target.closest('.task-slot');
    if (!card) return;
    const index = Array.from(rail.children).indexOf(card);
    const target = (
      {
        [vertical ? 'ArrowUp' : 'ArrowLeft']: index - 1,
        [vertical ? 'ArrowDown' : 'ArrowRight']: index + 1,
        Home: 0,
        End: visible.length - 1,
      } as Record<string, number>
    )[event.key];
    if (typeof target !== 'number' || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const next = rail.children[target];
    if (!next) return;
    const control = event.target.closest('.toggle-progress')
      ? next.querySelector<HTMLButtonElement>('.toggle-progress')
      : event.target.closest('button')
        ? next.querySelector('button')
        : null;
    (control ?? next.querySelector('a'))?.focus({ preventScroll: true });
    if (vertical) return revealRow(target);
    const first = destination ?? start;
    if (target < first || target >= first + pageSize)
      seek(target < first ? target : target - pageSize + 1);
  }

  // Touch and trackpad use native scrolling. For a mouse drag, suspend snap
  // only during the gesture and settle to the nearest card on release.
  function dragRail(list: HTMLUListElement) {
    const controller = new AbortController();
    const { signal } = controller;
    let press: { id: number; x: number; y: number; left: number; dragging: boolean } | undefined;
    let suppressClick = false;
    list.addEventListener('keydown', browse, { signal });
    list.addEventListener('wheel', cancelSeek, { signal, passive: true });
    list.addEventListener(
      'pointerdown',
      (event) => {
        suppressClick = false;
        if (event.pointerType !== 'mouse') cancelSeek();
        if (
          vertical ||
          !hasOverflow ||
          event.button !== 0 ||
          event.pointerType !== 'mouse' ||
          (event.target as Element).closest('button')
        )
          return;
        press = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: list.scrollLeft,
          dragging: false,
        };
      },
      { signal },
    );
    list.addEventListener(
      'pointermove',
      (event) => {
        if (!press || event.pointerId !== press.id) return;
        const dx = press.x - event.clientX;
        if (!press.dragging) {
          if (Math.abs(dx) < 6) return;
          if (Math.abs(dx) < Math.abs(press.y - event.clientY)) {
            press = undefined;
            return;
          }
          cancelAnimationFrame(frameId);
          destination = undefined;
          list.setPointerCapture(press.id);
          list.setAttribute('data-dragging', '');
          press.dragging = true;
        }
        list.scrollLeft = press.left + dx;
      },
      { signal },
    );
    function finish() {
      if (press?.dragging) {
        suppressClick = true;
        const step = cardStep(list);
        const offset = (list.scrollLeft - press.left) / step;
        const distance =
          Math.sign(offset) *
          Math.max(Math.abs(offset) > 0.17 ? 1 : 0, Math.round(Math.abs(offset)));
        const index = Math.round(press.left / step) + distance;
        seek(index);
        list.removeAttribute('data-dragging');
      }
      press = undefined;
    }
    function release(event: PointerEvent) {
      if (event.pointerId === press?.id) finish();
    }
    list.addEventListener('pointerup', release, { signal });
    list.addEventListener('pointercancel', release, { signal });
    list.addEventListener('lostpointercapture', release, { signal });
    list.addEventListener(
      'pointerleave',
      (event) => {
        if (!press?.dragging) release(event);
      },
      { signal },
    );
    window.addEventListener('blur', finish, { signal });
    list.addEventListener(
      'click',
      (event) => {
        if (!suppressClick || !event.detail) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClick = false;
      },
      { capture: true, signal },
    );
    return {
      destroy: () => {
        controller.abort();
        cancelSeek();
      },
    };
  }
  function vehicleName(task: TodayTaskRow) {
    if (!task.vehicle) return '';
    const name = [task.vehicle.brand, task.vehicle.model].filter(Boolean).join(' ');
    return task.title.toLocaleLowerCase('pt-PT').includes(name.toLocaleLowerCase('pt-PT'))
      ? ''
      : name;
  }
  // TaskForm records calendar dates. Do not invent appointment times from
  // midnight UTC or turn a reminder into an already due task.
  function dueLabel(task: TodayTaskRow) {
    if (!task.dueDate) return task.isOverdue ? 'Em atraso' : 'Sem prazo';
    const day = task.dueDate.slice(0, 10);
    const date = formatDate(task.dueDate).slice(
      0,
      day.slice(0, 4) === dateKey.slice(0, 4) ? 5 : 10,
    );
    const hour = task.dueTime ? ' · ' + task.dueTime : '';
    if (task.isOverdue) return 'Em atraso · ' + date + hour;
    return day === dateKey
      ? todayLabel(appointmentState(task, $lisbonClock)) + hour
      : 'Até ' + date + hour;
  }
  const busy = $derived(pending || loading);
  const locked = $derived(busy || !!progressId || !!pendingId || !!swipingId);
  const confirmationDuration = 720;
  const swipeFailureDuration = 720;
  const swipeLabels = [
    { status: 'preview', label: 'Concluir' },
    { status: 'pending', label: 'A concluir…' },
    { status: 'confirmed', label: 'Concluída' },
    { status: 'failed', label: 'Por confirmar' },
  ] as const;
  const moveDuration = $derived($reducedMotion ? 0 : confirmingSwipe ? 350 : 410);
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
    const slot = node.closest<HTMLElement>('.task-slot');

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
        // Never commit a task while the user is browsing the carousel.
        if (!options.enabled || locked || !(event.target as Element).closest('.complete-task'))
          return;
        const width = Math.max(1, node.offsetWidth);
        const threshold = Math.min(width * 0.44, 180);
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
    actionError = '';
    try {
      const res = await sessionFetch(crmPath('/api/today-tasks?scope=mine'), {
        signal,
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Unable to load tasks');
      const data = (await res.json()) as { items?: TodayTaskRow[] };
      if (signal.aborted) return;
      // A newer manual read takes precedence over snapshots received while loading.
      lastSnapshot = items;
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
    if (trigger.contains(document.activeElement)) {
      const current = trigger.closest('.task-slot');
      const neighbour = current?.nextElementSibling ?? current?.previousElementSibling;
      const focus = neighbour?.querySelector('button') ?? neighbour?.querySelector('a') ?? content;
      focus?.focus({ preventScroll: true });
    }
    if (!moveDuration) return;

    // Keep the row's footprint until both the exit and the save are finished.
    const card = trigger.closest('.task-item');
    departing = true;
    await tick();
    await Promise.allSettled(card?.getAnimations().map((animation) => animation.finished) ?? []);
  }

  // A task only changes lane once the server has acknowledged the update.
  async function toggleProgress(task: TodayTaskRow, trigger: HTMLButtonElement) {
    if (locked || !currentUserId || (task.assignee && task.assignee.id !== currentUserId)) return;
    const status = task.status === 'IN_PROGRESS' ? 'TODO' : 'IN_PROGRESS';
    progressId = task.id;
    actionError = '';
    try {
      const res = await sessionFetch(crmPath('/tarefas/' + task.id + '/status'), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('task status');
      if (destroyed) return;
      if (filter === 'Em curso' && status === 'TODO' && trigger === document.activeElement) {
        const card = trigger.closest('.task-slot');
        const neighbour = card?.nextElementSibling ?? card?.previousElementSibling;
        (neighbour?.querySelector<HTMLButtonElement>('.toggle-progress') ?? content).focus({
          preventScroll: true,
        });
      }
      rows = rows.map((row) => (row.id === task.id ? { ...row, status } : row));
      const refreshed = invalidateAll().catch(() => {
        if (!destroyed)
          toast.message('Estado guardado. Atualiza o painel para ver os dados mais recentes.');
      });
      toast.message(status === 'TODO' ? 'Tarefa reposta em «A fazer»' : 'Tarefa em curso', {
        description: task.title,
      });
      await tick();
      if (trigger === document.activeElement && rail) {
        const position = visible.findIndex((row) => row.id === task.id);
        if (position >= 0 && (vertical || position < start || position >= start + pageSize))
          seek(position);
      }
      await refreshed;
    } catch {
      if (!destroyed)
        actionError = 'Não foi possível confirmar o estado. Atualiza as tarefas para verificar.';
    } finally {
      if (!destroyed) progressId = null;
    }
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
      if (!ordered.length) filter = 'Todas';
      await tick();
      if (moveDuration) await wait(moveDuration);
      if (!destroyed) {
        // Keep the next manual refresh behind the snapshot that follows this write.
        await invalidateAll().catch(() => {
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

<section
  class="work"
  data-design={view}
  class:vertical
  class:quiet={!ordered.length && !pending}
  aria-label="Tarefas"
>
  {#if view === 'agenda'}<WeekPlanner today={ordered.length} bind:date={activeDay} />{/if}
  <div class="daily" class:away={showingAnotherDay} inert={showingAnotherDay}>
    <div class="daily-inner">
      <header>
        <h2>
          {#if view === 'agenda'}<span class="date" aria-hidden="true">{dateKey.slice(-2)}</span
            >{/if}Tarefas
        </h2>
        <p class="pending-count" class:sr-only={!vertical} aria-live="polite">
          {#if busy}A atualizar…{:else}Prazos, lembretes e trabalho em curso{/if}
        </p>
        {#if ordered.length || pending}
          <div class="filters" role="group" aria-label="Filtrar tarefas">
            <SelectionRail value={filter} />
            {#each filters as option, i}
              <button
                type="button"
                aria-pressed={option === filter}
                aria-disabled={locked}
                onclick={() => selectFilter(option)}
                >{option === 'Todas' ? 'Em foco' : option}<span
                  class="filter-count"
                  aria-hidden="true">{counts[i]}</span
                ></button
              >
            {/each}
          </div>
        {/if}
        {#if !vertical && hasOverflow && visible.length > 1}
          <div class="pager">
            <span>{start + 1}{end > start + 1 ? '–' + end : ''} de {visible.length}</span>

            <button
              type="button"
              aria-label="Tarefas anteriores"
              aria-controls={railId}
              aria-disabled={start === 0}
              onclick={() => seek((destination ?? start) - 1)}><ArrowLeft size={17} /></button
            >
            <button
              type="button"
              aria-label="Tarefas seguintes"
              aria-controls={railId}
              aria-disabled={end >= visible.length}
              onclick={() => seek((destination ?? start) + 1)}><ArrowRight size={17} /></button
            >
          </div>
        {/if}

        <div class="actions">
          <a class="all" aria-label="Ver todas as tarefas" href={crmPath('/tarefas')}
            >Ver todas <ArrowRight size={15} aria-hidden="true" /></a
          >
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
        </div>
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
              <div role="status" class="task-list skeleton">
                <span class="sr-only">A carregar tarefas…</span>
                {#each Array(4) as _}
                  <div class="pending-row" aria-hidden="true">
                    <span class="pending-copy"></span><span></span>
                  </div>
                {/each}
              </div>
            {:else}
              <ul
                class="task-list"
                class:crm-scroll-cues={vertical}
                use:scrollCues
                style:--count={visible.length || 1}
                class:reflow={confirmed}
                id={railId}
                bind:this={rail}
                use:dragRail
                onscroll={updatePosition}
              >
                {#each visible as task (filter + ':' + task.id)}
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
                  {@const inProgress = task.status === 'IN_PROGRESS'}
                  {@const reminder = task.reminderDate?.slice(0, 10) === dateKey}
                  {@const owner =
                    task.assignee?.id === currentUserId && currentUserId
                      ? 'A meu cargo'
                      : (task.assignee?.name ?? 'Geral')}
                  {@const vehicle = vehicleName(task)}
                  <li
                    class="task-slot linked-row"
                    use:linkedRow
                    class:current={inProgress}
                    class:overdue={late(task)}
                    class:done={pendingId === task.id && confirmed}
                    class:confirming-swipe={swipeCommitted}
                    class:confirmed-swipe={swipeConfirmed}
                    class:failed-swipe={swipeFailed}
                    class:returning-swipe={swipeFailed && swipeFailure === 'returning'}
                    class:departing={pendingId === task.id && departing}
                    inert={swipeConfirmed || swipeFailed || (pendingId === task.id && departing)}
                    animate:reposition
                  >
                    {#if view === 'galeria' && task.vehicle}
                      <div class="task-brand" aria-hidden="true">
                        <CarFront size={22} />
                        <BrandLogo name={task.vehicle.brand} size={36} />
                      </div>
                    {/if}
                    <div
                      class="task-meta"
                      class:overdue={late(task)}
                      title={[
                        task.dueDate
                          ? formatDate(task.dueDate) + (task.dueTime ? ' · ' + task.dueTime : '')
                          : 'Sem prazo',
                        reminder ? 'Lembrete hoje' : '',
                        inProgress ? TASK_STATUS_LABELS.IN_PROGRESS : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    >
                      <i class="marker" aria-hidden="true"></i>
                      {#if task.dueDate}<time datetime={task.dueDate}>{dueLabel(task)}</time>
                      {:else if !reminder && !inProgress}<span>{dueLabel(task)}</span>{/if}
                      {#if reminder && task.dueDate?.slice(0, 10) !== dateKey}<span
                          >Lembrete hoje</span
                        >{/if}
                      {#if inProgress}<span class:sr-only={reminder && !!task.dueDate}
                          >{TASK_STATUS_LABELS.IN_PROGRESS}</span
                        >{/if}
                    </div>
                    <div class="detail">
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
                        class="task-item"
                        class:confirmed={pendingId === task.id && confirmed}
                        aria-busy={pendingId === task.id && !confirmed && !swipeFailed}
                        in:fly={{
                          x: vertical ? 0 : 14 * direction,
                          y: vertical ? 8 : 0,
                          duration: moveDuration,
                          easing: cubicOut,
                        }}
                        use:swipeToComplete={{ task, enabled: canComplete }}
                      >
                        {#if canComplete}
                          <button
                            class="complete-task"
                            type="button"
                            aria-disabled={locked}
                            aria-busy={buttonPending}
                            aria-label={`${buttonLabel}: ${task.title}`}
                            title={buttonLabel + ' · Clique ou arraste para a direita'}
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

                        <a
                          class="task-copy row-link"
                          href={crmPath(`/tarefas/${task.id}/editar`)}
                          title={[task.title, vehicle, task.assignee?.name ?? owner, priority.label]
                            .filter(Boolean)
                            .join(' · ')}
                          draggable="false"
                        >
                          <span class="task-title"
                            >{task.opportunity && task.opportunity.state !== 'OPEN'
                              ? 'Pedido encerrado · '
                              : ''}{task.title}</span
                          >
                          <ArrowRight size={15} aria-hidden="true" />
                          <span class="task-caption">
                            {#if vehicle}<span>{vehicle}</span>{/if}
                            <span
                              class:sr-only={!!vehicle &&
                                (!vertical || task.assignee?.id === currentUserId)}
                              >{vehicle ? ' · ' : ''}<span
                                class:mine={task.assignee?.id === currentUserId && !!currentUserId}
                                >{owner}</span
                              ></span
                            >
                          </span>
                        </a>
                      </div>
                    </div>
                    <div class="task-tools">
                      <span class:high={task.priority === 'URGENT'}
                        ><Flag
                          aria-hidden="true"
                          size={13}
                          strokeWidth={1.7}
                        />{priority.label}</span
                      >
                      {#if canComplete}
                        <button
                          class="toggle-progress"
                          type="button"
                          aria-disabled={locked}
                          aria-busy={progressId === task.id}
                          aria-label={(inProgress ? 'Pausar tarefa: ' : 'Iniciar tarefa: ') +
                            task.title}
                          title={inProgress ? 'Voltar a «A fazer»' : 'Passar para «Em curso»'}
                          onclick={(event) => void toggleProgress(task, event.currentTarget)}
                        >
                          {#if progressId === task.id}<LoaderCircle
                              size={14}
                              aria-hidden="true"
                            />{:else if inProgress}<Pause
                              size={13}
                              aria-hidden="true"
                            />{:else}<Play size={13} aria-hidden="true" />{/if}
                          {#key progressId === task.id ? 'pending' : task.status}
                            <b class="verb"
                              >{progressId === task.id
                                ? 'A guardar…'
                                : inProgress
                                  ? 'Pausar'
                                  : 'Iniciar'}</b
                            >
                          {/key}
                        </button>
                      {/if}
                    </div>
                  </li>
                {/each}
              </ul>
              {#if !visible.length}
                <div class="task-empty" in:fade={{ duration: moveDuration }}>
                  <CheckSquare size={22} aria-hidden="true" />
                  {#if loadError}
                    <p>{loadError}</p>
                    <button disabled={busy} type="button" onclick={() => void refetch()}
                      >Tentar novamente</button
                    >
                  {:else if filter !== 'Todas'}
                    <p>
                      {filter === 'Em atraso'
                        ? 'Sem tarefas em atraso.'
                        : filter === 'Viaturas'
                          ? 'Sem tarefas associadas a viaturas.'
                          : 'Sem tarefas em curso.'}
                    </p>
                    <button type="button" onclick={() => selectFilter('Todas')}
                      >Voltar à seleção</button
                    >
                  {:else}
                    <p>Sem tarefas a pedir atenção.</p>
                  {/if}
                </div>
              {/if}
            {/if}
          </div>
        </div>
      </div>
      {#if loadError && visible.length}
        <p class="action-error" role="alert">
          {loadError}
          <button type="button" disabled={busy} onclick={() => void refetch()}
            >Tentar novamente</button
          >
        </p>
      {/if}
      {#if actionError}<p class="action-error" role="alert">{actionError}</p>{/if}
    </div>
  </div>
</section>

<style>
  .task-caption .mine {
    white-space: nowrap;
  }
  .verb {
    font-weight: inherit;
  }
  .daily,
  .daily-inner {
    display: contents;
  }
  .work[data-design='agenda'] .daily {
    display: grid;
    grid-template-rows: 1fr;
  }
  .work[data-design='agenda'] .daily.away {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .work[data-design='agenda'] .daily-inner {
    display: block;
    min-height: 0;
    min-width: 0;
    overflow: clip;
    overflow-clip-margin: 4px;
  }
  .work[data-design='agenda'] .away .daily-inner {
    overflow-clip-margin: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .work[data-design='agenda'] .daily {
      transition:
        grid-template-rows 0.4s var(--ease-brand),
        opacity 0.24s;
    }
    .work[data-design='agenda'] .daily.away {
      transition-duration: 0.4s, 0.14s;
    }
  }
  .work {
    container: work / inline-size;
    min-width: 0;
    --ui-transition: 250ms var(--ease-brand);
    --axis: 27px;
  }
  header,
  .actions,
  .create,
  .all,
  .pager {
    display: flex;
    align-items: center;
  }
  header {
    gap: 6px clamp(22px, 3cqi, 46px);
    margin-bottom: clamp(14px, 1.3cqi, 22px);
  }
  .date {
    width: 27px;
    height: 28px;
    display: grid;
    place-items: center;
    border-radius: 5px;
    border: 1px solid var(--color-border-strong);
    border-top: 4px solid var(--color-red-soft);
    font: 650 13px/1 var(--font-sans);
    background: var(--color-bg-1);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  .actions {
    margin-left: auto;
    gap: 10px;
  }
  .pager + .actions {
    margin-left: 0;
  }
  .all,
  .create {
    min-height: 40px;
    gap: 7px;
    white-space: nowrap;
  }
  .create {
    color: var(--color-text);
    font: 600 13px/1.35 var(--font-sans);
    background: var(--color-bg-3);
    border: 1px solid var(--color-border);
    padding: 0 12px;
    border-radius: var(--radius-btn);
    min-height: 34px;
  }
  .refresh-tasks,
  .pager button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
  }
  @media (hover: hover) {
    .filters button:hover,
    .all:hover,
    .refresh-tasks:not(:disabled):hover,
    .pager button[aria-disabled='false']:hover {
      color: var(--color-text);
    }
    .task-slot:is(:hover, :focus-within)::before {
      border-color: var(--color-border-strong);
      background-color: var(--color-interaction-hover);
    }
    .task-slot:is(:hover, :focus-within) .marker {
      box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 10%, transparent);
    }
    .task-slot:is(:hover, :focus-within) .task-copy :global(svg) {
      opacity: 1;
      translate: 0 0;
    }
    .task-slot:is(:hover, :focus-within) .task-caption {
      color: var(--color-text);
    }
    .create:hover,
    .refresh-tasks:hover,
    .pager button[aria-disabled='false']:hover {
      background: var(--color-interaction-hover);
    }
  }
  .filters {
    position: relative;
    display: flex;
    gap: clamp(16px, 3cqi, 26px);
  }
  .filters button {
    position: relative;
    height: 41px;
  }
  button,
  .all {
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
    box-shadow: none;
    cursor: pointer;
  }
  .filters button[aria-pressed='true'] {
    color: var(--color-text);
  }
  .pager button[aria-disabled='true'],
  .refresh-tasks:disabled {
    opacity: 0.42;
    cursor: default;
  }
  .task-content {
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
    --columns: 1;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: calc(100% / min(var(--columns), var(--count, 4)));
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
    list-style: none;
    padding: 0;
    margin: 0;
    position: relative;
    user-select: none;
  }
  .task-list::-webkit-scrollbar {
    display: none;
  }
  /* While cards move into a completed task's place, do not have the browser
     track an animating snap point and cancel out the movement. */
  .task-list.reflow,
  .task-list:global([data-settling]) {
    scroll-snap-type: none;
  }
  .task-list:global([data-dragging]) {
    scroll-snap-type: none;
    cursor: grabbing;
  }
  .task-list:global([data-dragging]) .task-slot {
    pointer-events: none;
  }
  .skeleton {
    overflow: clip;
  }

  @container work (min-width:430px) {
    .task-list {
      --columns: 2;
    }
  }
  @container work (min-width:685px) {
    .task-list {
      --columns: 3;
    }
  }
  @container work (min-width:910px) {
    .task-list {
      --columns: 4;
    }
  }
  @container work (min-width:1420px) {
    .task-list {
      --columns: 5;
    }
  }
  @container work (min-width:1650px) {
    .task-list {
      --columns: 6;
    }
  }
  .task-slot {
    position: relative;
    min-width: 0;
    scroll-snap-align: start;
    cursor: pointer;
    --inset: clamp(14px, 1.5cqi, 20px);
    padding: var(--inset) calc(var(--inset) + 10px) calc(var(--inset) - 3px) var(--inset);
    display: flex;
    flex-direction: column;
    gap: 13px;
    isolation: isolate;
  }
  .task-slot::before {
    content: '';
    position: absolute;
    inset: 0 10px 0 0;
    z-index: -1;
    border-radius: var(--radius-card);
    border: 1px solid var(--dash-line);
    box-shadow: inset 0 1px #ffffff08;
    background-color: var(--color-bg-1);
    background-image: linear-gradient(
      122deg,
      color-mix(in srgb, var(--color-text) 3%, transparent),
      transparent 79%
    );
  }
  .task-slot::after {
    position: absolute;
    content: '';
    pointer-events: none;
    inset: 0 10px 0 0;
    z-index: -1;
    border-radius: var(--radius-card);
    opacity: 0;
    background: radial-gradient(
      ellipse at var(--beam-x, 50%) var(--beam-y, 50%),
      color-mix(in srgb, var(--color-text) 8%, transparent),
      transparent 76%
    );
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .task-list:not([data-dragging]) .task-slot:hover::after {
      opacity: 1;
    }
    .task-list:not([data-dragging]) .task-slot:hover::before,
    .task-list:not([data-dragging]) .task-slot:hover::after {
      transform: perspective(720px) rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))
        scale(0.987);
    }
    .task-slot::after {
      transition:
        transform 470ms var(--ease-brand),
        opacity 0.32s;
    }
  }
  .task-slot.overdue::before {
    background-image: radial-gradient(
      ellipse at 0% 0%,
      color-mix(in srgb, var(--color-red-soft) 8%, transparent),
      transparent 76%
    );
  }
  .task-slot:last-child {
    padding-right: var(--inset);
  }
  .task-slot:last-child::after,
  .task-slot:last-child::before {
    right: 0;
  }
  @container work (width < 430px) {
    .task-slot {
      padding-right: var(--inset);
    }
    .task-slot::before {
      right: 0;
    }
  }
  .task-copy :global(svg) {
    position: absolute;
    right: 2px;
    bottom: 2px;
    opacity: 0;
    color: var(--color-text-muted);
    translate: -3px 3px;
  }
  .filter-count {
    font-size: 12px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    margin-left: 6px;
  }
  @container work (width < 560px) {
    .filter-count {
      display: none;
    }
  }
  .task-meta {
    color: var(--color-text-muted);
    font: 400 clamp(13px, 1cqi, 15px)/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
    min-height: 1.35em;
    padding-left: 2px;
    max-width: calc(100% - 5px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .task-meta :is(time, span) + span::before {
    content: ' · ';
  }
  .current .task-meta {
    color: var(--color-text);
  }
  .task-meta.overdue {
    color: var(--color-danger);
  }
  .marker {
    display: inline-block;
    vertical-align: 0.1em;
    margin-right: 8px;
    height: 7px;
    width: 7px;
    border-radius: 50%;
    border: 1px solid currentColor;
  }

  .overdue .marker {
    background: currentColor;
  }
  .done .marker {
    color: var(--color-success);
    background: currentColor;
  }
  .detail {
    position: relative;
    overflow: clip;
    padding-block: 2px;
  }
  .task-item {
    position: relative;
    display: grid;
    grid-template-columns: var(--axis) minmax(0, 1fr);
    padding-right: 2px;
    translate: var(--swipe-x, 0) 0;
  }

  .task-copy {
    grid-column: 2;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 44px;
    font: 560 clamp(15px, 1.27cqi, 18px)/1.35 var(--font-sans);
    letter-spacing: -0.017em;
    color: var(--color-text);
  }
  .task-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }
  .task-caption {
    padding-right: 19px;
    font: 400 clamp(12px, 1cqi, 15px)/1.4 var(--font-sans);
    color: var(--color-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .task-tools,
  .task-tools span,
  .toggle-progress {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .task-tools {
    justify-content: space-between;
    margin-top: auto;
    padding-top: 5px;
    border-top: 1px solid var(--dash-line);
    min-height: 42px;
    font: 470 12px/1.3 var(--font-sans);
    color: var(--color-text-muted);
  }
  .task-tools .high {
    color: var(--color-danger);
  }
  .toggle-progress {
    box-shadow: none;
    background: transparent;
    color: var(--color-text);
    min-height: 34px;
    padding-inline: 9px;
    border-radius: var(--radius-btn);
    margin-right: -6px;
  }
  .toggle-progress:is(:hover, :focus-visible) {
    background-color: var(--color-bg-3);
  }
  .toggle-progress:active {
    scale: 0.96;
  }
  .current .toggle-progress {
    color: var(--color-text-muted);
  }
  .current .marker {
    box-shadow:
      0 0 0 2px var(--color-bg-1),
      0 0 0 3px currentColor;
    border: none;
    background-color: currentColor;
  }
  @media (pointer: coarse) {
    .toggle-progress {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .task-tools,
    .toggle-progress {
      transition:
        background-color 0.32s,
        color 0.32s,
        scale 0.25s var(--ease-brand);
    }
    .toggle-progress :global(svg) {
      transition: translate 0.36s var(--ease-brand);
    }
    .toggle-progress:hover :global(svg) {
      translate: 2px 0;
    }
    .toggle-progress[aria-busy='true'] :global(svg) {
      animation: task-busy 850ms linear infinite;
    }
    @keyframes task-busy {
      to {
        rotate: 1turn;
      }
    }
    .task-slot:not(:only-child):is(:hover, :focus-within)::before {
      box-shadow:
        inset 0 1px color-mix(in srgb, var(--color-text) 24%, transparent),
        inset 0 24px 48px -24px color-mix(in srgb, var(--color-text) 8%, transparent);
    }
  }
  .task-slot.departing {
    pointer-events: none;
  }
  .departing .task-item {
    opacity: 0;
  }
  .task-item:global([data-swiping]) {
    cursor: grabbing;
  }
  .confirmed .task-title {
    color: var(--color-success);
  }
  .complete-task {
    display: flex;
    height: 44px;
    width: var(--axis);
    align-items: flex-start;
    padding: 2px 0 0 2px;
    touch-action: pan-y pinch-zoom;
  }

  .check-target {
    width: 23px;
    height: 23px;
    border-radius: 50%;
    border: 1.5px solid var(--color-text-muted);
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
  }
  .complete-task[aria-disabled='true'] {
    cursor: default;
  }
  .complete-task[aria-disabled='false']:is(:hover, :focus-visible) .check-target,
  .confirmed .check-target {
    color: var(--color-success);
    border-color: currentColor;
    background: color-mix(in srgb, var(--color-success) 10%, transparent);
  }
  .complete-task:not(:hover, :focus-visible, [aria-busy='true'])
    .check-target:not(.waiting)
    :global(svg:not(.confirmed)) {
    opacity: 0;
  }

  .pager {
    margin-left: auto;
    justify-content: end;
    gap: 4px;
    font: 400 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .task-empty {
    padding-block: 12px;
    min-height: 80px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;

    font-size: 13px;
    color: var(--color-text-muted);

    gap: 10px;
  }
  .task-empty button,
  .action-error button {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
    min-height: 40px;
  }
  .action-error {
    font-size: 13px;
    color: var(--color-danger);
  }
  .pending-row {
    justify-content: center;
    gap: 12px;
  }
  .pending-row span {
    height: 14px;
    width: 62%;
    background: var(--color-bg-3);
    border-radius: 2px;
  }
  .pending-row .pending-copy {
    width: 85%;
    height: 20px;
  }
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: 1px;
  }
  .complete-task:focus-visible {
    outline: none;
  }
  .complete-task:focus-visible .check-target {
    outline: 2px solid var(--color-text);
    outline-offset: 3px;
  }

  @container work (min-width:660px) {
    .task-slot:only-child {
      flex-direction: row;
      align-items: center;
      gap: 20px;
    }
    .task-slot:only-child .task-tools {
      margin-block: auto;
      gap: 12px;
      padding: 0;
      border-top: none;
    }
    .task-slot:only-child .task-meta {
      min-height: 0;
      flex-shrink: 0;
      padding-right: 20px;
      border-right: 1px solid var(--dash-line);
    }
    .task-slot:only-child .detail {
      flex: 1;
    }
  }
  @container work (width < 900px) {
    header {
      flex-wrap: wrap;
      row-gap: 0;
      margin-bottom: 16px;
    }
    .filters {
      gap: 22px;
    }
    .pager + .actions {
      margin-left: auto;
    }
    header {
      display: grid;
      grid-template-columns: 1fr auto;
      column-gap: 0;
    }
    .actions {
      grid-area: 1/1/2/3;
      justify-self: end;
    }
    h2 {
      grid-area: 1/1;
    }
    .filters {
      grid-area: 2/1/3/3;
      width: fit-content;
    }
    .pager {
      grid-area: 2/1/3/3;
      justify-self: end;
    }
    .filters button {
      min-height: 44px;
    }
    .actions {
      gap: 6px;
    }
    .create,
    .all,
    .refresh-tasks,
    .pager button {
      min-height: 44px;
    }

    .task-meta {
      font-size: 12px;
    }
  }
  @container work (width < 430px) {
    .filters {
      gap: 14px;
    }
    .filters button {
      font-size: 12px;
    }
    .pager span {
      display: none;
    }
    .all {
      font-size: 12px;
      gap: 3px;
    }
    .actions {
      gap: 4px;
    }
    .create {
      font-size: 12px;
      gap: 4px;
    }
  }
  @container work (width < 360px) {
    .date {
      display: none;
    }
  }
  @container work (width < 340px) {
    .create {
      width: 44px;
      justify-content: center;
      padding: 0;
    }
    .create span {
      display: none;
    }
    .filters {
      gap: 10px;
    }
    .pager {
      gap: 0;
    }
    .pager button {
      width: 34px;
    }
  }
  .quiet header {
    margin-bottom: 0;
  }
  .quiet .task-empty {
    justify-content: flex-start;
    min-height: 44px;
    padding-block: 4px;
    font-weight: 400;
  }

  @media (pointer: coarse) {
    .work {
      --axis: 36px;
    }
    .complete-task {
      padding-left: 6px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .task-meta,
    .marker {
      animation: stage-in 410ms var(--ease-brand);
    }
    @keyframes stage-in {
      from {
        opacity: 0;
        translate: 0 3px;
      }
    }
    .task-copy :global(svg) {
      transition:
        opacity 240ms,
        translate 350ms var(--ease-brand);
    }
    .task-slot::before,
    .marker {
      transition:
        background-color var(--ui-transition),
        border-color var(--ui-transition),
        box-shadow var(--ui-transition),
        transform 470ms var(--ease-brand);
    }
    .task-caption,
    .task-title {
      transition: color var(--ui-transition);
    }
    .create :global(svg) {
      transition: transform 220ms var(--ease-brand);
    }
    .create:hover :global(svg) {
      transform: rotate(90deg);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    .all,
    .create,
    .task-item,
    .check-target {
      transition:
        color var(--ui-transition),
        background-color var(--ui-transition),
        border-color var(--ui-transition);
    }

    .complete-task :global(svg) {
      transition: opacity 180ms ease-out;
    }
    .refresh-tasks :global(svg),
    .pager :global(svg),
    .all :global(svg) {
      transition: transform 240ms var(--ease-brand);
    }
    .refresh-tasks:hover :global(svg) {
      transform: rotate(-25deg);
    }
    .all:hover :global(svg) {
      transform: translate(1px, -1px);
    }
    .pager button[aria-disabled='false']:hover :global(svg) {
      transform: translateX(2px);
    }
    .pager button[aria-disabled='false']:first-of-type:hover :global(svg) {
      transform: translateX(-2px);
    }
    .spinning :global(svg) {
      animation: turn 900ms linear infinite;
    }
    @keyframes turn {
      to {
        transform: rotate(-360deg);
      }
    }
  }
  .swipe-track {
    --swipe-accent: var(--color-success);
    --status-fade-accent: var(--swipe-accent);
    --status-fade-strength: var(--swipe-tint, 3%);
    --status-fade-base: var(--color-bg-0);
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr);
    align-items: center;
    column-gap: 10px;
    padding-inline: 2px;
    opacity: 0;
    pointer-events: none;
    color: var(--color-text-muted);

    font: 600 13px/1.35 var(--font-sans);
    white-space: nowrap;
  }
  .swipe-track .check-target {
    width: 22px;
    height: 22px;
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

    .task-item:global([data-swiping]) {
      transition: none;
    }
    .departing:not(.confirming-swipe) .task-item {
      translate: 0 -12px;
      transition:
        opacity 220ms ease-out,
        translate 280ms var(--ease-brand);
    }
    .departing.confirming-swipe .task-item {
      translate: calc(100% + 24px) 0;
      transition:
        background-color 260ms ease,
        border-color 260ms ease,
        translate var(--task-move-duration) cubic-bezier(0.18, 0.62, 0.35, 1),
        opacity 200ms ease-in 80ms;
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
  @media (prefers-reduced-motion: reduce) {
    .confirmed-swipe .task-item,
    .failed-swipe:not(.returning-swipe) .task-item {
      opacity: 0;
    }
  }

  /* A diary keeps the time and the current action on their own tracks.
     The checkbox gesture stays horizontal, independent of list scrolling. */
  .vertical header {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr) max-content;
    gap: 4px 15px;
    margin-bottom: 8px;
    align-items: center;
  }
  .vertical h2 {
    grid-area: 1/1;
    gap: 10px;
  }
  .vertical .actions {
    grid-area: 1/3;
    min-width: 0;
  }
  .vertical .pending-count {
    grid-area: 1/2;
    font: 470 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .vertical .filters {
    grid-area: 2/1/3/4;
    border-bottom: 1px solid var(--dash-line);
    width: 100%;
    gap: clamp(16px, 4cqi, 32px);
  }
  .vertical .filter-count {
    display: inline;
  }
  .vertical .task-list {
    display: flex;
    flex-direction: column;
    max-height: var(--max-list, 440px);
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: thin;
    scroll-snap-type: y proximity;
    overscroll-behavior-x: auto;
    overflow-anchor: none;
    scroll-padding-block: 4px;
  }
  .vertical .task-list.reflow {
    scroll-snap-type: none;
  }
  .vertical .task-slot {
    --inset: clamp(8px, 1.35cqi, 14px);
    --axis: 32px;
    flex-shrink: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
    grid-template-areas: 'meta buttons' 'task buttons';
    row-gap: 6px;
    column-gap: 12px;
    padding: 13px var(--inset) 12px;
    align-items: center;
    scroll-snap-align: start;
  }
  .vertical .task-slot .task-meta {
    grid-area: meta;
    border: 0;
    padding: 0 0 0 2px;
    font: 460 12px/1.34 var(--font-sans);
    min-height: 16px;
  }
  .vertical .task-slot .detail {
    grid-area: task;
  }
  .vertical .task-slot .task-tools {
    grid-area: buttons;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-end;
    margin: auto 0;
    gap: 5px;
    border: none;
    padding: 0;
    min-width: 83px;
  }
  .vertical .task-slot .task-tools span {
    padding-right: 7px;
  }
  .vertical .toggle-progress {
    margin: 0;
    min-width: 86px;
    justify-content: center;
    background: color-mix(in srgb, var(--color-text) 5%, transparent);
  }
  .vertical .toggle-progress:is(:hover, :focus-visible) {
    background: var(--color-interaction-active);
  }
  .vertical .task-slot::before,
  .vertical .task-slot::after {
    border: 0;
    border-radius: 4px;
    box-shadow: none;
    background: none;
    inset: 3px 0;
  }
  .vertical .task-slot + .task-slot {
    border-top: 1px solid var(--dash-line);
  }
  .vertical .task-slot.current::before {
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-text) 5%, transparent),
      transparent
    );
  }
  .vertical .task-list .task-slot:is(:hover, :focus-within)::before {
    transform: none;
    background-color: color-mix(in srgb, var(--color-text) 5%, transparent);
  }
  .vertical .marker {
    margin-right: 12px;
    margin-left: 5px;
  }
  .vertical .task-caption {
    font: 510 12px/1.45 var(--font-sans);
    white-space: normal;
    overflow-wrap: anywhere;
    padding-right: 2px;
    letter-spacing: 0;
  }
  .vertical .task-copy {
    gap: 4px;
    font: 570 clamp(14px, 2.4cqi, 17px)/1.35 var(--font-sans);
  }
  .vertical .complete-task {
    padding: 1px 0 0 1px;
  }
  .vertical .check-target {
    width: 20px;
    height: 20px;
    border-radius: 50%;
  }
  .vertical .task-slot:focus-within .check-target {
    outline-offset: 1px;
  }
  .vertical .task-slot.done::before {
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-success) 14%, transparent),
      transparent
    );
  }
  .vertical.quiet .task-empty {
    padding: 18px 12px;
    border-top: 1px solid var(--dash-line);
  }
  .vertical[data-design='agenda'] .task-list {
    --max-list: 480px;
  }
  .vertical[data-design='agenda'] .task-slot {
    padding-block: 15px;
  }
  .vertical[data-design='agenda'] .date {
    width: 34px;
    height: 35px;
    font-size: 16px;
  }
  .vertical[data-design='agenda'] .task-slot .task-meta {
    padding-left: var(--axis);
  }
  .vertical[data-design='agenda'] .marker {
    display: none;
  }
  .vertical[data-design='agenda'] .task-copy::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 -7px;
    width: 2px;
    background: var(--color-border);
  }
  .vertical[data-design='agenda'] .current .task-copy::before {
    background: var(--color-text-muted);
  }
  .vertical[data-design='cockpit'] .task-list {
    --max-list: 338px;
  }
  .vertical[data-design='cockpit'] .task-slot {
    padding-block: 10px;
  }
  .vertical[data-design='cockpit'] .task-copy {
    min-height: 40px;
  }
  .vertical[data-design='cockpit'] .task-slot .task-tools {
    align-items: center;
    gap: 2px;
  }
  .vertical[data-design='cockpit'] .task-slot .task-tools span {
    padding: 0;
  }
  .vertical[data-design='cockpit'] .task-tools .toggle-progress {
    background: none;
  }
  .vertical[data-design='pulso'] .task-list {
    --max-list: 332px;
  }
  .work .complete-task .check-target {
    border-radius: 50%;
    width: 26px;
    height: 26px;
  }
  .work .complete-task {
    width: 44px;
    height: 44px;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .work .task-slot {
    --axis: 44px;
  }
  .work .task-title {
    -webkit-line-clamp: unset;
    line-clamp: unset;
    overflow: visible;
  }
  .work .actions > .create {
    min-height: 44px;
    color: var(--color-bg-0);
    background: var(--color-text);
    border: 0;
    border-radius: 22px;
    font-weight: 650;
  }
  .work .actions > .refresh-tasks {
    width: 44px;
    height: 44px;
  }
  .work .actions > .all {
    min-height: 44px;
    font-weight: 640;
  }
  .work .actions > a:global([data-crm-press]) {
    opacity: 0.76;
  }
  .work .filters button {
    min-height: 44px;
    font-weight: 605;
  }
  .work .filters button[aria-pressed='true'] {
    font-weight: 690;
  }
  .vertical[data-design='original'] h2 {
    font: 730 var(--dash-title, 19px)/1.3 var(--font-display);
  }
  .vertical[data-design='original'] .task-list {
    --max-list: 370px;
    scroll-padding-bottom: 16px;
  }
  .vertical[data-design='original'] .task-slot {
    padding-inline: 0;
    gap: 3px 4px;
    --axis: 46px;
  }
  .vertical[data-design='original'] .task-caption {
    white-space: normal;
    overflow-wrap: anywhere;
    padding-right: 2px;
    letter-spacing: 0;
    font: 525 12.5px/1.45 var(--font-sans);
  }
  .vertical[data-design='original'] .task-copy {
    font: 670 clamp(14px, 1.8cqi, 16px)/1.4 var(--font-display);
    letter-spacing: -0.01em;
    justify-content: center;
  }
  .vertical[data-design='original'] .task-copy :global(svg) {
    display: none;
  }
  .vertical[data-design='original'] .task-slot .task-meta {
    font-weight: 605;
    padding-left: var(--axis);
    white-space: normal;
  }
  .vertical[data-design='original'] .marker {
    display: none;
  }
  .vertical[data-design='original'] .task-tools .toggle-progress {
    min-height: 44px;
    min-width: 78px;
    border-radius: 23px;
    background: var(--color-bg-1);
    color: var(--color-text);
    font-weight: 665;
  }
  .vertical[data-design='original'] .task-tools .toggle-progress:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  .vertical[data-design='original'] .task-tools .toggle-progress .verb {
    display: block;
  }
  .vertical[data-design='original'] .task-tools > span {
    padding-inline: 0;
    font-weight: 590;
  }
  .vertical[data-design='original'] .task-tools {
    align-items: center;
  }
  @container work (width>=700px) {
    .vertical[data-design='original'] .task-slot {
      grid-template-columns: minmax(122px, 19%) minmax(0, 1fr) max-content;
      grid-template-areas: 'meta task buttons';
      padding-block: 13px;
    }
    .vertical[data-design='original'] .task-slot .task-meta {
      padding-left: 6px;
      max-width: none;
      font-size: 13px;
    }
    .vertical[data-design='original'] .task-slot .task-tools {
      flex-direction: row;
      align-items: center;
      gap: 18px;
    }
  }
  @container work (width<466px) {
    .work .actions > .create {
      padding: 0;
      min-width: 44px;
      width: 44px;
      justify-content: center;
    }
    .work .actions > .create span {
      display: none;
    }
    .vertical .actions {
      gap: 4px;
    }
    .vertical[data-design='original'] .pending-count {
      display: block;
      grid-area: 2/1/3/4;
      font-size: 12px;
    }
    .vertical[data-design='original'] .filters {
      grid-area: 3/1/4/4;
      gap: clamp(10px, 4cqi, 19px);
    }
    .vertical[data-design='original'] .filters button {
      font-size: 12px;
    }
    .vertical[data-design='original'] .filter-count {
      display: inline;
    }
  }
  @container work (width<357px) {
    .vertical[data-design='original'] .task-tools .toggle-progress {
      padding: 0 6px;
      min-width: 62px;
    }
    .vertical[data-design='original'] .toggle-progress :global(svg) {
      display: none;
    }
    .vertical[data-design='original'] .task-title {
      -webkit-line-clamp: unset;
      line-clamp: unset;
    }
    .vertical[data-design='original'] .task-caption {
      font-size: 12px;
    }
  }
  @container work (width<288px) {
    .vertical[data-design='original'] .filter-count {
      display: none;
    }
    .vertical[data-design='original'] .task-tools .toggle-progress {
      font-size: 11.5px;
      min-width: 52px;
    }
  }
  .vertical[data-design='pulso'] .task-slot {
    padding-block: 12px;
  }
  @container work (width >= 735px) {
    .vertical[data-design='pulso'] .task-slot,
    .vertical[data-design='cockpit'] .task-slot {
      grid-template-columns: minmax(116px, 21%) minmax(0, 1fr) max-content;
      grid-template-areas: 'meta task buttons';
      padding-block: 14px;
    }
    .vertical[data-design='pulso'] .task-slot .task-meta,
    .vertical[data-design='cockpit'] .task-slot .task-meta {
      white-space: normal;
    }
    .vertical[data-design='pulso'] .task-slot .task-tools,
    .vertical[data-design='cockpit'] .task-slot .task-tools {
      flex-direction: row;
      align-items: center;
      gap: 12px;
    }
  }
  @container work (width < 560px) {
    .vertical .pending-count {
      display: none;
    }
    .vertical header {
      column-gap: 5px;
    }
    .vertical .actions {
      gap: 5px;
    }
    .vertical .task-slot .task-tools {
      min-width: 0;
    }
    .vertical .task-slot .task-meta {
      white-space: normal;
    }
    .vertical .toggle-progress {
      padding-inline: 6px;
      gap: 5px;
      min-width: 73px;
      font-size: 12px;
    }
    .vertical .task-slot {
      padding-inline: 4px;
      column-gap: 6px;
    }
    .vertical .task-copy :global(svg) {
      display: none;
    }
    .vertical .task-caption {
      padding: 0;
    }
  }
  @container work (width < 357px) {
    .vertical .actions .all {
      gap: 3px;
    }
    .vertical .task-slot {
      --axis: 44px;
    }
    .vertical .filter-count {
      display: none;
    }
    .vertical .task-slot .task-title {
      line-clamp: 3;
      -webkit-line-clamp: 3;
    }
    .vertical .task-tools .toggle-progress {
      min-width: 44px;
    }
    .vertical .task-tools .toggle-progress .verb {
      display: block;
    }
    .vertical .task-tools .toggle-progress :global(svg) {
      display: none;
    }
    .vertical .task-tools .toggle-progress {
      min-height: 44px;
      min-width: 60px;
      font-size: 12px;
      justify-content: center;
    }
    .vertical .task-tools .toggle-progress[aria-busy='true'] :global(svg) {
      display: block;
    }
    .vertical .task-tools .toggle-progress[aria-busy='true'] .verb {
      display: none;
    }
    .vertical .task-slot .task-tools span {
      font-size: 11px;
      padding: 0;
    }
    .vertical .task-slot .task-tools span :global(svg) {
      display: none;
    }
    .vertical[data-design='agenda'] .task-meta {
      padding-left: 0;
    }
  }
  .work[data-design='panorama'] .task-slot::before {
    border: 0;
    border-radius: 2px;
    background: linear-gradient(120deg, var(--color-bg-2), var(--color-bg-1));
    box-shadow: inset 0 1px 0 var(--color-border-strong);
  }
  .work[data-design='panorama'] .task-slot.overdue::before {
    box-shadow: inset 0 1px 0 var(--color-danger);
  }
  .work[data-design='panorama'] .task-slot {
    --inset: clamp(16px, 1.8cqi, 24px);
    gap: 18px;
  }
  .work[data-design='panorama'] .task-copy {
    font-weight: 550;
    letter-spacing: -0.02em;
  }
  .work[data-design='panorama'] .check-target {
    border-radius: 50%;
  }
  .work[data-design='panorama'] .task-tools {
    border: 0;
  }
  .work[data-design='galeria'] .task-slot::before {
    box-shadow: none;
    background: var(--color-bg-1);
    border: 0;
  }
  .work[data-design='galeria'] .task-list .task-slot:hover::before {
    background: var(--color-bg-2);
  }
  @media (prefers-reduced-motion: no-preference) {
    .work:not([data-design='original']) .verb {
      animation: verb-in 0.32s var(--ease-brand);
    }
    .work:not([data-design='original']) .done:not(.confirming-swipe) .check-target {
      animation: approve 0.71s var(--ease-brand);
    }
    .work:not([data-design='original']) .done .task-title {
      animation: finish 0.54s var(--ease-brand) both;
    }
    .vertical .task-slot::before {
      transition: background-color 0.27s;
    }
    .vertical .task-tools button :global(svg) {
      transition: translate 0.34s var(--ease-brand);
    }
    .vertical .task-tools button:hover :global(svg) {
      translate: 1px;
    }
    .vertical .task-slot.done:not(.confirming-swipe)::before {
      animation: brush 0.58s var(--ease-brand);
    }
    @keyframes approve {
      0% {
        box-shadow: 0 0 0 0 color-mix(in srgb, var(--color-success) 48%, transparent);
        scale: 0.9;
      }
      42% {
        scale: 1.07;
      }
      100% {
        box-shadow: 0 0 0 12px transparent;
        scale: 1;
      }
    }
    @keyframes finish {
      from {
        translate: 0;
        opacity: 1;
      }
      to {
        translate: 3px;
        opacity: 0.76;
      }
    }
    @keyframes verb-in {
      from {
        opacity: 0;
        translate: 0 3px;
      }
    }
    @keyframes brush {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
  }

  /* The photo collection also works as a queue of jobs on cars. Badges
     identify the make, never a speculative photo of a different vehicle. */
  [data-design='galeria'] header {
    display: grid;
    grid-template-columns: 1fr max-content;
    gap: 6px;
    align-items: center;
  }
  [data-design='galeria'] h2 {
    grid-area: 1/1;
  }
  [data-design='galeria'] .actions {
    grid-area: 1/2;
  }
  [data-design='galeria'] .pager {
    grid-area: 2/2;
    justify-self: end;
  }
  [data-design='galeria'] .filters {
    grid-area: 2/1/3/3;
    width: fit-content;
  }
  [data-design='galeria'] .task-meta {
    font-size: 12px;
    min-height: 36px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    white-space: normal;
  }
  [data-design='galeria'] .task-slot:has(.task-brand) .task-meta {
    padding-right: 46px;
  }
  [data-design='galeria'] .task-slot .detail {
    min-height: 61px;
  }
  [data-design='galeria'] .task-tools {
    border-style: dashed;
  }
  [data-design='galeria'] .task-caption {
    font-weight: 490;
  }
  .task-brand {
    position: absolute;
    display: grid;
    place-items: center;
    top: var(--inset);
    right: calc(var(--inset) + 10px);
    width: 36px;
    height: 36px;
    color: var(--color-text-muted);
    pointer-events: none;
  }
  .task-brand:has(:global(img)) :global(svg) {
    display: none;
  }
  @container work (width>=660px) {
    [data-design='galeria'] .task-slot:only-child .task-brand {
      position: static;
      flex-shrink: 0;
    }
    [data-design='galeria'] .task-slot:only-child:has(.task-brand) .task-meta {
      padding-right: 14px;
    }
  }
  @container work (width<520px) {
    [data-design='galeria'] .filters {
      gap: clamp(7px, 3cqi, 14px);
    }
    [data-design='galeria'] .filters button {
      font-size: 12px;
    }
    [data-design='galeria'] .pager span {
      display: none;
    }
    [data-design='galeria'] .pager {
      gap: 0;
    }
    [data-design='galeria'] .pager button {
      width: 36px;
    }
  }
  @container work (width<340px) {
    [data-design='galeria'] header {
      grid-template-columns: 1fr auto;
    }
    [data-design='galeria'] .filters {
      gap: 0;
      justify-content: space-between;
      width: 100%;
    }
    [data-design='galeria'] .pager {
      grid-area: 1/2;
      justify-self: start;
      margin-left: -80px;
    }
    [data-design='galeria'] .pager button {
      width: 37px;
    }
    [data-design='galeria'] .all {
      font-size: 0;
      gap: 0;
      min-width: 36px;
      justify-content: center;
    }
  }
  .work[data-design='panorama'] .task-list {
    counter-reset: entry;
  }
  .work[data-design='panorama'] .task-slot {
    counter-increment: entry;
  }
  .work[data-design='panorama'] .task-slot:not(:only-child) .task-meta {
    padding-right: 40px;
    min-height: 20px;
  }
  .work[data-design='panorama'] .task-slot:not(:only-child) .task-meta::after {
    content: counter(entry, decimal-leading-zero);
    position: absolute;
    right: calc(var(--inset) + 8px);
    top: calc(var(--inset) - 6px);
    font: 645 clamp(21px, 3cqi, 32px)/1 var(--font-numeric);
    color: var(--color-border-strong);
    letter-spacing: -0.02em;
  }
  .work[data-design='panorama'] .task-slot .task-meta {
    letter-spacing: 0.03em;
  }
  .work[data-design='panorama'] .task-slot .toggle-progress {
    font: 645 13px/1.2 var(--font-sans);
    letter-spacing: 0;
    gap: 7px;
  }
  .work[data-design='panorama'] .current .task-meta::after {
    color: var(--color-red-soft);
  }
  .work[data-design='panorama'] .task-list .task-slot:is(:hover, :focus-within) .task-meta::after {
    color: var(--color-text-muted);
    translate: -3px 0;
  }
  .vertical[data-design='pulso'] .task-list {
    --max-list: 415px;
    gap: 8px;
  }
  .vertical[data-design='pulso'] .task-slot {
    border: 0;
    padding: 16px var(--inset);
  }
  .vertical[data-design='pulso'] .task-slot::before {
    background: var(--color-bg-1);
    inset: 0;
    border-radius: var(--radius-card);
  }
  .vertical[data-design='pulso'] .task-slot.current::before {
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-red-soft) 11%, var(--color-bg-1)),
      var(--color-bg-1)
    );
  }
  .vertical[data-design='pulso'] .task-slot.current .marker {
    color: var(--color-red-soft);
  }
  .vertical[data-design='pulso'] .task-slot .toggle-progress {
    border-radius: var(--radius-btn);
  }
  .vertical[data-design='pulso'] .task-slot .check-target {
    border-radius: 50%;
  }
  @media (prefers-reduced-motion: no-preference) {
    .work[data-design='panorama'] .task-slot .task-meta::after,
    .task-brand {
      transition:
        color 0.4s,
        translate 0.42s var(--ease-brand),
        scale 0.42s var(--ease-brand);
    }
    .task-slot:is(:hover, :focus-within) .task-brand {
      translate: 0 -2px;
      scale: 1.04;
    }
  }
</style>
