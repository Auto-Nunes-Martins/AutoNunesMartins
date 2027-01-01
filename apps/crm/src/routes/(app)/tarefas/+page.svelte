<script lang="ts">
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import { taskPriority } from '$lib/components/task/presentation';
  import TaskChoiceFilters from '$lib/components/task/TaskChoiceFilters.svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { tick, untrack } from 'svelte';
  import { History, CircleCheck, Clock3, ListTodo, Plus } from 'lucide-svelte';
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
  import RecordList from '$lib/components/common/RecordList.svelte';
  import InfoTip from '$lib/components/common/InfoTip.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import TaskJournal from './TaskJournal.svelte';
  import { agendaRows, agendaToday } from '$lib/components/task/agenda';
  import { onMount } from 'svelte';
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

  const timeline = $derived($page.url.searchParams.get('vista') !== 'quadro');
  let today = $state(agendaToday());
  onMount(() => {
    const timer = setInterval(() => (today = agendaToday()), 30000);
    return () => clearInterval(timer);
  });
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
    if (failed.source === 'status-control') {
      mobileColumn = failed.task.status;
      if (verify) statusToRecover = failed.task.id;
    }
    queuedMoves = [];
    boardMessage = rejected
      ? multiple
        ? 'Os movimentos por guardar foram revertidos.'
        : 'A alteração foi recusada. A tarefa voltou à posição anterior.'
      : 'A resposta não chegou. A verificar o estado guardado…';
    if (rejected) toast.error(boardMessage);
    if (verify) await verifyBoard();
    if (failed.source === SOURCES.KEYBOARD) void restoreFocus(failed.task.id);
    if (!verify && failed.source === 'status-control') void restoreFocus(failed.task.id, true);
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
          taskSavedToast('Tarefa concluída', {
            cleanupDate: result.nextCleanupDate,
            emphasized: true,
          });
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
    navigation.clear(timeline ? {} : { vista: 'quadro' });
  }

  // Mobile: which column is currently shown. The segmented control above
  // the board toggles it. Desktop renders all three columns in a grid
  // regardless of this value.
  let mobileColumn = $state<TaskStatus>('TODO');
</script>

<svelte:head>
  <title>Tarefas · Auto Nunes Martins</title>
</svelte:head>

