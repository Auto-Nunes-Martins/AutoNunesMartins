<script lang="ts">
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import { agendaToday } from '$lib/components/task/agenda';
  import { sessionFetch } from '$lib/auth/session';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import { panelTiming, panelTransition } from './panelTransition';
  import { swipeReveal } from './swipeReveal';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { page } from '$app/stores';
  import { invalidateAll } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import ModuleIcon from './ModuleIcon.svelte';
  import TaskDialog from '$lib/components/task/TaskDialog.svelte';
  import {
    ArrowUp,
    ArrowRight,
    CalendarDays,
    Check,
    ChevronDown,
    Clock3,
    Flag,
    LoaderCircle,
    Pencil,
    Plus,
    UserRound,
    X,
  } from 'lucide-svelte';
  import { mobileDrawer } from '$lib/stores/sidebar';
  import { quickTask } from '$lib/stores/quickTask';
  import { formatDate } from '$lib/utils/format';
  import type { TaskAssignee, TaskDto } from '$lib/server/tasks';
  import type { Priority } from '@anm/types';
  import { TASK_PRIORITIES as PRIORITIES, taskPriority } from '$lib/components/task/presentation';
  import { reducedMotion } from '$lib/stores/reducedMotion';

  type DueChoice = 'none' | 'today' | 'tomorrow' | 'week' | 'custom';
  const DUE_PRESETS: { value: Exclude<DueChoice, 'custom'>; label: string }[] = [
    { value: 'none', label: 'Sem prazo' },
    { value: 'today', label: 'Hoje' },
    { value: 'tomorrow', label: 'Amanhã' },
    { value: 'week', label: '+7 dias' },
  ];

  type Scope = 'all' | 'mine' | 'general';
  const SCOPES: { value: Scope; label: string }[] = [
    { value: 'all', label: 'Todas' },
    { value: 'mine', label: 'Minhas' },
    { value: 'general', label: 'Gerais' },
  ];

  function resolveDue(choice: DueChoice, custom: string): string | undefined {
    if (choice === 'none') return undefined;
    if (choice === 'custom') return custom || undefined;
    const d = new Date(agendaToday() + 'T00:00:00Z');
    if (choice === 'tomorrow') d.setUTCDate(d.getUTCDate() + 1);
    if (choice === 'week') d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  }
  function isOverdue(task: TaskDto): boolean {
    return !!task.dueDate && task.dueDate.slice(0, 10) < agendaToday();
  }
  function shortName(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0] ?? '';
    return `${parts[0]} ${parts.at(-1)?.[0] ?? ''}.`;
  }

  // ─── Component state ───────────────────────────────────────────────────────
  const isOpen = $derived($quickTask);
  let creating = $state(false);
  let loading = $state(false);
  let items = $state<TaskDto[]>([]);
  let loadError = $state<string | null>(null);
  let users = $state<TaskAssignee[]>([]);
  let usersLoaded = $state(false);
  let loadController: AbortController | undefined;
  let isMobile = $state(false);

  // Quick-add form
  let title = $state('');
  let priority = $state<Priority>('MEDIUM');
  let dueChoice = $state<DueChoice>('none');
  let customDate = $state('');
  let dueTime = $state('');
  let dateReset = $state(0);
  let assigneeChoice = $state<string>('');

  const currentUserId = $derived(
    ($page.data as { currentUser?: { id?: string } | null })?.currentUser?.id ?? '',
  );

  type Detail = 'due' | 'priority' | 'assignee';
  let detail = $state<Detail | null>(null);
  const dueLabel = $derived(
    (dueChoice === 'custom'
      ? customDate
        ? formatDate(customDate)
        : 'Data inválida'
      : (DUE_PRESETS.find((d) => d.value === dueChoice)?.label ?? 'Data')) +
      (dueChoice !== 'none' && dueTime ? ' · ' + dueTime : ''),
  );
  $effect(() => {
    // If the sheet was left open overnight, retain the chosen date. The
    // relative preset is no longer true, so show the calendar date instead.
    if (
      $lisbonClock.day &&
      dueChoice !== 'none' &&
      dueChoice !== 'custom' &&
      customDate !== resolveDue(dueChoice, '')
    )
      dueChoice = 'custom';
  });
  const assignedTo = $derived(
    !assigneeChoice
      ? 'Geral'
      : assigneeChoice === currentUserId
        ? 'Para mim'
        : shortName(users.find((u) => u.id === assigneeChoice)?.name ?? 'Equipa'),
  );
  let scope = $state<Scope>('all');
  let loadedScope = $state<Scope>();
  let pending = $state<Record<string, TaskDto['status']>>({});
  let openTask = $state('');
  let queue = $state<HTMLDivElement>();

  let expanded = $state(false);
  let expandButton = $state<HTMLButtonElement>();
  const choices = $derived(
    users.some((user) => user.id === currentUserId) || !currentUserId
      ? users
      : [{ id: currentUserId, name: $page.data.currentUser?.name ?? 'Para mim' }, ...users],
  );
  async function expandTask() {
    if (creating) return;
    if (dueChoice === 'custom' && !customDate) {
      detail = 'due';
      await tick();
      panelEl?.querySelector<HTMLInputElement>('.qt-date-input')?.focus({ preventScroll: true });
      report({ heading: 'Complete o prazo ou escolha «Sem prazo».', failed: true });
      return;
    }
    receipt = undefined;
    expanded = true;
  }
  async function leaveDetails(saved: boolean) {
    expanded = false;
    if (saved) {
      report({ heading: 'Tarefa criada.' });
      title = '';
      dueChoice = 'none';
      customDate = '';
      dueTime = '';
      dateReset++;
      detail = null;
      priority = 'MEDIUM';
      assigneeChoice = currentUserId;
      if (scope !== 'all') scope = 'all';
      else if (isOpen) void load();
    }
    await tick();
    if (isOpen && expandButton?.isConnected) expandButton.focus({ preventScroll: true });
  }

  function showDetail(next: Detail) {
    detail = detail === next ? null : next;
  }

  // Element refs
  let panelEl = $state<HTMLDivElement | null>(null);
  let titleInput = $state<HTMLInputElement | null>(null);
  let opener: HTMLElement | null = null;
  let keyboardInset = $state(0);
  let dragPanelHeight = 620;

  // Only the mobile header supports dragging. The desktop launcher is a button.
  let dragDelta = $state(0);
  let isDragging = $state(false);
  let dragStartY: number | null = null;

  // ─── Derived state ─────────────────────────────────────────────────────────
  // The dialog must already be focusable on the tick that opens it.
  // Only delay visibility when closing, while the sheet fades out.
  const exitVisibility = $derived(isOpen ? '' : ', visibility ' + panelTiming);
  const mobileClipPct = $derived(isOpen ? Math.min(100, (dragDelta / dragPanelHeight) * 100) : 100);

  $effect(() => {
    const id = currentUserId;
    untrack(() => {
      assigneeChoice = id;
    });
  });

  $effect(() => {
    const filter = scope;
    openTask = '';
    if (!isOpen) receipt = undefined;
    if (isOpen && shouldRender) untrack(() => void load(filter));
    return () => loadController?.abort();
  });

  // ─── Visibility rules ──────────────────────────────────────────────────────
  const shouldRender = $derived(!$mobileDrawer);

  // ─── Network ───────────────────────────────────────────────────────────────
  async function load(currentScope: Scope = scope) {
    if (disposed) return;
    loadController?.abort();
    loadController = new AbortController();
    const signal = loadController.signal;
    loading = true;
    loadError = null;
    try {
      const qs = new URLSearchParams({ scope: currentScope });
      const res = await sessionFetch(crmPath(`/api/tasks?${qs.toString()}`), {
        signal,
        headers: { accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items: TaskDto[] };
      if (signal.aborted) return;
      const list = (data.items ?? []).filter((task) => task.status !== 'DONE');
      const PR: Record<Priority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      list.sort((a, b) => {
        const ao = isOverdue(a) ? 0 : 1;
        const bo = isOverdue(b) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        const da = a.dueDate?.slice(0, 10) ?? '9999';
        const db = b.dueDate?.slice(0, 10) ?? '9999';
        if (da !== db) return da.localeCompare(db);
        const hour = (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99');
        if (hour) return hour;
        const pa = PR[a.priority] ?? 99;
        const pb = PR[b.priority] ?? 99;
        if (pa !== pb) return pa - pb;
        return a.id.localeCompare(b.id);
      });
      if (currentScope !== loadedScope && queue) queue.scrollTop = 0;
      loadedScope = currentScope;
      items = list;
    } catch {
      if (!signal.aborted) loadError = 'Não foi possível carregar as tarefas. Tente novamente.';
    } finally {
      if (!signal.aborted) loading = false;
    }
  }

  async function loadUsers() {
    if (usersLoaded || disposed) return;
    try {
      const res = await sessionFetch(crmPath('/api/users'), {
        headers: { accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items: TaskAssignee[] };
      users = data.items ?? [];
      usersLoaded = true;
    } catch {
      /* Non-fatal */
    }
  }

  // Side effects when the panel opens/closes — runs regardless of trigger
  // (sidebar, quick actions, drag, Escape).
  $effect(() => {
    if (isOpen && shouldRender) {
      if (!panelEl?.contains(document.activeElement))
        opener = document.activeElement as HTMLElement;
      untrack(() => void loadUsers());
      void tick().then(() => {
        if (!isOpen || !shouldRender) return;
        if (isMobile) panelEl?.focus({ preventScroll: true });
        else titleInput?.focus({ preventScroll: true });
      });
    }
  });
  $effect(() => {
    if (!isOpen || !shouldRender || !isMobile) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  });

  // ─── Drag handlers ─────────────────────────────────────────────────────
  function startDrag(e: PointerEvent) {
    if (!isMobile || (e.target as HTMLElement).closest('button')) return;
    dragPanelHeight = panelEl?.getBoundingClientRect().height || 620;
    dragStartY = e.clientY;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function onDragMove(e: PointerEvent) {
    if (dragStartY === null) return;
    dragDelta = Math.max(0, e.clientY - dragStartY);
    isDragging = dragDelta > 0;
  }
  function endDrag(e: PointerEvent) {
    if (e.type === 'pointerup' && dragDelta >= 70) close();
    dragStartY = null;
    isDragging = false;
    dragDelta = 0;
  }

  function close() {
    const restore = panelEl?.contains(document.activeElement);
    quickTask.close();
    if (restore) void tick().then(() => opener?.focus({ preventScroll: true }));
  }

  async function handleSubmit(e?: Event) {
    e?.preventDefault();
    const t = title.trim();
    if (!t || creating) return;
    if (t.length > 160) {
      toast.error('Título demasiado longo (máx. 160).');
      return;
    }
    if (dueChoice === 'custom' && !customDate) {
      detail = 'due';
      await tick();
      panelEl?.querySelector<HTMLInputElement>('.qt-date-input')?.focus({ preventScroll: true });
      toast.error('Complete a data ou selecione «Sem prazo».');
      return;
    }
    creating = true;
    try {
      const body: Record<string, unknown> = {
        title: t,
        priority,
        status: 'TODO',
      };
      const dueISO = customDate || undefined;
      if (dueISO) body.dueDate = dueISO;
      if (dueISO && dueTime) body.dueTime = dueTime;
      if (assigneeChoice) body.assigneeId = assigneeChoice;
      const res = await sessionFetch(crmPath('/api/tasks'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (disposed) return;
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        report({
          heading:
            res.status >= 500
              ? 'Sem confirmação. Verifique a lista antes de criar outra tarefa.'
              : (errBody.error ?? 'Não foi possível criar a tarefa.'),
          failed: true,
        });
        if (res.status >= 500) void load();
        return;
      }
      const delegated = assigneeChoice && assigneeChoice !== currentUserId;
      if (delegated) {
        // Another user's personal queue isn't visible on this board.
        report({ heading: 'Tarefa atribuída a ' + assignedTo, detail: t });
      } else {
        report({ heading: 'Tarefa criada', detail: t });
      }
      title = '';
      customDate = '';
      dueTime = '';
      dateReset++;
      dueChoice = 'none';
      priority = 'MEDIUM';
      detail = null;
      if (isOpen && !delegated) {
        if (queue) queue.scrollTop = 0;
        const outsideFilter =
          scope === 'general'
            ? !!assigneeChoice
            : scope === 'mine' && assigneeChoice !== currentUserId;
        if (outsideFilter) scope = 'all';
        else void load();
      }
      assigneeChoice = currentUserId;
      void invalidateAll().catch(() =>
        toast.message('Tarefa criada. Atualize o quadro para ver os dados mais recentes.'),
      );
    } catch {
      report({
        heading: 'Sem confirmação. Verifique a lista antes de criar outra tarefa.',
        failed: true,
      });
      if (!disposed && isOpen) void load();
    } finally {
      creating = false;
      await tick();
      if (!disposed && isOpen && !isMobile && !title) titleInput?.focus({ preventScroll: true });
    }
  }

  type Receipt = {
    heading: string;
    detail?: string;
    failed?: boolean;
    completed?: TaskDto;
    previous?: TaskDto['status'];
  };
  let receipt = $state<Receipt>();
  let disposed = false;

  function report(message: Receipt) {
    if (disposed) return;
    if (isOpen) receipt = message;
    else if (message.failed) toast.error(message.heading);
    else toast.success(message.heading, { description: message.detail });
  }

  async function undo() {
    const snapshot = receipt;
    if (!snapshot?.completed || !snapshot.previous || pending[snapshot.completed.id]) return;
    await setStatus(snapshot.completed, snapshot.previous);
    await tick();
    if (!isOpen || disposed) return;
    const target = [...(panelEl?.querySelectorAll<HTMLButtonElement>('.qt-done') ?? [])].find(
      (button) => button.dataset.id === snapshot.completed!.id,
    );
    (target ?? titleInput)?.focus({ preventScroll: true });
  }
  async function setStatus(task: TaskDto, status: TaskDto['status']) {
    if (task.status === status || pending[task.id] || disposed) return;
    pending[task.id] = status;
    const wasFocused = document.activeElement;
    const undoing = task.status === 'DONE';
    if (!undoing) receipt = undefined;
    try {
      // Append to the selected column, just like /status, but ask the board
      // endpoint to reject a stale row. Undo uses the confirmed revision.
      const res = await sessionFetch(crmPath('/tarefas/' + encodeURIComponent(task.id) + '/move'), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status,
          expectedVersion: task.boardVersion,
          before: null,
          after: null,
        }),
      });
      if (disposed) return;
      if (!res.ok) {
        if (res.status >= 500) throw new Error();
        report({
          heading:
            res.status === 409
              ? 'A tarefa mudou entretanto. Reveja a lista.'
              : 'A alteração foi recusada. Verifique a tarefa.',
          failed: true,
        });
        return;
      }
      const result = await res.json();
      if (disposed) return;
      if (!Number.isInteger(result?.boardVersion)) throw new Error();
      const saved = { ...task, status, boardVersion: result.boardVersion };
      items = items.map((t) => (t.id === task.id ? saved : t));
      delete pending[task.id];
      if (status === 'DONE') {
        const row = wasFocused instanceof Element ? wasFocused.closest('.qt-row') : null;
        if (row && document.activeElement === wasFocused) {
          const neighbour = row.nextElementSibling ?? row.previousElementSibling;
          const fallback = isMobile ? panelEl : titleInput;
          (neighbour?.querySelector<HTMLButtonElement>('.qt-done') ?? fallback)?.focus({
            preventScroll: true,
          });
        }
        if (openTask === task.id) openTask = '';
        await tick();
        items = items.filter((t) => t.id !== task.id);
        const description = [
          result.nextOccurrenceDate ? 'Próxima a ' + formatDate(result.nextOccurrenceDate) : '',
          result.nextCleanupDate
            ? 'Eliminação a partir de ' + formatDate(result.nextCleanupDate)
            : '',
        ]
          .filter(Boolean)
          .join(' · ');
        report({
          heading: 'Concluída · ' + task.title,
          detail: description,
          completed: saved,
          previous: task.recurrence === 'NONE' ? task.status : undefined,
        });
      } else {
        report({
          heading: undoing ? 'Tarefa reaberta' : status === 'IN_PROGRESS' ? 'Em curso' : 'A fazer',
          detail: task.title,
        });
      }
      void invalidateAll().catch(() =>
        report({ heading: 'Estado guardado. Atualize a agenda para ver os dados mais recentes.' }),
      );
    } catch {
      report({ heading: 'Sem confirmação. Verifique o estado na lista.', failed: true });
    } finally {
      delete pending[task.id];
      if (!disposed && isOpen && shouldRender) await load();
    }
  }

  function isOwnedDatePopup(target: EventTarget | null) {
    const popup = target instanceof Element ? target.closest('.crm-date-popover') : null;
    return (
      !!popup &&
      [...(panelEl?.querySelectorAll('[aria-controls]') ?? [])].some(
        (control) => control.getAttribute('aria-controls') === popup.id,
      )
    );
  }
  function onDocClick(e: MouseEvent) {
    if (!isOpen || expanded) return;
    // A status update can remove the clicked row before this listener runs.
    // The original event path still identifies the click as inside the panel.
    const path = e.composedPath();
    if (path.some((node) => node instanceof HTMLDialogElement)) return;
    if (
      (panelEl && path.includes(panelEl)) ||
      path.some((node) => node instanceof Element && node.hasAttribute('data-quick-task')) ||
      path.some((node) => node instanceof Element && node.matches('.crm-simple-options')) ||
      isOwnedDatePopup(e.target)
    )
      return;
    close();
  }

  function onKey(e: KeyboardEvent) {
    if (expanded || e.defaultPrevented || isOwnedDatePopup(e.target)) return;
    if (e.key === 'Escape' && isOpen) {
      if (detail) {
        panelEl?.querySelector<HTMLButtonElement>('[aria-expanded="true"].qt-detail')?.focus();
        detail = null;
      } else close();
    }
    if (e.key === 'Tab' && isOpen && isMobile && panelEl) {
      const controls = [
        ...panelEl.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex="0"]',
        ),
      ].filter((node) => !node.closest('[inert]') && node.getClientRects().length > 0);
      const first = controls[0],
        last = controls.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          !controls.includes(document.activeElement as HTMLElement))
      ) {
        e.preventDefault();
        last?.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last ||
          !controls.includes(document.activeElement as HTMLElement))
      ) {
        e.preventDefault();
        first?.focus();
      }
    }
  }

  onMount(() => {
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    const mq = window.matchMedia('(max-width: 767px)');
    isMobile = mq.matches;
    const onMQ = (ev: MediaQueryListEvent) => (isMobile = ev.matches);
    mq.addEventListener('change', onMQ);
    const viewport = window.visualViewport;
    const syncKeyboard = () => {
      keyboardInset =
        viewport && viewport.scale === 1
          ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
          : 0;
    };
    viewport?.addEventListener('resize', syncKeyboard);
    viewport?.addEventListener('scroll', syncKeyboard);
    syncKeyboard();
    return () => {
      mq.removeEventListener('change', onMQ);
      viewport?.removeEventListener('resize', syncKeyboard);
      viewport?.removeEventListener('scroll', syncKeyboard);
    };
  });

  onDestroy(() => {
    disposed = true;
    loadController?.abort();
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    }
  });

  function dueText(iso: string) {
    const date = iso.slice(0, 10);
    if (date === resolveDue('today', '')) return 'Hoje';
    if (date === resolveDue('tomorrow', '')) return 'Amanhã';
    return formatDate(iso);
  }
