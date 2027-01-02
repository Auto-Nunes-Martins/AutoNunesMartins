<script lang="ts">
  import { brand } from '$lib/brand/config';
  import { lisbonClock } from '$lib/components/task/lisbonClock';
  import TaskToolbar from './TaskToolbar.svelte';
  import TaskOptions from './TaskOptions.svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { tick, untrack } from 'svelte';
  import { CircleCheck, Clock3, ListTodo, Plus } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { page, navigating } from '$app/stores';
  import {
    dndzone,
    DRAGGED_ELEMENT_ID,
    SOURCES,
    TRIGGERS,
    SHADOW_ITEM_MARKER_PROPERTY_NAME,
    type DndEvent,
  } from 'svelte-dnd-action';
  import { flip } from 'svelte/animate';
  import { toast } from 'svelte-sonner';
  import InfoTip from '$lib/components/common/InfoTip.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import TaskJournal from './TaskJournal.svelte';
  import { agendaRows } from '$lib/components/task/agenda';
  import { onMount } from 'svelte';
  import TaskCard from '$lib/components/task/TaskCard.svelte';
  import { taskNoticeId } from '$lib/components/task/taskSavedToast';
  import {
    copyBoard,
    moveTask,
    taskColumn,
    taskMovePayload,
    type TaskBoard,
  } from '$lib/components/task/board';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatDate } from '$lib/utils/format';
  import type { TaskDto } from '$lib/server/tasks';
  import type { TaskMove, TaskStatus } from '@anm/types';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  interface QueuedMove {
    task: TaskDto;
    payload: TaskMove;
    previous: TaskBoard;
    source: MoveSource;
  }

  type MoveSource = SOURCES | 'status-control' | 'quick-check';

  let { data }: Props = $props();
  const navigation = filterNavigation(() => upcoming ?? $page.url);

  const COLUMN_DEFS = [
    { status: 'TODO', label: 'A Fazer', color: 'var(--color-text-muted)', icon: ListTodo },
    { status: 'IN_PROGRESS', label: 'Em Curso', color: 'var(--color-info)', icon: Clock3 },
    { status: 'DONE', label: 'Concluído', color: 'var(--color-success)', icon: CircleCheck },
  ] as const;

  // Local mutable copy of active (non-standby) tasks so DnD can update
  // positions optimistically.
  let board = $state<Record<TaskStatus, TaskDto[]>>({
    TODO: [],
    IN_PROGRESS: [],
    DONE: [],
  });

  // Scheduled (standby) tasks live alongside the board but outside the
  // dndzone — they're not draggable. Only shown when the user toggled the
  // "Tarefas agendadas" filter on (otherwise the backend filters them out).
  let standbyTasks = $state<TaskDto[]>([]);

  // A recurring task in TODO with a future dueDate is "scheduled" — already
  // spawned by a previous completion but not yet active.
  function isStandby(t: TaskDto): boolean {
    if (t.status !== 'TODO' || t.recurrence === 'NONE' || !t.dueDate) return false;
    return t.dueDate.slice(0, 10) > today;
  }

  const timeline = $derived($page.url.searchParams.get('vista') !== 'quadro');
  const today = $derived($lisbonClock.day);
  const rows = $derived(
    timeline
      ? agendaRows([...board.TODO, ...board.IN_PROGRESS, ...standbyTasks, ...board.DONE], today)
      : [],
  );
  let dragStart = $state<TaskBoard | null>(null);
  let dropColumn = $state<TaskStatus | null>(null);
  let queuedMoves = $state.raw<QueuedMove[]>([]);
  const savedVersions = new Map<string, number>();
  let savingMoves = false;
  let moveFailure: { rejected: boolean; verify: boolean } | undefined;
  let moveRevision = 0;
  let needsRefresh = false;
  let refreshingMoves = false;
  let removalTarget = $state<{ task: TaskDto; standby: boolean } | null>(null);
  let removing = $state(false);
  let removalError = $state('');
  let needsVerification = $state(false);
  let verifying = $state(false);
  let statusToRecover: string | null = null;
  let boardFeedback = $state<HTMLDivElement>();
  let boardMessage = $state('');
  let boardElement = $state<HTMLDivElement>();
  let cancelKeyboardDrag = false;
  const duration = $derived($reducedMotion ? 0 : 160);
  const checking = $derived(
    queuedMoves.some((m) => m.source === 'quick-check' || m.source === 'status-control'),
  );
  const moveBlocked = $derived(removing || needsVerification || checking);
  const locked = $derived(queuedMoves.length > 0 || moveBlocked);

  function syncBoard(tasks: TaskDto[]) {
    const next: Record<TaskStatus, TaskDto[]> = { TODO: [], IN_PROGRESS: [], DONE: [] };
    const standby: TaskDto[] = [];
    for (const t of tasks) {
      if (isStandby(t)) standby.push(t);
      else next[t.status].push(t);
    }
    board = next;
    standbyTasks = standby;
    savedVersions.clear();
  }

  // Match the server-rendered lanes to the board that drag-and-drop hydrates.
  untrack(() => syncBoard(data.tasks));

  $effect(() => {
    const tasks = data.tasks;
    // A background refresh must not replace the shadow item during a drag.
    untrack(() => {
      if (!dragStart && !locked && !refreshingMoves) syncBoard(tasks);
    });
  });

  function boardItem(id: string) {
    return [...(boardElement?.querySelectorAll<HTMLElement>('[data-task-id]') ?? [])].find(
      (node) => node.dataset.taskId === id,
    );
  }

  async function restoreFocus(id: string, statusControl = false) {
    await tick();
    const item = boardItem(id);
    const select = statusControl ? item?.querySelector('select') : undefined;
    const focusTarget = (select?.getClientRects().length ? select : item) ?? boardElement;
    focusTarget?.focus({ preventScroll: true });
    // The status selector appends the card to another column, sometimes below the fold.
    // Keep that control reachable without moving the page during a pointer drag.
    if (select && focusTarget === select) {
      // A rollback within the same column can still be moving the card back
      // from its optimistic position. Only follow the currently focused card.
      await new Promise<void>((ready) => requestAnimationFrame(() => ready()));
      const motion = item?.getAnimations() ?? [];
      if (motion.length) await Promise.allSettled(motion.map((a) => a.finished));
      if (document.activeElement !== select) return;
      select.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: $reducedMotion ? 'instant' : 'smooth',
      });
    }
  }

  async function refreshBoard() {
    await invalidateAll();
    if (data.error) throw new Error(data.error);
    syncBoard(data.tasks);
  }

  async function verifyBoard() {
    if (verifying) return;
    verifying = true;
    try {
      await refreshBoard();
      needsVerification = false;
      boardMessage = 'Quadro atualizado com os dados guardados.';
      if (statusToRecover) {
        // A dropped response can hide a move that did reach the server.
        const id = statusToRecover;
        statusToRecover = null;
        const column = COLUMN_DEFS.find(({ status }) => board[status].some((t) => t.id === id));
        if (column) mobileColumn = column.status;
        void restoreFocus(id, true);
      }
    } catch {
      boardMessage =
        'Estado por confirmar. Verifique a ligação e atualize o quadro antes de voltar a mover tarefas.';
      if (statusToRecover) {
        await tick();
        boardFeedback?.focus();
      }
    } finally {
      verifying = false;
    }
  }

  function queueMove(task: TaskDto, status: TaskStatus, previous: TaskBoard, source: MoveSource) {
    if (moveBlocked || moveFailure) return;
    if (boardMessage) toast.dismiss(rejectionId);
    toast.dismiss(taskNoticeId);
    boardMessage = '';
    const changed = moveTask(board, task, status);
    // A drag previews the chosen position. Explicit actions keep their
    // original status until the board has acknowledged that revision.
    if (source === SOURCES.POINTER || source === SOURCES.KEYBOARD) board = changed;
    queuedMoves = [
      ...queuedMoves,
      { task, payload: taskMovePayload(task, status, changed), previous, source },
    ];
    moveRevision++;
    if (source === SOURCES.KEYBOARD) void restoreFocus(task.id);
    void saveMoves();
  }

  async function refreshSavedMoves() {
    if (!needsRefresh || refreshingMoves || queuedMoves.length || dragStart || moveBlocked) return;
    const revision = moveRevision;
    needsRefresh = false;
    refreshingMoves = true;
    try {
      await invalidateAll();
      if (data.error) throw new Error(data.error);
      if (revision !== moveRevision || dragStart) needsRefresh = true;
      else if (!moveBlocked) syncBoard(data.tasks);
    } catch {
      if (revision === moveRevision)
        boardMessage = 'Alteração guardada. Não foi possível atualizar o restante quadro.';
    } finally {
      refreshingMoves = false;
      if (needsRefresh) void refreshSavedMoves();
    }
  }

  async function settleMoves() {
    if (dragStart || savingMoves) return;
    if (!moveFailure) {
      void refreshSavedMoves();
      return;
    }

    // Let both columns finalize the drop before replacing their items.
    await tick();
    const [failed] = queuedMoves;
    if (dragStart || !moveFailure || !failed) return;
    const { rejected, verify } = moveFailure;
    const multiple = queuedMoves.length > 1;
    needsVerification = verify;
    moveFailure = undefined;
    board = failed.previous;
    if (failed.source === 'status-control' || failed.source === 'quick-check') {
      mobileColumn = failed.task.status;
      if (verify) statusToRecover = failed.task.id;
    }
    queuedMoves = [];
    boardMessage = rejected
      ? multiple
        ? 'Os movimentos por guardar foram revertidos.'
        : 'A alteração foi recusada. A tarefa voltou à posição anterior.'
      : 'A resposta não chegou. A verificar o estado guardado…';
    if (rejected) toast.error(boardMessage, { id: rejectionId });
    if (verify) await verifyBoard();
    if (failed.source === SOURCES.KEYBOARD) void restoreFocus(failed.task.id);
    if (!verify && failed.source === 'quick-check') {
      await tick();
      boardItem(failed.task.id)
        ?.querySelector<HTMLButtonElement>('.finish')
        ?.focus({ preventScroll: true });
    } else if (!verify && failed.source === 'status-control')
      void restoreFocus(failed.task.id, true);
    void refreshSavedMoves();
  }

  async function saveMoves() {
    if (savingMoves) return;
    savingMoves = true;
    try {
      for (let move = queuedMoves[0]; move && !moveFailure; move = queuedMoves[0]) {
        const { task, payload } = move;
        // Keep the drop's neighbours and use versions confirmed by earlier saves.
        const version = savedVersions.get(task.id) ?? payload.expectedVersion;
        const withSavedVersion = (anchor: TaskMove['before']) =>
          anchor ? { ...anchor, version: savedVersions.get(anchor.id) ?? anchor.version } : null;
        const res = await sessionFetch(crmPath(`/tarefas/${task.id}/move`), {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            expectedVersion: version,
            before: withSavedVersion(payload.before),
            after: withSavedVersion(payload.after),
          }),
        });
        if (!res.ok) {
          // A timeout or server error can arrive after the write was committed.
          const rejected = res.status >= 400 && res.status < 500;
          moveFailure = { rejected, verify: !rejected || res.status === 409 || res.status === 404 };
          break;
        }
        const result = (await res.json().catch(() => ({}))) as {
          nextCleanupDate?: string | null;
          nextOccurrenceDate?: string | null;
          boardVersion?: number;
        };
        if (!mounted) return;
        if (!Number.isInteger(result.boardVersion)) {
          moveFailure = { rejected: false, verify: true };
          break;
        }
        savedVersions.set(task.id, result.boardVersion ?? version + 1);
        if (move.source === 'quick-check' || move.source === 'status-control') {
          const index = rows.findIndex((row) => row.task.id === task.id);
          const next =
            index >= 0
              ? rows
                  .slice(index + 1)
                  .find((row) => row.index !== 4 && !standbyTasks.includes(row.task))?.task.id
              : undefined;
          const keep =
            document.activeElement === document.body ||
            boardItem(task.id)?.contains(document.activeElement);
          board = moveTask(board, task, payload.status);
          mobileColumn = payload.status;
          if (move.source === 'quick-check' && timeline && payload.status === 'DONE') {
            if (keep) void advance(task.id, next);
          } else if (keep) void restoreFocus(task.id, true);
        }
        if (payload.status === 'DONE' && task.status !== 'DONE')
          acknowledge(task, result.boardVersion ?? version + 1, result);
        else if (task.status === 'DONE' && payload.status !== 'DONE' && mounted)
          toast.success('Tarefa reaberta.', { id: restoreId, description: task.title });
        needsRefresh = true;
        queuedMoves = queuedMoves.slice(1);
      }
    } catch {
      moveFailure = { rejected: false, verify: true };
    } finally {
      savingMoves = false;
      void settleMoves();
    }
  }

  function commitDrag(id: string, source: SOURCES) {
    const previous = dragStart;
    dragStart = null;
    if (moveFailure) {
      void settleMoves();
      return;
    }
    if (!previous) return;
    const originalColumn = taskColumn(previous, id);
    const targetColumn = taskColumn(board, id);
    const task = originalColumn && previous[originalColumn].find((item) => item.id === id);
    const originalIndex = originalColumn
      ? previous[originalColumn].findIndex((item) => item.id === id)
      : -1;
    const targetIndex = targetColumn ? board[targetColumn].findIndex((item) => item.id === id) : -1;
    if (task && targetColumn && (targetColumn !== originalColumn || targetIndex !== originalIndex))
      queueMove(task, targetColumn, previous, source);
    else {
      if (source === SOURCES.KEYBOARD) void restoreFocus(id);
      void settleMoves();
    }
  }

  function consider(status: TaskStatus, event: CustomEvent<DndEvent<TaskDto>>) {
    const { items, info } = event.detail;
    if (info.trigger === TRIGGERS.DRAG_STARTED) {
      cancelKeyboardDrag = false;
      dragStart = copyBoard(board);
      dropColumn = status;
      boardMessage = '';
    }
    if (info.trigger === TRIGGERS.DRAGGED_ENTERED) dropColumn = status;
    if (
      info.trigger === TRIGGERS.DRAGGED_LEFT_ALL ||
      (info.trigger === TRIGGERS.DRAGGED_LEFT && dropColumn === status)
    ) {
      dropColumn = null;
    }
    board = { ...board, [status]: items };
    if (info.trigger === TRIGGERS.DRAG_STOPPED) {
      if (cancelKeyboardDrag && dragStart) {
        board = dragStart;
        dragStart = null;
        boardMessage = 'Movimento cancelado.';
        void restoreFocus(String(info.id));
        void settleMoves();
      } else commitDrag(String(info.id), info.source);
    }
  }

  async function animateDrop(id: string, releasedAt: DOMRect) {
    await tick();
    const card = boardItem(id)?.querySelector<HTMLElement>('.task-card');
    if (!card || $reducedMotion) return;

    const destination = card.getBoundingClientRect();
    const x = releasedAt.left - destination.left;
    const y = releasedAt.top - destination.top;
    if (Math.hypot(x, y) < 1) return;

    // Let the drag library release its lock immediately, then settle the rendered card.
    const settlingStyle = {
      borderColor: 'var(--color-border-strong)',
      pointerEvents: 'none',
      zIndex: 1,
    };
    card.animate(
      [
        { ...settlingStyle, translate: `${x}px ${y}px` },
        { ...settlingStyle, translate: '0px 0px' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.24, 0.65, 0.32, 1)' },
    );
  }

  function finalize(status: TaskStatus, event: CustomEvent<DndEvent<TaskDto>>) {
    const { items, info } = event.detail;
    board = { ...board, [status]: items };
    if (info.source === SOURCES.KEYBOARD) {
      if (info.trigger === TRIGGERS.DROPPED_INTO_ZONE) dropColumn = status;
      return;
    }
    if (info.trigger === TRIGGERS.DROPPED_INTO_ANOTHER) return;
    const releasedAt = !$reducedMotion
      ? document
          .getElementById(DRAGGED_ELEMENT_ID)
          ?.querySelector('.task-card')
          ?.getBoundingClientRect()
      : undefined;
    if (info.trigger === TRIGGERS.DROPPED_OUTSIDE_OF_ANY && dragStart) {
      board = dragStart;
      dragStart = null;
      boardMessage = 'Movimento cancelado.';
      void settleMoves();
    } else commitDrag(String(info.id), info.source);
    if (releasedAt) void animateDrop(String(info.id), releasedAt);
  }
  function requestRemoval(task: TaskDto, standby = false) {
    if (locked || dragStart) return;
    removalError = '';
    removalTarget = { task, standby };
  }

  async function confirmRemoval() {
    if (!removalTarget || locked || dragStart) return;
    const { task, standby } = removalTarget;
    removing = true;
    removalError = '';
    try {
      const res = await sessionFetch(crmPath(`/tarefas/${encodeURIComponent(task.id)}`), {
        method: 'DELETE',
      });
      if (!res.ok && res.status !== 404) throw new Error('Task removal failed');

      const column = taskColumn(board, task.id);
      if (column) board[column] = board[column].filter((item) => item.id !== task.id);
      standbyTasks = standbyTasks.filter((item) => item.id !== task.id);
      removalTarget = null;
      if (res.ok) toast.success(standby ? 'Próxima ocorrência cancelada.' : 'Tarefa eliminada.');
      else toast.message('A tarefa já não está disponível.');
      await restoreFocus(task.id);

      await refreshBoard().catch(() => {
        boardMessage = 'Não foi possível atualizar o restante quadro.';
      });
    } catch {
      removalError = `Não foi possível confirmar a eliminação de «${task.title}». Tente novamente.`;
    } finally {
      removing = false;
    }
  }

  type ScheduleTarget = { task: TaskDto; standby: boolean; deadline: boolean };
  let tools = $state<ScheduleTarget>();
  let repeatReopen = $state<TaskDto>();
  let mounted = false;
  const receiptId = $props.id();
  const rejectionId = receiptId + '-rejection';
  const restoreId = receiptId + '-restore';
  onMount(() => {
    mounted = true;
    return () => {
      mounted = false;
      toast.dismiss(receiptId);
      toast.dismiss(rejectionId);
      toast.dismiss(restoreId);
    };
  });
  const upcoming = $derived(
    $navigating?.to?.url.pathname === $page.url.pathname ? $navigating.to.url : null,
  );
  const switching = $derived(Boolean(upcoming && upcoming.search !== $page.url.search));
  const pendingCount = $derived(board.TODO.length + board.IN_PROGRESS.length + standbyTasks.length);
  const groups = $derived.by(() => {
    const list = new Map<number, { index: number; label: string; count: number }>();
    for (const row of rows) {
      const group = list.get(row.index);
      if (group) group.count++;
      else list.set(row.index, { index: row.index, label: row.label!, count: 1 });
    }
    return [...list.values()];
  });
  function jumpTo(index: number) {
    const target = document.getElementById('task-group-' + index);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start', behavior: $reducedMotion ? 'instant' : 'smooth' });
  }
  function showTools(task: TaskDto, standby: boolean, deadline: boolean) {
    if (locked || dragStart) return;
    const boardVersion = savedVersions.get(task.id) ?? task.boardVersion;
    tools = { task: { ...task, boardVersion }, standby, deadline };
  }
  async function finishTools() {
    const trigger = tools;
    tools = undefined;
    await tick();
    if (!trigger || !mounted) return;
    const item = boardItem(trigger.task.id);
    item
      ?.querySelector<HTMLButtonElement>(trigger.deadline ? '.when' : '.options')
      ?.focus({ preventScroll: true });
  }
  async function scheduleUpdated(label: string) {
    const target = tools;
    tools = undefined;
    const id = target?.task.id;
    try {
      await refreshBoard();
      boardMessage = '';
      if (!mounted) return;
      toast.success(label, { description: target?.task.title });
      await tick();
      const when = id && boardItem(id)?.querySelector<HTMLButtonElement>('.when');
      if (when) {
        when.focus({ preventScroll: true });
        when.scrollIntoView({ block: 'nearest', behavior: $reducedMotion ? 'instant' : 'smooth' });
      } else boardElement?.focus({ preventScroll: true });
    } catch {
      needsVerification = true;
      boardMessage =
        'Não foi possível atualizar a agenda. Verifique o estado guardado antes de continuar.';
      await tick();
      boardFeedback?.focus();
    }
  }
  function askDelete() {
    const target = tools;
    tools = undefined;
    if (target) requestRemoval(target.task, target.standby);
  }
  function quickCheck(task: TaskDto) {
    if (task.status === 'DONE' && task.recurrence !== 'NONE') {
      repeatReopen = task;
      return;
    }
    queueMove(task, task.status === 'DONE' ? 'TODO' : 'DONE', copyBoard(board), 'quick-check');
  }
  // Once the server confirms, leave the next item within reach. Keep the
  // explicit status selector's existing "follow this card" keyboard behaviour.
  async function advance(previous: string, next?: string) {
    await tick();
    const target = next && boardItem(next)?.querySelector<HTMLElement>('.finish');
    if (target) target.focus({ preventScroll: true });
    else if (boardItem(previous))
      boardItem(previous)?.querySelector<HTMLElement>('.edit-task')?.focus({ preventScroll: true });
    else boardElement?.focus({ preventScroll: true });
  }

  function acknowledge(
    task: TaskDto,
    revision: number,
    result: { nextCleanupDate?: string | null; nextOccurrenceDate?: string | null },
  ) {
    if (!mounted) return;
    const recurring = task.recurrence !== 'NONE';
    const shortDay = (iso: string) => {
      const date = new Date(iso);
      return (
        date.getUTCDate() + ' ' + date.toLocaleString('pt-PT', { month: 'short', timeZone: 'UTC' })
      );
    };
    const detail = [
      result.nextOccurrenceDate ? 'Próxima a ' + shortDay(result.nextOccurrenceDate) : '',
      result.nextCleanupDate ? 'Eliminação a partir de ' + shortDay(result.nextCleanupDate) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    toast.success('Concluída · ' + task.title, {
      id: receiptId,
      classes: { toast: 'task-outcome' },
      duration: 12000,
      description: detail || 'Tarefa concluída.',
      action: {
        label: recurring ? 'Reabrir' : 'Desfazer',
        onClick: () => {
          if (!mounted) return;
          const current = board.DONE.find((t) => t.id === task.id);
          if (
            locked ||
            dragStart ||
            switching ||
            (current && (savedVersions.get(task.id) ?? current.boardVersion) !== revision) ||
            (!current && data.filters.attention !== 'due' && data.filters.attention !== 'reminders')
          ) {
            toast.message('Verifique a tarefa antes de a reabrir.');
            return;
          }
          const finished = { ...task, status: 'DONE' as const, boardVersion: revision };
          if (recurring) {
            repeatReopen = finished;
            return;
          }
          queueMove(finished, task.status, copyBoard(board), 'quick-check');
        },
      },
    });
  }

  const hasFilters = $derived(
    Boolean(
      data.filters.attention ||
      data.filters.priority ||
      data.filters.q ||
      data.filters.showScheduled ||
      (data.filters.scope && data.filters.scope !== 'all'),
    ),
  );
  function clearFilters() {
    navigation.clear(timeline ? {} : { vista: 'quadro' });
  }

  // Mobile: which column is currently shown. The segmented control above
  // the board toggles it. Desktop renders all three columns in a grid
  // regardless of this value.
  let mobileColumn = $state<TaskStatus>('TODO');
</script>

<svelte:head>
  <title>Tarefas · {brand.name}</title>
</svelte:head>

<div class="task-page crm-composed" id="task-top" tabindex="-1">
  <TaskToolbar
    total={data.tasks.length}
    remaining={pendingCount}
    available={!data.error}
    timeline={upcoming ? upcoming.searchParams.get('vista') !== 'quadro' : timeline}
    filters={data.filters}
    {navigation}
    disabled={locked || !!dragStart}
    clear={clearFilters}
  />
  <div class="workspace" class:updating={switching} aria-busy={switching}>
    {#if switching}<span class="progress-label" role="status">A atualizar tarefas…</span>{/if}
    <div inert={switching} class="surface">
      {#if data.error && !needsVerification}
        <InlineNotice title={data.error}>
          {#snippet actions()}
            <Button variant="outline" size="sm" loading={verifying} onclick={verifyBoard}
              >Tentar novamente</Button
            >
          {/snippet}
        </InlineNotice>
      {/if}

      {#if !data.error && !data.tasks.length && !queuedMoves.length}
        <div class="empty-board" role="status">
          <ListTodo size={26} strokeWidth={1.6} aria-hidden="true" />
          {#if hasFilters}
            <h2>Sem tarefas para esta pesquisa</h2>
            <Button size="sm" variant="outline" onclick={clearFilters}
              >Limpar pesquisa e filtros</Button
            >
          {:else}
            <h2>Ainda não há tarefas</h2>
            <p>Use «Nova tarefa» para começar.</p>
          {/if}
        </div>
      {:else if !data.error || needsVerification}
        {#if !timeline}
          <div
            class="column-picker"
            role="group"
            aria-label="Estado da tarefa"
            style:--position={COLUMN_DEFS.findIndex((col) => col.status === mobileColumn)}
          >
            {#each COLUMN_DEFS as col (col.status)}
              <button
                type="button"
                class="tab-pill"
                aria-pressed={mobileColumn === col.status}
                onclick={() => (mobileColumn = col.status)}
              >
                <span>{col.label}</span>
                <span class="tab-count">{board[col.status].length}</span>
              </button>
            {/each}
          </div>
        {/if}
        <div
          bind:this={boardFeedback}
          tabindex="-1"
          class="board-feedback"
          class:sr-only={!needsVerification && !verifying}
        >
          <p class:sr-only={!boardMessage} role="status" aria-live="polite">{boardMessage}</p>
          {#if needsVerification && !verifying}<Button
              variant="outline"
              size="sm"
              disabled={queuedMoves.length > 0}
              onclick={verifyBoard}>Verificar estado guardado</Button
            >{/if}
        </div>
        {#if timeline}
          <div class="schedule">
            <aside aria-label="Ir para uma parte da agenda">
              <h2>Na agenda</h2>
              {#each groups as group (group.index)}
                <button
                  class:late={group.index === 0}
                  type="button"
                  onclick={() => jumpTo(group.index)}
                  >{group.label}<strong>{group.count}</strong></button
                >
              {/each}
              <p>
                {data.filters.scope === 'mine'
                  ? 'Só as tuas tarefas.'
                  : data.filters.scope === 'general'
                    ? 'Tarefas gerais, visíveis para toda a equipa.'
                    : 'As tuas tarefas e as gerais da equipa.'}
              </p>
            </aside>
            <div
              bind:this={boardElement}
              class="agenda"
              tabindex="-1"
              role="region"
              aria-label="Agenda de tarefas"
            >
              {#each rows as row, i (row.task.id)}
                {@const task = row.task}
                {@const standby = standbyTasks.includes(task)}
                <div
                  class="piece"
                  data-task-id={task.id}
                  animate:flip={{
                    duration: queuedMoves.some((m) => m.task.id === task.id) ? 0 : duration,
                  }}
                >
                  {#if !i || rows[i - 1]?.index !== row.index}<h2
                      tabindex="-1"
                      id={'task-group-' + row.index}
                      class:late={row.index === 0}
                    >
                      {row.label}<span
                        >{groups.find((group) => group.index === row.index)?.count}</span
                      >
                    </h2>{/if}
                  <TaskCard
                    {task}
                    {today}
                    {standby}
                    timeline
                    movementDisabled={moveBlocked}
                    pending={queuedMoves.some((move) => move.task.id === task.id)}
                    disabled={locked}
                    onoptions={(deadline) => showTools(task, standby, deadline)}
                    oncheck={() => quickCheck(task)}
                    onstatuschange={(status) =>
                      queueMove(task, status, copyBoard(board), 'status-control')}
                  />
                </div>
              {/each}
            </div>
          </div>
        {:else}
          <div
            class="task-board"
            class:is-dragging={!!dragStart}
            bind:this={boardElement}
            tabindex="-1"
            role="region"
            aria-label="Quadro de tarefas"
            onkeydowncapture={(event) => {
              if (event.key === 'Escape' && dragStart) cancelKeyboardDrag = true;
            }}
          >
            {#each COLUMN_DEFS as col (col.status)}
              <div
                class="task-lane"
                class:current={col.status === mobileColumn}
                class:drop-destination={!!dragStart && dropColumn === col.status}
                style:--lane-accent={col.color}
              >
                <header class="lane-header" class:with-note={col.status === 'DONE'}>
                  <div class="lane-title">
                    <col.icon size={17} aria-hidden="true" />
                    <h2>{col.label}</h2>
                    <span class="lane-count">{board[col.status].length}</span>
                  </div>
                  {#if col.status === 'DONE'}
                    <div class="cleanup">
                      <span>Limpeza semanal</span>
                      <InfoTip
                        label="Como funciona a limpeza semanal"
                        text="A limpeza semanal elimina as tarefas concluídas antes do último domingo. Mantém as tarefas sem data de conclusão."
                      />
                    </div>
                  {/if}
                </header>
                <div class="board-column">
                  <div
                    aria-label={col.label}
                    data-task-column={col.status}
                    use:dndzone={{
                      items: board[col.status],
                      flipDurationMs: duration,
                      dropAnimationDisabled: true,
                      morphDisabled: true,
                      dragDisabled: moveBlocked,
                      dropFromOthersDisabled: moveBlocked,
                      delayTouchStart: 180,
                      type: 'task',
                      dropTargetStyle: {},
                    }}
                    onconsider={(e: CustomEvent<DndEvent<TaskDto>>) => consider(col.status, e)}
                    onfinalize={(e: CustomEvent<DndEvent<TaskDto>>) => finalize(col.status, e)}
                    class="task-zone"
                  >
                    {#each board[col.status] as t (t.id)}
                      <div
                        animate:flip={{ duration }}
                        data-task-id={t.id}
                        aria-label={t.title}
                        class:drag-shadow={Boolean(
                          (t as TaskDto & Record<string, unknown>)[
                            SHADOW_ITEM_MARKER_PROPERTY_NAME
                          ],
                        )}
                      >
                        <TaskCard
                          task={t}
                          movementDisabled={moveBlocked || Boolean(dragStart)}
                          pending={queuedMoves.some((move) => move.task.id === t.id)}
                          disabled={locked || Boolean(dragStart)}
                          onoptions={(deadline) => showTools(t, false, deadline)}
                          oncheck={() => quickCheck(t)}
                          onstatuschange={(status) =>
                            queueMove(t, status, copyBoard(board), 'status-control')}
                        />
                      </div>
                    {/each}
                  </div>
                  {#if board[col.status].length === 0 && !(col.status === 'TODO' && standbyTasks.length > 0)}
                    <div class="empty-column" aria-hidden="true">
                      {data.error
                        ? 'Quadro indisponível'
                        : dragStart
                          ? 'Largar aqui'
                          : hasFilters
                            ? 'Sem tarefas para estes filtros'
                            : 'Sem tarefas'}
                    </div>
                  {/if}
                </div>

                {#if col.status === 'TODO' && standbyTasks.length > 0}
                  <!--
            Standby strip: scheduled recurring tasks that haven't reached
            their dueDate yet. Outside the dndzone above so they cannot be
            dragged. Cancellation stays in the options menu and requires confirmation.
          -->
                  <div class="lane-standby">
                    <div class="standby-heading">
                      <span class="h-1 w-1 rounded-full bg-[var(--color-text-faint)]"></span>
                      <span class="text-xs text-[var(--color-text-muted)]">
                        Agendadas · {standbyTasks.length}
                      </span>
                    </div>
                    {#each standbyTasks as t (t.id)}
                      <TaskCard
                        task={t}
                        standby
                        disabled={locked || Boolean(dragStart)}
                        onoptions={(deadline) => showTools(t, true, deadline)}
                      />
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      {/if}
      {#if !data.error}
        <TaskJournal activity={data.taskActivity} selected={data.activityType} />
      {/if}
    </div>
  </div>
</div>

{#if tools}
  <TaskOptions
    task={tools.task}
    standby={tools.standby}
    deadline={tools.deadline}
    appointments={!!data.taskStats?.appointments}
    onclose={finishTools}
    onsaved={scheduleUpdated}
    onremove={askDelete}
  />
{/if}
{#if repeatReopen}
  <ConfirmDialog
    open={true}
    title="Reabrir esta ocorrência?"
    message="Esta tarefa volta a «A fazer». Qualquer ocorrência seguinte que já tenha sido criada mantém-se."
    confirmLabel="Reabrir"
    cancelLabel="Voltar"
    onconfirm={() => {
      const task = repeatReopen;
      repeatReopen = undefined;
      if (task) queueMove(task, 'TODO', copyBoard(board), 'quick-check');
    }}
    oncancel={() => (repeatReopen = undefined)}
  />
{/if}

<ConfirmDialog
  open={removalTarget !== null}
  title={removalTarget?.standby ? 'Cancelar próxima ocorrência?' : 'Eliminar tarefa?'}
  message={removalTarget
    ? removalError ||
      (removalTarget.standby
        ? `A tarefa «${removalTarget.task.title}» agendada para ${formatDate(removalTarget.task.dueDate)} será eliminada e a recorrência termina aqui.`
        : `A tarefa «${removalTarget.task.title}» será eliminada em definitivo.`)
    : ''}
  confirmLabel={removalTarget?.standby ? 'Cancelar ocorrência' : 'Eliminar tarefa'}
  cancelLabel="Voltar"
  tone="danger"
  busy={removing}
  onconfirm={confirmRemoval}
  oncancel={() => (removalTarget = null)}
/>

<style>
  :global([data-sonner-toast][data-styled='true'].task-outcome) {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'title title' 'detail undo';
    align-items: center;
    gap: 3px 10px !important;
    padding: 10px 12px 10px 16px !important;
    border-radius: 21px !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-icon]) {
    display: none !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-content]) {
    display: contents !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-title]) {
    grid-area: title;
    display: block;
    margin-right: 31px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 24px;
    color: var(--color-text);
    font-size: clamp(13px, 3.8vw, 14px);
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-description]) {
    grid-area: detail;
    line-height: 1.35;
    margin-top: 0 !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-close-button]) {
    width: 44px !important;
    height: 44px !important;
    right: 0 !important;
    left: auto !important;
    top: -2px !important;
    transform: none !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-button]) {
    grid-area: undo;
    min-height: 44px;
    min-width: 78px;
    border-radius: 26px;
    font: 680 13px/1.26 var(--font-sans);
    background: var(--color-text);
    color: var(--color-bg-1);
    cursor: pointer;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-button]:focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  :global([data-sonner-toast][data-styled='true'].task-outcome [data-button][data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  .task-page {
    container: tasks/inline-size;
    scroll-margin-top: 96px;
    max-width: 1550px;
    margin: 0 auto 34px;
    font: 540 14px/1.45 var(--font-sans);
    letter-spacing: 0;
    color: var(--color-text);
  }
  .task-page:focus,
  .agenda:focus {
    outline: none;
  }
  .schedule {
    display: grid;
    grid-template-columns: 100%;
    margin-top: 5px;
  }
  .schedule aside {
    display: none;
  }
  .agenda {
    container: agenda/inline-size;
    min-width: 0;
  }
  .piece,
  .task-lane {
    container: taskspace/inline-size;
  }
  .agenda h2 {
    scroll-margin-block: 96px;
    display: flex;
    align-items: center;
    gap: 8px;
    font: 730 21px/1.26 var(--font-display);
    letter-spacing: -0.02em;
    margin: 0;
    padding: 19px 0 4px;
  }
  .agenda .piece:first-child h2 {
    padding-top: 7px;
  }
  .agenda h2:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .agenda h2 span {
    font: 630 16px/1.32 var(--font-numeric);
    color: var(--color-text-muted);
  }
  .agenda h2.late,
  .agenda h2.late span {
    color: var(--color-danger);
  }
  .agenda [data-task-id] {
    scroll-margin-block: 98px 118px;
  }
  .workspace {
    position: relative;
  }
  .progress-label {
    position: sticky;
    z-index: 4;
    display: block;
    top: 91px;
    height: 0;
    text-align: center;
    font-weight: 650;
    padding-top: 16px;
    margin-bottom: -16px;
  }
  .updating .surface {
    opacity: 0.15;
    filter: blur(2px);
    pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .surface {
      transition:
        opacity 0.15s,
        filter 0.15s;
    }
    .updating .surface {
      transition-duration: 0.08s;
    }
  }
  @container tasks (width >= 1024px) {
    .schedule {
      grid-template-columns: minmax(0, 1fr) clamp(220px, 19cqi, 292px);
      gap: clamp(24px, 4cqi, 64px);
      margin-top: 19px;
      align-items: start;
    }
    .schedule aside {
      display: grid;
      grid-column: 2;
      grid-row: 1;
      align-self: start;
      position: sticky;
      top: 100px;
      margin-top: 8px;
      gap: 4px;
      padding: 20px;
      border-radius: 26px;
      background: var(--color-bg-1);
    }
    .schedule aside h2 {
      font: 720 19px/1.3 var(--font-display);
      padding: 0 10px 8px;
      letter-spacing: -0.02em;
    }
    .schedule aside p {
      line-height: 1.55;
      border-top: 1px solid var(--color-border);
      padding: 12px 10px 0;
      margin-top: 6px;
      color: var(--color-text-muted);
      font-size: 13px;
    }
    .schedule aside button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 44px;
      text-align: left;
      padding: 6px 10px;
      border-radius: 13px;
      cursor: pointer;
      font: 630 14px/1.28 var(--font-sans);
    }
    .schedule aside button strong {
      font: 630 18px/1.3 var(--font-numeric);
      font-variant-numeric: tabular-nums;
    }
    .schedule aside button.late {
      color: var(--color-danger);
    }
    .schedule aside button:focus-visible {
      outline: 2px solid var(--brand-focus);
      outline-offset: 2px;
    }
    .schedule aside button:hover {
      background: var(--color-interaction-hover);
    }
    .schedule aside button:global([data-crm-press]) {
      color: var(--action-ink);
      background: var(--action-pressed);
    }
    .agenda h2 {
      font-size: 24px;
      padding-top: 26px;
    }
  }
  .board-feedback,
  .lane-header,
  .lane-title,
  .cleanup,
  .standby-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .board-feedback {
    gap: 8px 16px;
    flex-wrap: wrap;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .board-feedback:not(.sr-only) {
    padding-block: 8px;
  }
  .board-feedback p {
    margin: 0;
  }
  .empty-board {
    display: grid;
    justify-items: center;
    gap: 10px;
    margin-top: 12px;
    text-align: center;
    padding: 44px 12px;
    color: var(--color-text-muted);
    border-top: 1px solid var(--color-border);
  }
  .empty-board h2 {
    font: 680 21px/1.2 var(--font-display);
    color: var(--color-text);
  }
  .task-board {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(14px, 1.65cqi, 26px);
  }
  .task-lane {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .lane-header {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 2px 6px;
    min-height: 56px;
  }
  @media (min-width: 768px) {
    .task-board {
      margin-top: 8px;
    }
    .lane-header {
      margin-bottom: 13px;
      border-bottom: 1px solid var(--color-border);
      position: relative;
    }
    .lane-header::after {
      content: '';
      position: absolute;
      left: 0;
      bottom: -1px;
      width: 28px;
      height: 2px;
      background: var(--lane-accent);
    }
  }
  .lane-title :global(svg) {
    color: var(--lane-accent);
  }
  .lane-title h2 {
    font: 690 20px/1.25 var(--font-display);
    letter-spacing: -0.01em;
  }
  .lane-count,
  .cleanup,
  .standby-heading {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .lane-count {
    font-weight: 575;
    font-size: 14px;
    min-width: 2ch;
    font-variant-numeric: tabular-nums;
  }
  .cleanup {
    gap: 2px;
  }
  @media (pointer: coarse) {
    .cleanup :global(button) {
      width: 44px;
      height: 44px;
      margin: -5px 0;
    }
  }
  .board-column {
    position: relative;
    display: flex;
    flex: 1;
    border-radius: var(--radius-card);
  }
  .lane-standby {
    display: grid;
    gap: 10px;
    padding-block: 12px 0;
    margin-top: 14px;
    border-top: 1px solid var(--color-border);
  }
  .task-zone {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 12px;
    min-height: 155px;
  }
  .task-zone > div {
    border-radius: var(--radius-card);
    scroll-margin-block: 110px;
  }
  :global(#dnd-action-dragged-el .task-card) {
    border-color: var(--color-border-strong);
    transition: none;
  }
  :global(#dnd-action-dragged-el:has(> .task-card)) {
    outline: none;
  }
  .task-zone > div:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 3px;
  }
  .empty-column {
    position: absolute;
    inset: 0 0 auto;
    min-height: 165px;
    display: grid;
    place-items: center;
    padding: 14px;
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--color-bg-1) 60%, transparent);
    color: var(--color-text-muted);
    text-align: center;
    pointer-events: none;
  }
  .drop-destination .lane-title h2 {
    color: var(--lane-accent);
  }
  .drop-destination .board-column {
    background: color-mix(in srgb, var(--lane-accent) 4%, transparent);
  }
  .drag-shadow {
    outline: 1px dashed color-mix(in srgb, var(--lane-accent) 58%, var(--color-border));
    outline-offset: -1px;
    background: color-mix(in srgb, var(--lane-accent) 7%, transparent);
  }
  .drag-shadow :global(.task-card) {
    opacity: 0.2;
  }
  .column-picker {
    display: none;
  }
  @container tasks (width < 948px) {
    .cleanup > span {
      display: none;
    }
  }
  @media (min-width: 768px) {
    @container tasks (width < 875px) {
      /* Keep all drag destinations on a tablet and scroll only the lanes. */
      .task-board {
        grid-template-columns: repeat(3, max(277px, 37cqi));
        overflow-x: auto;
        padding: 6px;
        margin: -6px;
        scroll-padding-inline: 6px;
        scrollbar-width: thin;
        overscroll-behavior-inline: contain;
      }
    }
  }
  .cleanup :global(button) {
    margin-right: 0;
  }
  .board-column:has(.task-zone:empty):has(+ .lane-standby) {
    flex: none;
  }
  .board-column:has(+ .lane-standby) .task-zone:empty {
    min-height: 0;
  }
  @media (max-width: 767px) {
    .column-picker {
      display: grid;
      position: relative;
      isolation: isolate;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      background: var(--color-bg-1);
      border-radius: var(--radius-card);
      padding: 3px;
      margin: 2px 0 12px;
    }
    .column-picker::before {
      content: '';
      position: absolute;
      inset: 3px auto 3px 3px;
      width: calc((100% - 6px) / 3);
      z-index: -1;
      background: var(--color-bg-3);
      border-radius: var(--radius-btn);
      box-shadow: inset 0 0 0 1px var(--color-border-strong);
      transform: translateX(calc(var(--position) * 100%));
      pointer-events: none;
    }
    .tab-pill {
      display: flex;
      gap: 6px;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      font: 550 13px/1.25 var(--font-sans);
      background: transparent;
      color: var(--color-text-muted);
      border: 0;
      box-shadow: none;
      padding: 4px;
    }
    .tab-pill[aria-pressed='true'] {
      color: var(--color-text);
    }
    .tab-count {
      font-size: 12px;
      color: var(--color-text-muted);
      font-variant-numeric: tabular-nums;
    }
    .task-board {
      display: block;
    }
    .task-lane:not(.current),
    .lane-header:not(.with-note),
    .lane-title {
      display: none;
    }
    .lane-header {
      justify-content: end;
      min-height: 34px;
      margin: -5px 0 5px;
    }
    .lane-header .cleanup > span {
      display: inline;
    }
  }
  @media (max-width: 375px) {
    .tab-pill {
      flex-direction: column;
      gap: 2px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .lane-title h2,
    .board-column,
    .tab-pill {
      transition:
        background-color 145ms,
        color 145ms;
    }
    .column-picker::before {
      transition: transform 205ms cubic-bezier(0.2, 0.7, 0.24, 1);
    }
  }
  @media (max-width: 767px) {
    .column-picker {
      margin: 5px 0 12px;
      border-radius: 22px;
    }
    .column-picker::before {
      border-radius: 20px;
      box-shadow: none;
      background: var(--color-bg-3);
    }
    .tab-pill {
      cursor: pointer;
      font-weight: 660;
      border-radius: 20px;
    }
    .tab-pill:focus-visible {
      outline: 2px solid var(--brand-focus);
      outline-offset: 1px;
    }
    .tab-pill:global([data-crm-press]) {
      background: var(--brand-faint);
    }
  }
</style>
