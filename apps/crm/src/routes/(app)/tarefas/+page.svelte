<script lang="ts">
  import TaskChoiceFilters from '$lib/components/task/TaskChoiceFilters.svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { tick, untrack } from 'svelte';
  import { CalendarClock, CircleCheck, Clock3, ListTodo, Plus, Search, X } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { page } from '$app/stores';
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
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import PageDate from '$lib/components/brand/PageDate.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import RecentActivityFeed from '$lib/components/dashboard/RecentActivityFeed.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import TaskCard from '$lib/components/task/TaskCard.svelte';
  import { taskSavedToast } from '$lib/components/task/taskSavedToast';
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
  import type { Priority, TaskMove, TaskStatus } from '@anm/types';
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

  type MoveSource = SOURCES | 'status-control';

  let { data }: Props = $props();
  const navigation = filterNavigation(() => $page.url);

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
    return new Date(t.dueDate) > new Date();
  }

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
  let boardMessage = $state('');
  let boardElement: HTMLDivElement | undefined;
  let cancelKeyboardDrag = false;
  const duration = $derived($reducedMotion ? 0 : 160);
  const moveBlocked = $derived(removing || needsVerification);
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
    ((select?.getClientRects().length ? select : item) ?? boardElement)?.focus({
      preventScroll: true,
    });
  }

  async function refreshBoard() {
    await invalidateAll();
    if (data.error) throw new Error(data.error);
    syncBoard(data.tasks);
  }

  async function verifyBoard() {
    try {
      await refreshBoard();
      needsVerification = false;
      boardMessage = 'Quadro atualizado com os dados guardados.';
    } catch {
      boardMessage =
        'Estado por confirmar. Verifique a ligação e atualize o quadro antes de voltar a mover tarefas.';
    }
  }

  function queueMove(
    task: TaskDto,
    status: TaskStatus,
    previous: TaskBoard,
    source: MoveSource,
  ) {
    if (moveBlocked || moveFailure) return;
    boardMessage = '';
    board = moveTask(board, task, status);
    if (source === 'status-control') mobileColumn = status;
    queuedMoves = [
      ...queuedMoves,
      { task, payload: taskMovePayload(task, status, board), previous, source },
    ];
    moveRevision++;
    if (source !== SOURCES.POINTER) void restoreFocus(task.id, source === 'status-control');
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
    if (failed.source === 'status-control') mobileColumn = failed.task.status;
    queuedMoves = [];
    boardMessage = rejected
      ? multiple
        ? 'Os movimentos por guardar foram revertidos.'
        : 'A alteração foi recusada. A tarefa voltou à posição anterior.'
      : 'A resposta não chegou. A verificar o estado guardado…';
    if (rejected) toast.error(boardMessage);
    if (verify) await verifyBoard();
    if (failed.source !== SOURCES.POINTER)
      void restoreFocus(failed.task.id, failed.source === 'status-control');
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
          boardVersion?: number;
        };
        savedVersions.set(task.id, result.boardVersion ?? version + 1);
        if (payload.status === 'DONE' && task.status !== 'DONE') {
          taskSavedToast('Tarefa concluída', { cleanupDate: result.nextCleanupDate, emphasized: true });
        }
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
    const settlingStyle = { borderColor: 'var(--color-border-strong)', pointerEvents: 'none', zIndex: 1 };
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
      ? document.getElementById(DRAGGED_ELEMENT_ID)?.querySelector('.task-card')?.getBoundingClientRect()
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
      removalError = `Não foi possível confirmar a eliminação de «${task.title}». Podes tentar novamente.`;
    } finally {
      removing = false;
    }
  }

  type Scope = 'all' | 'mine' | 'general';

  function setPriority(value: Priority | undefined) {
    navigation.set('priority', value);
  }

  function setScope(value: Scope) {
    navigation.set('scope', value === 'all' ? undefined : value);
  }

  function setSearch(value: string) {
    navigation.set('q', value, true);
  }

  function toggleShowScheduled() {
    navigation.set('showScheduled', showScheduledActive ? undefined : 'true');
  }

  const currentScope = $derived<Scope>(data.filters.scope ?? 'all');
  const showScheduledActive = $derived(Boolean(data.filters.showScheduled));
  const hasFilters = $derived(
    Boolean(
      data.filters.attention ||
      data.filters.priority ||
      currentScope !== 'all' ||
      data.filters.q ||
      showScheduledActive,
    ),
  );

  function clearFilters() {
    navigation.clear();
  }

  // Mobile: which column is currently shown. The segmented control above
  // the board toggles it. Desktop renders all three columns in a grid
  // regardless of this value.
  let mobileColumn = $state<TaskStatus>('TODO');