</script>

{#if shouldRender}
  <!-- Backdrop only on mobile — gives the bottom sheet its native feel. -->
  {#if isMobile}
    <button
      type="button"
      class="qt-backdrop"
      class:is-fully-closed={!isOpen && !isDragging}
      inert={!isOpen}
      aria-label="Fechar"
      onclick={close}
      style="opacity: {((100 - mobileClipPct) / 100) * 0.55}; transition: {isDragging
        ? 'none'
        : 'opacity ' + panelTiming + exitVisibility};"
    ></button>
  {/if}

  {#snippet panelBody()}
    <header
      class="qt-header"
      role={isMobile ? 'region' : undefined}
      aria-label={isMobile ? 'Cabeçalho — arraste para baixo para fechar' : undefined}
      onpointerdown={startDrag}
      onpointermove={onDragMove}
      onpointerup={endDrag}
      onpointercancel={endDrag}
    >
      {#if isMobile}
        <!-- Drag handle hint: a thin grabber centred above the title row. -->
        <div class="qt-grabber" aria-hidden="true"></div>
      {/if}
      <h3><ModuleIcon type="tarefas" size={23} />Tarefa rápida</h3>
      <button type="button" class="qt-close crm-panel-close" onclick={close} aria-label="Fechar">
        <X size={19} aria-hidden="true" />
      </button>
    </header>

    <div class="qt-workspace">
      <form class="qt-add" novalidate onsubmit={handleSubmit}>
        <div class="qt-entry">
          <input
            bind:this={titleInput}
            bind:value={title}
            type="text"
            aria-label="Título da nova tarefa"
            maxlength="160"
            placeholder="O que há a fazer?"
            class="qt-input"
            readonly={creating}
          />
          <button
            type="submit"
            class="qt-submit"
            disabled={creating || !title.trim()}
            aria-label="Criar tarefa"
            title="Criar tarefa"
          >
            {#if creating}<LoaderCircle
                class="qt-spinner"
                size={20}
                aria-hidden="true"
              />{:else}<ArrowUp size={22} strokeWidth={2.25} aria-hidden="true" />{/if}
          </button>
        </div>
        <div class="qt-options" inert={creating}>
          <button
            type="button"
            class="qt-detail"
            aria-expanded={detail === 'due'}
            aria-label={'Prazo: ' + dueLabel}
            onclick={() => showDetail('due')}
          >
            <CalendarDays size={15} /><span>{dueLabel}</span>
          </button>
          <button
            type="button"
            class="qt-detail"
            aria-expanded={detail === 'priority'}
            aria-label={'Prioridade: ' + taskPriority(priority).label}
            onclick={() => showDetail('priority')}
          >
            <Flag
              size={14}
              color={priority === 'MEDIUM' ? 'currentColor' : taskPriority(priority).color}
            />
            <span>{taskPriority(priority).label}</span>
          </button>
          <button
            type="button"
            class="qt-detail"
            aria-expanded={detail === 'assignee'}
            aria-label={'Responsável: ' + assignedTo}
            onclick={() => showDetail('assignee')}
          >
            <UserRound size={15} /><span>{assignedTo}</span>
          </button>
        </div>
        <div class="qt-drawer" inert={creating || detail !== 'due'}>
          <div>
            <div class="qt-settings">
              <div class="qt-choices" role="group" aria-label="Prazo">
                {#each DUE_PRESETS as d (d.value)}
                  <button
                    type="button"
                    aria-pressed={dueChoice === d.value}
                    onclick={() => {
                      dueChoice = d.value;
                      if (d.value === 'none') dueTime = '';
                      customDate = resolveDue(d.value, '') ?? '';
                      dateReset++;
                    }}>{d.label}</button
                  >
                {/each}
              </div>
              {#key dateReset}
                <div class="qt-date-wrap" class:is-active={dueChoice === 'custom'}>
                  <DateInput
                    bind:value={customDate}
                    oninput={(event) => {
                      dueChoice = event.currentTarget.value ? 'custom' : 'none';
                      if (!event.currentTarget.value) dueTime = '';
                    }}
                    class="qt-date-input"
                    aria-label="Data personalizada"
                  />
                </div>
              {/key}
              {#if $page.data.taskStats?.appointments && dueChoice !== 'none'}
                <label class="qt-clock"
                  ><span>Hora · Lisboa</span><input type="time" bind:value={dueTime} /></label
                >
              {/if}
            </div>
          </div>
        </div>
        <div class="qt-drawer" inert={creating || detail !== 'priority'}>
          <div>
            <div class="qt-settings">
              <div class="qt-choices" role="group" aria-label="Prioridade">
                {#each PRIORITIES as p (p.value)}
                  <button
                    type="button"
                    aria-pressed={priority === p.value}
                    onclick={() => (priority = p.value)}
                  >
                    <i style:background={p.color}></i>{p.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </div>
        <div class="qt-drawer" inert={creating || detail !== 'assignee'}>
          <div>
            <div class="qt-settings">
              <select bind:value={assigneeChoice} class="qt-assignee" aria-label="Atribuir a">
                {#if currentUserId}
                  <option value={currentUserId}>Para mim</option>
                {/if}
                <option value="">Geral (todos)</option>
                {#each users.filter((u) => u.id !== currentUserId) as u (u.id)}
                  <option value={u.id}>{u.name}</option>
                {/each}
              </select>
              <p class="qt-visibility">
                {assigneeChoice === currentUserId
                  ? 'Só aparece na sua agenda.'
                  : assigneeChoice
                    ? 'Apenas quem a receber terá acesso.'
                    : 'A equipa poderá ver e gerir esta tarefa.'}
              </p>
            </div>
          </div>
        </div>
      </form>

      <div class="qt-tabs" role="group" aria-label="Filtrar tarefas">
        <div class="qt-scopes" style:--index={SCOPES.findIndex((item) => item.value === scope)}>
          {#each SCOPES as filter (filter.value)}
            <button
              type="button"
              aria-pressed={scope === filter.value}
              onclick={() => (scope = filter.value)}>{filter.label}</button
            >
          {/each}
        </div>
        <span class="qt-count" aria-live="polite">
          {#if loadedScope === scope && !loadError}
            {items.length} {items.length === 1 ? 'aberta' : 'abertas'}
          {/if}
        </span>
      </div>
      <div class="qt-queue" bind:this={queue} aria-busy={loading}>
        {#if loadError}
          <div class="qt-empty" role="alert">
            <span>{loadError}</span>
            <button type="button" onclick={() => load()}>Tentar novamente</button>
          </div>
        {:else if !loadedScope || (loading && !items.length)}
          <div class="qt-empty" role="status">A carregar tarefas…</div>
        {:else if !items.length}
          <div class="qt-empty" role="status">
            <ModuleIcon type="tarefas" size={26} />
            <strong>Sem tarefas em aberto</strong>
            <span
              >{scope === 'all'
                ? 'Escreva acima para criar a primeira.'
                : 'Não há tarefas pendentes neste filtro.'}</span
            >
          </div>
        {:else}
          <ul aria-label="Tarefas em aberto" inert={loadedScope !== scope}>
            {#each items as task (task.id)}
              {@const status = task.status}
              {@const busy = pending[task.id]}
              {@const appointment = appointmentState(task, $lisbonClock)}
              {@const active =
                status === 'IN_PROGRESS' || (status === 'DONE' && task.status === 'IN_PROGRESS')}
              {@const person =
                task.assigneeId === currentUserId && currentUserId
                  ? 'Para mim'
                  : task.assignee
                    ? shortName(task.assignee.name)
                    : 'Geral'}
              {@const open = openTask === task.id}
              {@const overdue = isOverdue(task)}
              {@const href = crmPath('/tarefas/' + task.id + '/editar')}
              <li
                class="qt-row swipe-row"
                class:active
                class:open
                class:complete={status === 'DONE'}
                use:swipeReveal={{
                  open,
                  disabled: !!pending[task.id],
                  toggle: (show) => (openTask = show ? task.id : ''),
                }}
                aria-busy={!!pending[task.id]}
                in:slide={{ duration: $reducedMotion ? 0 : 240, easing: cubicOut }}
                out:slide={{
                  duration: $reducedMotion ? 0 : 220,
                  delay: $reducedMotion || status !== 'DONE' ? 0 : 150,
                  easing: cubicOut,
                }}
              >
                <div class="swipe-front">
                  <div class="qt-content" inert={open} aria-hidden={open}>
                    <button
                      type="button"
                      class="qt-done"
                      data-id={task.id}
                      aria-disabled={!!busy || status === 'DONE'}
                      title="Concluir tarefa"
                      aria-label={'Concluir: ' + task.title}
                      onclick={() => setStatus(task, 'DONE')}
                    >
                      <span
                        >{#if busy === 'DONE' && !open}<LoaderCircle
                            class="qt-spinner"
                            size={18}
                            aria-hidden="true"
                          />{:else if status === 'DONE'}<Check
                            size={15}
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />{/if}</span
                      >
                    </button>
                    <a
                      class="qt-task swipe-copy"
                      {href}
                      onclick={close}
                      draggable="false"
                      title={task.title}
                      data-swipe-return
                    >
                      <strong>{task.title}</strong>
                      <span
                        class="qt-meta"
                        class:detailed={!!task.dueDate && task.priority !== 'MEDIUM'}
                      >
                        {#if task.dueDate}
                          <span
                            class:late={overdue || appointment === 'past'}
                            title={formatDate(task.dueDate)}
                          >
                            <Clock3 size={13} strokeWidth={1.7} aria-hidden="true" />
                            {overdue
                              ? 'Em atraso'
                              : appointment
                                ? todayLabel(appointment)
                                : dueText(task.dueDate)}{#if task.dueTime}
                              · {task.dueTime}{/if}
                          </span>
                        {/if}
                        <span class="qt-owner">
                          <span class="qt-person" title={task.assignee?.name}>{person}</span>
                          <span class="qt-progress" aria-hidden={!active}>Em curso</span>
                        </span>
                        {#if task.priority !== 'MEDIUM'}
                          {@const level = taskPriority(task.priority)}
                          <span
                            class="qt-priority"
                            title={'Prioridade ' + level.label.toLowerCase()}
                          >
                            <Flag
                              size={13}
                              color={level.color}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span>{level.label}</span>
                          </span>
                        {/if}
                      </span>
                    </a>
                    <button
                      type="button"
                      class="qt-state swipe-copy swipe-fade"
                      aria-disabled={!!pending[task.id]}
                      title={active ? 'Em curso · Voltar a fazer' : 'Iniciar tarefa'}
                      aria-pressed={active}
                      aria-label={(active ? 'Voltar a fazer: ' : 'Iniciar: ') + task.title}
                      onclick={() => setStatus(task, active ? 'TODO' : 'IN_PROGRESS')}
                    >
                      <span aria-hidden="true">
                        {#if busy && busy !== 'DONE'}<LoaderCircle
                            class="qt-spinner"
                            size={18}
                          />{:else}{active ? 'Pausar' : 'Iniciar'}{/if}
                      </span>
                    </button>
                  </div>
                  {#if open}
                    <button
                      type="button"
                      class="qt-fold"
                      aria-label={'Fechar ações de ' + task.title}
                      onclick={() => (openTask = '')}
                    ></button>
                  {/if}
                </div>
                <div class="swipe-tray" inert={!open} aria-hidden={!open}>
                  <a
                    {href}
                    draggable="false"
                    onclick={close}
                    title="Editar tarefa"
                    aria-label={'Editar: ' + task.title}
                  >
                    <Pencil size={17} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    title="Concluir tarefa"
                    aria-disabled={!!pending[task.id]}
                    aria-label={'Concluir: ' + task.title}
                    onclick={() => setStatus(task, 'DONE')}
                  >
                    {#if busy && open}<LoaderCircle
                        class="qt-spinner"
                        size={19}
                        aria-hidden="true"
                      />{:else}<Check size={19} aria-hidden="true" />{/if}
                  </button>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>
    {#if receipt}
      {@const completed = receipt.completed}
      <div class="qt-outcome" class:failed={receipt.failed}>
        <div role="status">
          <strong>{receipt.heading}</strong>{#if receipt.detail}<span>{receipt.detail}</span>{/if}
        </div>
        {#if completed && receipt.previous}
          <button type="button" disabled={!!pending[completed.id]} onclick={undo}
            >{pending[completed.id] ? 'A reabrir…' : 'Desfazer'}</button
          >
        {:else if completed}
          <a
            href={crmPath('/tarefas/' + encodeURIComponent(completed.id) + '/editar')}
            onclick={close}>Ver tarefa</a
          >
        {:else}
          <button
            class="dismiss"
            type="button"
            aria-label="Dispensar aviso"
            onclick={() => {
              receipt = undefined;
              titleInput?.focus();
            }}><X size={18} aria-hidden="true" /></button
          >
        {/if}
      </div>
    {/if}
    <footer class="qt-footer">
      <button
        class="qt-expand"
        type="button"
        bind:this={expandButton}
        disabled={creating}
        aria-haspopup="dialog"
        onclick={expandTask}
      >
        <Plus size={17} aria-hidden="true" />Mais detalhes
      </button>
      <a href={crmPath('/tarefas')} onclick={close}>
        Abrir agenda<ArrowRight size={17} aria-hidden="true" />
      </a>
    </footer>
  {/snippet}
  {#if expanded}
    <TaskDialog
      quick
      users={choices}
      onclose={leaveDetails}
      formAction={crmPath('/tarefas/nova') + '?/submit'}
      appointments={!!$page.data.taskStats?.appointments}
      initial={{
        title,
        priority,
        assigneeId: assigneeChoice,
        dueDate: customDate || undefined,
        dueTime: dueChoice === 'none' ? null : dueTime,
      }}
    />
  {/if}

  {#if isMobile}
    <!--
      Keep the mobile sheet mounted for its slide and drag. A closed sheet
      stays hidden even when the search keyboard changes the visual viewport.
    -->
    <div
      bind:this={panelEl}
      class="qt-panel crm-composed panel-surface is-mobile"
      class:is-fully-closed={!isOpen && !isDragging}
      role="dialog"
      aria-label="Tarefas rápidas"
      aria-modal="true"
      tabindex="-1"
      aria-hidden={!isOpen && !isDragging}
      inert={!isOpen}
      style:--qt-keyboard-inset={`${isOpen ? keyboardInset : 0}px`}
      style:opacity={1 - mobileClipPct / 100}
      style="transform: {isDragging
        ? 'translateY(' + mobileClipPct + '%)'
        : isOpen
          ? 'none'
          : 'translateY(16px)'}; transition: {isDragging
        ? 'none'
        : 'transform ' + panelTiming + ', opacity ' + panelTiming + exitVisibility};"
    >
      {@render panelBody()}
    </div>
  {:else if isOpen}
    <div
      bind:this={panelEl}
      class="qt-panel crm-composed panel-surface"
      role="dialog"
      aria-label="Tarefas rápidas"
      transition:panelTransition={{ fromBottom: true }}
    >
      {@render panelBody()}
    </div>
  {/if}
{/if}

<style>
  .qt-backdrop {
    position: fixed;
    inset: 0;
    z-index: 45;
    background: #000;
  }
  .is-fully-closed {
    visibility: hidden;
    pointer-events: none;
  }
  .qt-panel {
    --pad: 18px;
    --line: color-mix(in srgb, var(--color-border) 72%, transparent);
    --surface: var(--color-bg-1);
    --tint: var(--surface);
    position: fixed;
    z-index: 50;
    right: clamp(14px, 3vw, 60px);
    top: 78px;
    display: flex;
    flex-direction: column;
    width: min(452px, calc(100vw - 56px));
    height: min(688px, calc(100dvh - 96px));
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: 28px;
    background: var(--surface);
    color: var(--color-text);
    box-shadow:
      0 14px 50px #0003,
      0 3px 12px #0001;
    font: 535 13px/1.4 var(--font-sans);
    letter-spacing: 0;
    text-align: left;
  }
  .qt-panel.is-mobile {
    --pad: clamp(12px, 4vw, 20px);
    inset-inline: 0;
    top: auto;
    bottom: var(--qt-keyboard-inset, 0px);
    height: min(670px, calc(100dvh - var(--qt-keyboard-inset, 0px) - 18px));
    width: 100%;
    border-radius: 28px 28px 0 0;
    border-width: 1px 0 0;
    outline: none;
  }
  .qt-panel button {
    cursor: pointer;
  }
  .qt-panel button:disabled,
  .qt-panel button[aria-disabled='true'] {
    cursor: default;
  }
  .qt-panel :is(button, a):focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: -2px;
  }
  .qt-header,
  .qt-footer,
  .qt-options,
  .qt-tabs,
  .qt-meta,
  .qt-content {
    display: flex;
    align-items: center;
  }
  .qt-header {
    position: relative;
    flex: none;
    padding: 10px calc(var(--pad) - 6px) 7px var(--pad);
    justify-content: space-between;
    touch-action: none;
    background: var(--tint);
  }
  .qt-header h3 {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 745 23px/1.3 var(--font-display);
    letter-spacing: -0.025em;
  }
  .qt-grabber {
    position: absolute;
    top: 7px;
    left: calc(50% - 17px);
    width: 34px;
    height: 4px;
    border-radius: 4px;
    background: var(--color-border-strong);
  }
  .qt-workspace {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    scrollbar-width: thin;
  }
  .qt-add {
    flex: none;
    background: var(--tint);
    padding: 0 var(--pad) 10px;
    border-bottom: 1px solid var(--line);
  }
  .qt-entry {
    position: relative;
    background: var(--color-bg-2);
    border-radius: 24px;
  }
  .qt-panel .qt-entry .qt-input {
    background: transparent;
    border-radius: inherit;
    min-width: 0;
  }
  .qt-panel .qt-entry:has(.qt-input:focus) {
    box-shadow: inset 0 0 0 2px var(--brand-focus);
  }
  .qt-entry .qt-input,
  .qt-assignee {
    background-color: var(--color-bg-2);
    border: 1px solid transparent;
    border-radius: 18px;
    width: 100%;
    height: 54px;
    padding-inline: 14px 54px;
    color: var(--color-text);
    font: 535 16px/1.4 var(--font-sans);
    outline: none;
  }
  .qt-input::placeholder {
    color: var(--color-text-faint);
  }
  .qt-assignee:focus {
    border-color: var(--crm-field-hover);
    box-shadow: var(--crm-field-ring);
  }
  .qt-submit {
    position: absolute;
    inset: 5px 5px 5px auto;
    display: grid;
    place-items: center;
    width: 44px;
    border-radius: 50%;
    background: var(--action);
    color: var(--action-ink);
  }
  .qt-submit:disabled {
    background: var(--surface);
    color: var(--color-text-muted);
  }
  .qt-options {
    gap: 4px;
    margin: 8px -4px 0;
    flex-wrap: wrap;
  }
  .qt-detail,
  .qt-choices button,
  .qt-tabs button,
  .qt-empty button,
  .qt-footer a,
  .qt-expand {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 8px;
    min-height: 44px;
    border-radius: 24px;
    font-size: 13px;
    font-weight: 630;
    color: var(--color-text-muted);
  }
  .qt-detail {
    min-width: 0;
    flex: 1 0 auto;
    max-width: 100%;
  }
  .qt-detail :global(svg) {
    flex-shrink: 0;
  }
  .qt-detail span,
  .qt-meta .qt-person {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .qt-detail[aria-expanded='true'],
  .qt-choices button[aria-pressed='true'],
  .qt-empty button {
    background: var(--brand-faint);
    color: var(--color-text);
  }
  .qt-drawer {
    display: grid;
    grid-template-rows: 1fr;
  }
  .qt-drawer[inert] {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .qt-drawer > div {
    min-height: 0;
    overflow: hidden;
  }
  .qt-settings {
    padding: 8px 4px 4px;
  }
  .qt-choices {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;
  }
  .qt-choices button {
    padding: 0;
    gap: 4px;
  }
  .qt-choices i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
  }
  .qt-clock {
    display: grid;
    grid-template-columns: 1fr minmax(118px, 45%);
    align-items: center;
    gap: 12px;
    margin: 9px 0 0;
    font-size: 13px;
    font-weight: 650;
  }
  .qt-clock input {
    font-variant-numeric: tabular-nums;
    min-height: 46px;
    background: var(--color-bg-2);
    border-radius: 16px;
    padding: 5px 10px;
    font-size: 16px;
  }
  .qt-clock input:focus {
    outline: 2px solid var(--brand-focus);
    outline-offset: 0;
  }
  .qt-date-wrap {
    margin-top: 8px;
  }
  .qt-date-wrap :global(.qt-date-input) {
    width: 100%;
    height: 46px;
    color: var(--color-text);
    background: var(--color-bg-2);
    border: 1px solid transparent;
    border-radius: 16px;
    padding: 8px 45px 8px 12px;
    font: 550 16px/1.35 var(--font-sans);
  }
  .qt-date-wrap :global(.qt-date-input:focus) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 0;
  }
  .qt-date-wrap.is-active :global(.qt-date-input) {
    border-color: var(--crm-field-hover);
  }
  .qt-tabs {
    flex: none;
    padding: 12px var(--pad) 8px;
    gap: 10px;
    background: var(--queue);
  }
  .qt-workspace {
    --queue: var(--surface);
  }
  .qt-scopes {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    width: min(232px, 73%);
    padding: 2px;
    background: var(--color-bg-2);
    border-radius: 24px;
  }
  .qt-tabs button {
    font-weight: 660;
    min-height: 44px;
    padding-inline: 0;
  }
  /* The row and its action supply their own hover feedback. */
  .qt-row button,
  .qt-tabs button {
    box-shadow: none;
  }
  .qt-tabs button:hover {
    color: var(--color-text);
  }
  .qt-tabs button[aria-pressed='true'] {
    color: var(--color-bg-1);
  }
  .qt-scopes::before {
    content: '';
    position: absolute;
    inset: 2px auto 2px 2px;
    width: calc((100% - 4px) / 3);
    z-index: -1;
    border-radius: 22px;
    background: var(--color-text);
    transform: translateX(calc(var(--index) * 100%));
  }
  .qt-count {
    margin-left: auto;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .qt-queue {
    background: var(--queue);
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }
  .qt-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    text-align: center;
    height: 100%;
    min-height: 116px;
    gap: 5px;
    padding: 16px;
    color: var(--color-text-muted);
  }
  .qt-empty strong {
    font-weight: 580;
    font-size: 14px;
    color: var(--color-text);
    margin-top: 4px;
  }
  .qt-queue ul {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .qt-queue ul[inert] {
    opacity: 0.58;
  }
  .qt-row {
    --leading: 36px;
    --tray: 90px;
    --face: var(--queue);
    background: var(--face);
  }
  .qt-row::after {
    content: '';
    position: absolute;
    z-index: 2;
    inset: 0 var(--pad) auto;
    height: 1px;
    background: var(--line);
    pointer-events: none;
  }
  .qt-row .swipe-front {
    background: inherit;
  }
  .qt-content {
    padding-right: calc(var(--pad) - 12px);
  }
  .qt-fold {
    position: absolute;
    inset: 0;
    width: 100%;
  }
  .qt-row .swipe-tray a {
    color: var(--color-text);
    background: var(--color-bg-3);
  }
  .qt-row .swipe-tray button {
    background: color-mix(in srgb, var(--color-success) 12%, var(--face));
    color: var(--color-success);
  }
  .qt-done {
    display: grid;
    place-items: center;
    width: max(44px, calc(2 * var(--pad) + 17px));
    height: 52px;
    flex: none;
    align-self: flex-start;
  }
  .qt-done span {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 1.5px solid var(--color-text-muted);
    color: var(--color-success);
    border-radius: 50%;
  }
  .qt-done span:has(:global(.qt-spinner)) {
    border: 0;
    color: var(--brand-text);
  }
  .qt-row[aria-busy='true'] {
    background: var(--brand-faint);
  }
  .qt-row.complete .qt-done span {
    background: var(--color-success);
    border-color: var(--color-success);
    color: var(--surface);
  }
  .qt-done:focus-visible span {
    border-color: var(--brand-text);
  }
  .qt-task {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 16px 6px 16px 0;
    border-radius: 5px;
    color: var(--color-text);
  }
  .qt-panel .qt-task:focus-visible {
    outline: none;
  }
  .qt-task:focus-visible::after {
    content: '';
    position: absolute;
    inset: 6px 2px 6px -6px;
    border-radius: 6px;
    outline: 2px solid var(--color-text-muted);
    outline-offset: -2px;
    pointer-events: none;
  }
  .qt-task strong {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: 14.5px;
    font-weight: 655;
    line-height: 1.4;
    letter-spacing: -0.006em;
  }
  .complete strong {
    text-decoration: line-through;
    color: var(--color-text-muted);
  }
  .qt-meta {
    --meta-gap: 12px;
    gap: 4px var(--meta-gap);
    margin-top: 5px;
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .qt-meta > span,
  .qt-progress {
    display: flex;
    align-items: center;
  }
  .qt-meta > span:not(.qt-owner) {
    flex: none;
    gap: 5px;
  }
  .qt-owner {
    min-width: 0;
  }
  .qt-meta .late {
    color: var(--color-danger);
  }
  .qt-meta .qt-progress {
    max-width: 0;
    flex: none;
    overflow: hidden;
    opacity: 0;
    color: var(--color-text);
  }
  .qt-progress::before {
    content: '';
    width: 1px;
    height: 11px;
    flex: none;
    margin-inline: var(--meta-gap);
    background: var(--color-border);
  }
  .active .qt-progress {
    max-width: 7em;
    opacity: 1;
  }
  .qt-state {
    flex: none;
    display: grid;
    place-items: center;
    width: 65px;
    min-height: 46px;
    border-radius: var(--radius-btn);
    color: var(--color-text-muted);
  }
  .qt-state span {
    display: grid;
    place-items: center;
    min-width: 57px;
    min-height: 33px;
    padding: 2px 6px;
    border-radius: 20px;
    font: 665 12px/1.26 var(--font-sans);
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  .active .qt-state span {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  .qt-panel .qt-close {
    background: var(--color-bg-2);
    display: grid;
    place-items: center;
    min-height: 44px;
    min-width: 44px;
    border-radius: 50%;
    border: 0;
    color: var(--color-text);
  }
  .qt-visibility {
    margin: 8px 0 0;
    font: 540 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .qt-outcome {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin: 5px var(--pad) 8px;
    background: var(--color-bg-2);
    color: var(--color-text);
    border-radius: 18px;
    padding: 7px 8px 7px 13px;
    font: 550 13px/1.35 var(--font-sans);
  }
  .qt-outcome div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .qt-outcome strong,
  .qt-outcome span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .qt-outcome.failed strong,
  .qt-outcome:has(a, button:not(.dismiss)) span {
    white-space: normal;
  }
  .qt-outcome.failed strong {
    color: var(--color-danger);
  }
  .qt-outcome span {
    color: var(--color-text-muted);
  }
  .qt-outcome a,
  .qt-outcome button {
    border-radius: 24px;
    padding: 6px 12px;
    min-height: 44px;
    min-width: 44px;
    display: grid;
    place-content: center;
    background: var(--color-text);
    color: var(--color-bg-1);
    flex: none;
    font-weight: 650;
  }
  .qt-outcome button.dismiss {
    background: var(--surface);
    color: var(--color-text);
  }
  .qt-panel
    :is(
      .qt-detail,
      .qt-submit:enabled,
      .qt-footer a,
      .qt-expand,
      .qt-choices button,
      .qt-close
    ):global([data-crm-press]),
  .qt-outcome :is(a, button):global([data-crm-press]) {
    color: var(--action-ink);
    background: var(--action-pressed);
  }
  .qt-done:global([data-crm-press]) span {
    background: var(--brand-faint);
    border-color: var(--brand-text);
  }
  .qt-done:global([data-crm-press]) span:empty::after {
    content: '';
    border-radius: 50%;
    width: 9px;
    height: 9px;
    background: var(--brand-text);
  }
  .qt-panel .qt-tabs button:focus-visible {
    outline-offset: 1px;
  }
  .qt-panel .qt-scopes:has(button:global([data-crm-press])) {
    box-shadow: 0 0 0 2px var(--brand-focus);
  }
  .qt-panel .qt-state:global([data-crm-press]) span {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  .qt-panel .qt-task:global([data-crm-press]) {
    color: var(--brand-text);
  }
  .qt-footer {
    justify-content: space-between;
    padding: 8px calc(var(--pad) - 8px);
    border-top: 1px solid var(--line);
    background: var(--surface);
  }
  .qt-footer a:last-child {
    color: var(--color-text);
  }
  @media (hover: hover) {
    .qt-detail:hover,
    .qt-choices button:hover,
    .qt-footer a:hover,
    .qt-expand:hover {
      background: var(--color-bg-3);
      color: var(--color-text);
    }
    .qt-row:not(.open):hover {
      background: color-mix(in srgb, var(--face) 96%, var(--color-text));
    }
    .qt-row .swipe-tray a:hover {
      background: color-mix(in srgb, var(--color-text) 7%, var(--color-bg-3));
    }
    .qt-row .swipe-tray button:hover {
      background: color-mix(in srgb, currentColor 18%, var(--face));
    }
    .qt-state:hover span {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
    .qt-submit:enabled:hover {
      background: var(--action-hover);
    }
    .qt-done:hover span {
      border-color: var(--color-success);
    }
  }
  .is-mobile .qt-header {
    padding-top: 16px;
  }
  .is-mobile .qt-footer {
    padding-bottom: max(8px, env(safe-area-inset-bottom));
  }

  @media (max-width: 380px) {
    .qt-detail {
      padding-inline: 5px;
      gap: 4px;
    }
    .qt-detail,
    .qt-choices button {
      font-size: 12px;
    }
    .qt-tabs {
      gap: 8px;
    }
  }
  .qt-panel {
    container-type: size;
  }
  @container (width < 400px) {
    .qt-meta {
      --meta-gap: 9px;
    }
  }
  @container (width < 380px) {
    /* Keep the same line breaks before and after starting a task. */
    .qt-meta.detailed {
      flex-wrap: wrap;
    }
    .qt-meta.detailed .qt-owner {
      order: 1;
      flex-basis: 100%;
    }
  }
  @container (width < 345px) {
    .qt-task {
      padding-block: 13px;
    }
    .qt-done {
      height: 46px;
    }
    .qt-meta {
      --meta-gap: 7px;
    }
  }
  @container (height < 510px) {
    .qt-header h3 {
      font-size: 18px;
    }
    .qt-outcome {
      padding-block: 3px;
    }
    .qt-footer {
      display: flex;
    }
    .qt-queue {
      flex: none;
      overflow: visible;
    }
    .qt-header {
      padding-block: 4px;
    }
    .qt-footer {
      padding-block: 3px;
    }
  }
  @container (height < 350px) {
    .qt-footer {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .qt-submit,
    .qt-detail,
    .qt-choices button,
    .qt-state span,
    .qt-done span,
    .qt-tabs button,
    .qt-footer a {
      transition:
        transform 190ms var(--ease-brand),
        opacity 150ms,
        color 160ms,
        background-color 160ms,
        border-color 160ms,
        box-shadow 160ms;
    }
    .qt-drawer {
      transition:
        grid-template-rows 205ms var(--ease-brand),
        opacity 150ms 35ms;
    }
    .qt-drawer[inert] {
      transition-delay: 0ms;
    }
    .qt-row {
      transition: background-color 185ms ease;
    }
    .qt-progress {
      transition:
        max-width 210ms var(--ease-brand),
        opacity 120ms ease;
    }
    .active .qt-progress {
      transition-delay: 0ms, 75ms;
    }
    .qt-panel :global(.qt-spinner) {
      animation: task-busy 850ms linear infinite;
    }
    @keyframes task-busy {
      to {
        rotate: 1turn;
      }
    }
    .qt-row.complete .qt-done :global(svg) {
      stroke-dasharray: 24;
      animation: task-done 220ms var(--ease-brand);
    }
    @keyframes task-done {
      from {
        stroke-dashoffset: 24;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
    .qt-row .swipe-tray :is(button, a) {
      transition: background-color 160ms ease;
    }
    .qt-queue ul {
      transition: opacity 160ms ease;
    }
    .qt-task strong {
      transition: color 190ms;
    }
    .qt-scopes::before {
      transition: transform 290ms cubic-bezier(0.22, 0.75, 0.2, 1);
    }
    .qt-submit:enabled:global([data-crm-press]),
    .qt-state:global([data-crm-press]) span,
    .qt-done:global([data-crm-press]) span {
      transform: scale(0.94);
    }
  }
</style>