<div class="task-page" id="task-top" tabindex="-1">
  <RecordList
    title="Tarefas"
    count={data.error ? '' : data.tasks.length + (data.tasks.length === 1 ? ' tarefa' : ' tarefas')}
    results={{ total: data.tasks.length, page: 1, pageSize: data.tasks.length }}
    filtered={hasFilters}
    exportUrl={crmPath('/tarefas/export')}
  >
    {#snippet actions()}
      {#if !data.error}
        <a
          class="activity-shortcut"
          href="#task-activity"
          aria-label="Atividade das tarefas"
          title="Atividade das tarefas"
          ><History size={17} aria-hidden="true" /><span>Atividade</span></a
        >
      {/if}
      <Button href={crmPath('/tarefas/nova')}>
        <Plus size={17} aria-hidden="true" />Nova tarefa
      </Button>
    {/snippet}
    {#snippet toolbar()}
      <ListFilterBar
        compact
        inlineSummary
        focusSearchOnClear={false}
        label="Pesquisar tarefas"
        placeholder="Procurar"
        value={data.filters.q ?? ''}
        onSearch={setSearch}
        onCommit={navigation.flush}
        onClear={hasFilters ? clearFilters : undefined}
        disabled={locked || Boolean(dragStart)}
        active={[
          [
            data.filters.attention === 'due' && 'Hoje ou em atraso',
            () => navigation.set('attention', undefined),
          ],
          [
            data.filters.attention === 'reminders' && 'Lembretes de hoje',
            () => navigation.set('attention', undefined),
          ],
          [
            data.filters.priority &&
              'Prioridade ' + taskPriority(data.filters.priority).label.toLowerCase(),
            () => setPriority(undefined),
          ],
          [
            currentScope !== 'all' && (currentScope === 'mine' ? 'Minhas' : 'Gerais'),
            () => setScope('all'),
          ],
          [showScheduledActive && 'Agendadas', () => toggleShowScheduled()],
        ]}
      >
        <div class="task-filters">
          <label class="attention-choice">
            <span>Mostrar</span>
            <select
              class="crm-filter-select"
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
        </div>
      </ListFilterBar>
      <div class="agenda-view" role="group" aria-label="Organização das tarefas">
        <button
          type="button"
          disabled={locked || !!dragStart}
          aria-pressed={timeline}
          onclick={() => navigation.set('vista', undefined)}>Prazos</button
        >
        <button
          type="button"
          disabled={locked || !!dragStart}
          aria-pressed={!timeline}
          onclick={() => navigation.set('vista', 'quadro')}>Quadro</button
        >
        <button
          type="button"
          class="mine"
          disabled={locked || !!dragStart}
          aria-pressed={currentScope === 'mine'}
          onclick={() => setScope(currentScope === 'mine' ? 'all' : 'mine')}>Só as minhas</button
        >
      </div>
    {/snippet}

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
          <h2>O quadro está vazio</h2>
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
        class:sr-only={!boardMessage && !needsVerification}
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
            <div data-task-id={task.id} animate:flip={{ duration }}>
              {#if !i || rows[i - 1]?.index !== row.index}<h2 class:late={row.index === 0}>
                  {row.label}
                </h2>{/if}
              <TaskCard
                {task}
                {today}
                {standby}
                timeline
                movementDisabled={moveBlocked}
                pending={queuedMoves.some((move) => move.task.id === task.id)}
                disabled={locked}
                ondelete={() => requestRemoval(task, standby)}
                onstatuschange={(status) =>
                  queueMove(task, status, copyBoard(board), 'status-control')}
              />
            </div>
          {/each}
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
                        (t as TaskDto & Record<string, unknown>)[SHADOW_ITEM_MARKER_PROPERTY_NAME],
                      )}
                    >
                      <TaskCard
                        task={t}
                        movementDisabled={moveBlocked || Boolean(dragStart)}
                        pending={queuedMoves.some((move) => move.task.id === t.id)}
                        disabled={locked || Boolean(dragStart)}
                        ondelete={() => requestRemoval(t)}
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
            dragged. The X on each card cancels the upcoming occurrence.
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
                      ondelete={() => requestRemoval(t, true)}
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
  </RecordList>
</div>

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
  .task-page {
    scroll-margin-top: 96px;
    container: tasks / inline-size;
    color: var(--color-text);
    margin-inline: auto;
    max-width: 1640px;
  }
  @media (min-width: 768px) {
    .task-page {
      width: min(1640px, 100% - 60px);
      margin-left: max(0px, min(100% - 1700px, (100% - 1640px)/2));
    }
  }
  .task-page:focus {
    outline: none;
  }
  .activity-shortcut,
  .board-feedback,
  .lane-header,
  .lane-title,
  .cleanup,
  .standby-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .activity-shortcut {
    justify-content: center;
    padding-inline: 10px;
    min-height: 44px;
    min-width: 44px;
    color: var(--color-text-muted);
    font: 550 13px/1.3 var(--font-sans);
    border-radius: var(--radius-btn);
  }
  @media (hover: hover) {
    .activity-shortcut:hover {
      color: var(--color-text);
    }
    .activity-shortcut:hover span {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  .task-filters {
    display: grid;
    grid-template-columns: minmax(205px, 0.9fr) 1.65fr 1.3fr minmax(185px, 0.8fr);
    gap: 14px;
    align-items: end;
  }
  .task-filters :global(.task-choice-filters) {
    display: contents;
  }
  .task-filters :global(.filter-choice-group),
  .attention-choice {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    min-width: 0;
    color: var(--color-text-muted);
    font: 550 13px/1.45 var(--font-sans);
  }
  .task-filters :global(.choices) {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    width: 100%;
  }
  .task-filters :global(.choices button.filter-choice) {
    min-width: 0;
    padding-inline: 5px;
  }
  .attention-choice select {
    min-width: 0;
    width: 100%;
    height: 42px;
    padding-inline: 12px 30px;
    background-color: var(--color-control);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    color: var(--color-text);
    font-weight: 500;
  }
  @container list-controls (width < 1050px) {
    .task-filters {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    }
  }
  @container list-controls (width < 625px) {
    .task-filters {
      grid-template-columns: minmax(0, 1fr);
    }
    .task-filters :global(.choices button.filter-choice) {
      min-height: 42px;
    }
    .attention-choice select {
      font-size: 16px;
      height: 44px;
    }
  }
  @container list-controls (width < 370px) {
    .task-filters :global(.filter-choice-group:first-child .choices) {
      grid-auto-flow: row;
      grid-template-columns: 1fr 1fr;
    }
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
  @container records (width < 948px) {
    .cleanup > span {
      display: none;
    }
  }
  @media (min-width: 768px) {
    @container tasks (width < 585px) {
      .activity-shortcut span,
      .task-page :global(.list-heading .export button svg:last-child) {
        display: none;
      }
      .task-page :global(.list-heading .export button) {
        font-size: 0;
        width: 44px;
        padding: 0;
        gap: 0;
      }
      .task-page :global(.list-heading .export [role='menu']) {
        right: -96px;
      }
      .task-page :global(.list-heading .actions) {
        gap: 4px;
      }
      .task-page :global(.list-heading) {
        flex-wrap: wrap;
      }
    }
    @container records (width < 635px) {
      /* Retain all three drop zones when the expanded sidebar limits space. */
      .task-board {
        grid-template-columns: repeat(3, max(235px, 45cqi));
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
    .activity-shortcut {
      order: -1;
    }
    .activity-shortcut span {
      display: none;
    }
    .task-page :global(.list-heading .actions) {
      gap: 4px;
    }
    .task-page :global(.list-heading .actions .crm-action) {
      gap: 6px;
      padding-inline: 11px;
    }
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
    .activity-shortcut {
      padding: 0;
    }
    .task-page :global(.list-heading .actions .crm-action) {
      padding-inline: 8px;
    }
    .task-page :global(.list-heading .actions .crm-action svg) {
      display: none;
    }
    .task-page :global(.list-heading .record-count) {
      white-space: nowrap;
    }
    .task-page :global(.list-heading) {
      flex-wrap: wrap;
    }
    .task-page :global(.list-heading .export button) {
      font-size: 0;
      width: 44px;
      padding: 0;
      gap: 0;
    }
    .task-page :global(.list-heading .export button svg:last-child) {
      display: none;
    }
    .task-page :global(.list-heading .export [role='menu']) {
      right: -48px;
    }
    .tab-pill {
      flex-direction: column;
      gap: 2px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .activity-shortcut,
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
  .agenda-view {
    display: flex;
    align-items: center;
    gap: 14px;
    border-bottom: 1px solid var(--color-border);
  }
  .agenda-view button {
    font: 600 14px var(--font-sans);
    color: var(--color-text-muted);
    min-height: 46px;
    cursor: pointer;
  }
  .agenda-view .mine {
    margin-left: auto;
  }
  .agenda-view button:is([aria-pressed='true'], :focus-visible, :hover) {
    color: var(--color-text);
    box-shadow: inset 0 -2px var(--color-brand);
  }
  .agenda:focus {
    outline: none;
  }
  .agenda h2 {
    margin: 0;
    padding-top: 21px;
    font: 650 21px/1.2 var(--font-sans);
    letter-spacing: -0.03em;
  }
  .agenda .late {
    color: var(--color-priority-urgent);
  }
  .agenda [data-task-id] {
    scroll-margin-block: 90px;
  }
</style>