</script>

<svelte:head>
  <title>Tarefas · Auto Nunes Martins</title>
</svelte:head>

<section class="pt-8 pb-12 space-y-6">
  <!-- Page header -->
  <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-4 md:gap-6">
    <div class="min-w-0">
      <PageTitle text="Tarefas" size="lg" />
      <div
        class="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[var(--color-text-muted)]"
      >
        <PageDate />
        <span class="text-[var(--color-text-faint)]">·</span>
        <span class="tabular-nums">{data.tasks.length} no quadro</span>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <!-- Export menu with explicit CSV or PDF selection and no default. -->
      <div class="hidden md:inline-flex">
        <ExportMenu baseHref={crmPath('/tarefas/export')} extraQuery={$page.url.search} />
      </div>
      <a
        href={crmPath('/tarefas/nova')}
        class="inline-flex md:hidden items-center justify-center h-11 w-11 text-white bg-[var(--color-red)] hover:bg-[var(--color-red-soft)] transition-colors"
        style="border-radius: var(--radius-btn);"
        aria-label="Nova tarefa"
      >
        <Plus class="h-4 w-4" />
      </a>
      <div class="hidden md:inline-flex">
        <Button variant="primary" size="md" href={crmPath('/tarefas/nova')}>
          <Plus class="h-4 w-4" />
          Nova Tarefa
        </Button>
      </div>
    </div>
  </div>

  <!-- Filters -->
  <Panel>
    <fieldset class="min-w-0 p-4 space-y-3" disabled={locked || Boolean(dragStart)}>
      <legend class="sr-only">Filtrar tarefas</legend>
      <div class="flex flex-wrap items-center gap-3">
        <div
          class="min-w-[180px] flex-1 relative flex items-center h-11 px-3 border border-[var(--color-border)] bg-[var(--color-bg-1)] focus-within:border-[var(--color-red)] transition-colors"
          style="border-radius: var(--radius-btn);"
        >
          <Search class="h-4 w-4 text-[var(--color-text-faint)]" />
          <input
            type="search"
            aria-label="Pesquisar tarefas"
            placeholder="Pesquisar tarefas…"
            value={data.filters.q ?? ''}
            oninput={(e) => setSearch(e.currentTarget.value)}
            onkeydown={(e) => {
              if (e.key === 'Enter') navigation.flush();
            }}
            class="min-w-0 flex-1 bg-transparent px-3 text-[13px] outline-none placeholder:text-[var(--color-text-faint)]"
          />
        </div>
        {#if hasFilters}
          <button
            type="button"
            onclick={clearFilters}
            class="task-clear shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 h-11 crm-field-caption hover:text-[var(--color-red)] transition-colors"
          >
            <X class="h-3 w-3" /> Limpar
          </button>
        {/if}
      </div>

      <label class="grid w-fit max-w-full gap-1.5 text-[12px] text-[var(--color-text-muted)]">
        <span>Mostrar</span>
        <select
          class="crm-filter-select h-9 min-w-0 px-3 rounded-[var(--radius-btn)] border border-[var(--color-border)] bg-[var(--color-bg-1)] text-[var(--color-text)]"
          value={data.filters.attention ?? ''}
          onchange={(event) => {
            navigation.set('attention', event.currentTarget.value);
          }}
        >
          <option value="">Todas as tarefas</option>
          <option value="due">Prazo de hoje ou em atraso</option>
          <option value="reminders">Lembretes de hoje</option>
        </select>
      </label>
      <TaskChoiceFilters
        priority={data.filters.priority}
        scope={currentScope}
        showScheduled={showScheduledActive}
        onpriority={setPriority}
        onscope={setScope}
        onscheduled={toggleShowScheduled}
      />
    </fieldset>
  </Panel>

  {#if data.error}
    <InlineNotice title={data.error}>
      {#snippet actions()}
        <Button variant="outline" size="sm" onclick={verifyBoard}>Tentar novamente</Button>
      {/snippet}
    </InlineNotice>
  {/if}

  <!--
    Mobile segmented control. Below md the board shows one column at a time;
    this strip picks which one. Active state uses the column's own color for
    the dot + a brand-red top rail so it reads as part of the same DNA as
    the sidebar's left-rail active state.
  -->
  <div class="md:hidden">
    <div
      class="grid grid-cols-3 border border-[var(--color-border)] overflow-hidden"
      style="border-radius: var(--radius-card); background: var(--color-bg-1);"
      role="group"
      aria-label="Estado da tarefa"
    >
      {#each COLUMN_DEFS as col (col.status)}
        {@const active = mobileColumn === col.status}
        <button
          type="button"
          aria-pressed={active}
          onclick={() => (mobileColumn = col.status)}
          class="tab-pill {active ? 'is-active' : ''}"
          class:crm-secondary={!active}
        >
          <span class="flex items-center justify-center gap-1.5">
            <span class="h-2 w-2 rounded-full flex-shrink-0" style="background: {col.color};"
            ></span>
            <span class="text-xs font-semibold">{col.label}</span>
          </span>
          <span class="text-[11px] tabular-nums opacity-80 mt-0.5">
            {board[col.status].length}
          </span>
        </button>
      {/each}
    </div>
  </div>

  <!-- Kanban -->
  <div class="board-feedback" class:sr-only={!boardMessage && !needsVerification}>
    <p class:sr-only={!boardMessage} role="status" aria-live="polite">{boardMessage}</p>
    {#if needsVerification}<Button
        variant="outline"
        size="sm"
        disabled={queuedMoves.length > 0}
        onclick={verifyBoard}>Verificar estado guardado</Button
      >{/if}
  </div>
  <div
    class="task-board grid grid-cols-1 md:grid-cols-3 gap-4"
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
        class={col.status === mobileColumn ? 'block' : 'hidden md:block'}
        class:drop-destination={!!dragStart && dropColumn === col.status}
        style:--lane-accent={col.color}
      >
        <Panel class="task-lane">
          <header class="lane-header">
            <span class="lane-icon"><col.icon size={18} aria-hidden="true" /></span>
            <div class="lane-title">
              <h2>{col.label}</h2>
              {#if col.status === 'DONE'}
                <span
                  class="lane-note"
                  title="A limpeza semanal elimina tarefas concluídas antes do último Domingo. Tarefas sem data de conclusão são preservadas."
                >
                  Limpeza semanal
                </span>
              {/if}
            </div>
            <span class="lane-count tabular-nums">{board[col.status].length}</span>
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
              class="task-zone p-3 min-h-[200px]"
            >
              {#each board[col.status] as t (t.id)}
                <div
                  animate:flip={{ duration }}
                  data-task-id={t.id}
                  aria-label={t.title}
                  class:drag-shadow={Boolean(
                    (t as TaskDto & Record<string, unknown>)[SHADOW_ITEM_MARKER_PROPERTY_NAME],
                  )}
                >
                  <TaskCard
                    task={t}
                    pending={queuedMoves.some((move) => move.task.id === t.id)}
                    disabled={locked || Boolean(dragStart)}
                    ondelete={() => requestRemoval(t)}
                    onstatuschange={(status) => queueMove(t, status, copyBoard(board), 'status-control')}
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
            dragged. The X on each card cancels the upcoming occurrence.
          -->
            <div
              class="lane-standby"
            >
              <div class="flex items-center gap-1.5 pt-1 pb-0.5">
                <span class="h-1 w-1 rounded-full bg-[var(--color-text-faint)]"></span>
                <span
                  class="text-xs text-[var(--color-text-muted)]"
                >
                  Agendadas · {standbyTasks.length}
                </span>
              </div>
              {#each standbyTasks as t (t.id)}
                <TaskCard
                  task={t}
                  standby
                  disabled={locked || Boolean(dragStart)}
                  ondelete={() => requestRemoval(t, true)}
                />
              {/each}
            </div>
          {/if}
        </Panel>
      </div>
    {/each}
  </div>

  <!--
    Task activity feed — created / status-changed / completed. Lives at the
    end of the page so the kanban stays the visual primary while still giving
    users a quick log of the latest moves. Extra top spacing puts visible
    breathing room between the board and the log.
  -->
  <div id="task-activity" class="mt-8 scroll-mt-20">
    <RecentActivityFeed items={data.taskActivity?.items ?? []} title="Atividade das tarefas" taskBoard>
      {#snippet footer()}
        {#if data.taskActivity && data.taskActivity.pageCount > 1}
          <Pagination
            currentPage={data.taskActivity.page}
            totalPages={data.taskActivity.pageCount}
            pageSize={data.taskActivity.pageSize}
            total={data.taskActivity.total}
            pageParam="activityPage"
            anchor="task-activity"
            label="Paginação da atividade das tarefas"
          />
        {/if}
      {/snippet}
    </RecentActivityFeed>
  </div>
</section>

<ConfirmDialog
  open={removalTarget !== null}
  title={removalTarget?.standby ? 'Cancelar próxima ocorrência?' : 'Eliminar tarefa?'}
  message={removalTarget
    ? removalError || (removalTarget.standby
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
  .board-feedback {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 8px 16px;
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .board-feedback p {
    margin: 0;
  }
  .task-board :global(.task-lane) {
    --lane-bed: var(--color-control, var(--color-bg-0));
    --lane-contact: rgb(0 0 0 / 28%);
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  :global([data-theme='light']) .task-board :global(.task-lane) {
    --lane-bed: color-mix(in srgb, var(--color-control) 74%, var(--color-border));
    --lane-contact: rgb(35 52 42 / 19%);
    box-shadow: var(--shadow-panel), 0 7px 14px -11px var(--lane-contact);
  }
  .lane-header {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    min-height: 65px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--color-border);
    background: color-mix(in srgb, var(--lane-accent) 5%, var(--color-bg-1));
  }
  .lane-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    color: var(--lane-accent);
  }
  .lane-title h2 {
    font: 650 15px/1.3 var(--font-sans);
  }
  .lane-note {
    display: block;
    margin-top: 2px;
    color: var(--color-text-muted);
    font-size: 11px;
  }
  .lane-count {
    min-width: 29px;
    padding: 3px 7px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-control, var(--color-bg-0));
    color: var(--color-text-muted);
    font-weight: 600;
    text-align: center;
  }
  .board-column {
    position: relative;
    display: flex;
    flex: 1;
  }
  .board-column,
  .lane-standby {
    background: var(--lane-bed);
    box-shadow: inset 0 3px 7px -5px var(--lane-contact);
  }
  .lane-standby {
    display: grid;
    gap: 10px;
    padding: 10px 12px 12px;
    border-top: 1px dashed var(--color-border);
  }
  .task-zone {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 10px;
  }
  .task-zone > div {
    border-radius: var(--radius-card);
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
    inset: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-card);
    color: var(--color-text-muted);
    font-size: 12px;
    text-align: center;
    pointer-events: none;
  }
  .is-dragging .empty-column {
    border-color: transparent;
  }
  .drop-destination .lane-header {
    background: color-mix(in srgb, var(--lane-accent) 13%, var(--color-bg-1));
    border-bottom-color: color-mix(in srgb, var(--lane-accent) 40%, var(--color-border));
  }
  .drop-destination .lane-icon {
    border-color: color-mix(in srgb, var(--lane-accent) 36%, var(--color-border));
  }
  .drop-destination .board-column {
    background: color-mix(in srgb, var(--lane-accent) 4%, var(--lane-bed));
  }
  .drag-shadow {
    outline: 1px dashed color-mix(in srgb, var(--lane-accent) 58%, var(--color-border));
    outline-offset: -1px;
    background: color-mix(in srgb, var(--lane-accent) 7%, transparent);
  }
  .drag-shadow :global(.task-card) {
    opacity: 0.2;
  }
  @media (prefers-reduced-motion: no-preference) {
    .lane-header,
    .lane-icon,
    .board-column {
      transition:
        background-color 140ms ease,
        border-color 140ms ease;
    }
  }
  /*
    The active mobile tab uses the same top rail as the bottom navigation.
  */
  .tab-pill {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 10px 6px;
    color: var(--color-text-muted);
    background: transparent;
    box-shadow: none;
    border: 0;
    border-right: 1px solid var(--color-border);
    cursor: pointer;
    transition:
      color 0.12s,
      background-color 0.12s;
  }
  @media (max-width: 767px) {
    .task-clear { min-height: 44px; }
  }
  .tab-pill:last-child {
    border-right: 0;
  }
  .tab-pill.is-active {
    color: var(--color-text);
    background: color-mix(in oklab, var(--color-red) 6%, transparent);
  }
  .tab-pill.is-active::before {
    content: '';
    position: absolute;
    top: 0;
    left: 14px;
    right: 14px;
    height: 2px;
    background: var(--color-red);
  }
</style>
