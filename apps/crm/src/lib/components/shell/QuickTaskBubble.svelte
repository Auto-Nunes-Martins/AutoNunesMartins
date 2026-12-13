<script lang="ts">
  import { sessionFetch } from '$lib/auth/session';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath, crmRoute } from '$lib/paths';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import { panelTiming, panelTransition } from './panelTransition';
  import { swipeReveal } from './swipeReveal';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { page } from '$app/stores';
  import { invalidateAll } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import { taskSavedToast } from '$lib/components/task/taskSavedToast';
  import { ArrowUp, ArrowUpRight, CalendarDays, Check, ChevronDown, Clock3, Flag, ListChecks, Pencil, Plus, UserRound, X } from 'lucide-svelte';
  import { mobileDrawer } from '$lib/stores/sidebar';
  import { quickTask } from '$lib/stores/quickTask';
  import { formatDate } from '$lib/utils/format';
  import type { TaskAssignee, TaskDto } from '$lib/server/tasks';
  import type { Priority } from '@anm/types';
  import { TASK_PRIORITIES as PRIORITIES, taskPriority } from '$lib/components/task/presentation';
  import { reducedMotion } from '$lib/stores/reducedMotion';

  type DueChoice = 'none' | 'today' | 'tomorrow' | 'week' | 'custom';
  const DUE_PRESETS: { value: Exclude<DueChoice, 'custom'>; label: string }[] = [
    { value: 'none', label: 'Sem data' },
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

  function toISODate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function resolveDue(choice: DueChoice, custom: string): string | undefined {
    if (choice === 'none') return undefined;
    if (choice === 'custom') return custom || undefined;
    const d = new Date();
    if (choice === 'tomorrow') d.setDate(d.getDate() + 1);
    if (choice === 'week') d.setDate(d.getDate() + 7);
    return toISODate(d);
  }
  function isOverdue(task: TaskDto): boolean {
    return !!task.dueDate && task.dueDate.slice(0, 10) < toISODate(new Date());
  }
  function shortName(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0] ?? '';
    return `${parts[0]} ${parts.at(-1)?.[0] ?? ''}.`;
  }

  // ─── Component state ───────────────────────────────────────────────────────
  // isOpen is driven by the shared store so the mobile bottom-nav "+"
  // affordance can also open the panel without coupling components.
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
  let dateReset = $state(0);
  let assigneeChoice = $state<string>('');

  const currentUserId = $derived(
    ($page.data as { currentUser?: { id?: string } | null })?.currentUser?.id ?? '',
  );

  type Detail = 'due' | 'priority' | 'assignee';
  let detail = $state<Detail | null>(null);
  const dueLabel = $derived(dueChoice === 'custom'
    ? (customDate ? formatDate(customDate) : 'Data inválida')
    : DUE_PRESETS.find(d => d.value === dueChoice)?.label ?? 'Data');
  const assignedTo = $derived(!assigneeChoice ? 'Geral' : assigneeChoice === currentUserId
    ? 'Para mim' : shortName(users.find(u => u.id === assigneeChoice)?.name ?? 'Equipa'));
  let scope = $state<Scope>('all');
  let loadedScope = $state<Scope>();
  let pending = $state<Record<string, TaskDto['status']>>({});
  let openTask = $state('');
  let queue = $state<HTMLDivElement>();

  function showDetail(next: Detail) {
    detail = detail === next ? null : next;
  }

  // Element refs
  let panelEl = $state<HTMLDivElement | null>(null);
  let bubbleEl = $state<HTMLButtonElement | null>(null);
  let titleInput = $state<HTMLInputElement | null>(null);
  let opener: HTMLElement | null = null;
  let keyboardInset = $state(0);
  let dragPanelHeight = 620;

  // Only the mobile header supports dragging. The desktop launcher is a button.
  let dragDelta = $state(0);
  let isDragging = $state(false);
  let dragStartY: number | null = null;

  // ─── Derived state ─────────────────────────────────────────────────────────
  const mobileClipPct = $derived(isOpen ? Math.min(100, dragDelta / dragPanelHeight * 100) : 100);

  $effect(() => {
    const id = currentUserId;
    untrack(() => {
      assigneeChoice = id;
    });
  });

  $effect(() => {
    const filter = scope;
    openTask = '';
    if (isOpen && shouldRender) untrack(() => void load(filter));
    return () => loadController?.abort();
  });

  // ─── Visibility rules ──────────────────────────────────────────────────────
  const hiddenOnRoute = $derived.by(() => {
    const path = crmRoute($page.url.pathname);
    return path === '/tarefas/nova' || /^\/tarefas\/[^/]+\/editar$/.test(path);
  });
  const hiddenForDrawer = $derived($mobileDrawer);
  const shouldRender = $derived(!hiddenOnRoute && !hiddenForDrawer);

  // ─── Network ───────────────────────────────────────────────────────────────
  async function load(currentScope: Scope = scope) {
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
      const list = (data.items ?? []).filter(task => task.status !== 'DONE');
      const PR: Record<Priority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      list.sort((a, b) => {
        const ao = isOverdue(a) ? 0 : 1;
        const bo = isOverdue(b) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        const pa = PR[a.priority] ?? 99;
        const pb = PR[b.priority] ?? 99;
        if (pa !== pb) return pa - pb;
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.POSITIVE_INFINITY;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.POSITIVE_INFINITY;
        return da - db;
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
    if (usersLoaded) return;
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
  // (bubble click, bottom-nav "+", drag-snap, Escape, etc.).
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
    if (restore)
      void tick().then(() => (isMobile ? opener : bubbleEl)?.focus({ preventScroll: true }));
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
      toast.error('Complete a data ou selecione «Sem data».');
      return;
    }
    creating = true;
    try {
      const body: Record<string, unknown> = {
        title: t,
        priority,
        status: 'TODO',
      };
      const dueISO = resolveDue(dueChoice, customDate);
      if (dueISO) body.dueDate = dueISO;
      if (assigneeChoice) body.assigneeId = assigneeChoice;
      const res = await sessionFetch(crmPath('/api/tasks'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error ?? `HTTP ${res.status}`);
      }
      const delegated = assigneeChoice && assigneeChoice !== currentUserId;
      if (delegated) {
        // Another user's personal queue isn't visible on this board.
        toast.success('Tarefa atribuída a ' + assignedTo, { description: t });
      } else {
        taskSavedToast('Tarefa criada.', { description: t });
      }
      title = '';
      customDate = '';
      dateReset++;
      dueChoice = 'none';
      priority = 'MEDIUM';
      detail = null;
      if (isOpen && !delegated) {
        if (queue) queue.scrollTop = 0;
        const outsideFilter = scope === 'general' ? !!assigneeChoice
          : scope === 'mine' && assigneeChoice !== currentUserId;
        if (outsideFilter) scope = 'all';
        else void load();
      }
      assigneeChoice = currentUserId;
      void invalidateAll().catch(() =>
        toast.message('Tarefa criada. Atualize o quadro para ver os dados mais recentes.'),
      );
    } catch (err) {
      toast.error(`Falha ao criar: ${(err as Error).message}`);
    } finally {
      creating = false;
      await tick();
      if (isOpen && !isMobile && !title) titleInput?.focus({ preventScroll: true });
    }
  }

  async function setStatus(task: TaskDto, status: TaskDto['status']) {
    if (pending[task.id]) return;
    pending[task.id] = status;
    const wasFocused = document.activeElement;
    try {
      const res = await sessionFetch(crmPath(`/tarefas/${task.id}/status`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        if (res.status >= 500) throw new Error();
        toast.error('A alteração foi recusada. Verifique a tarefa e tente novamente.');
        return;
      }
      const result = await res.json().catch(() => null);
      if (status === 'DONE') {
        const row = wasFocused instanceof Element ? wasFocused.closest('.qt-row') : null;
        if (row && document.activeElement === wasFocused) {
          const neighbour = row.nextElementSibling ?? row.previousElementSibling;
          const fallback = isMobile ? panelEl : titleInput;
          (neighbour?.querySelector<HTMLButtonElement>('.qt-done') ?? fallback)?.focus({ preventScroll: true });
        }
        if (openTask === task.id) openTask = '';
        items = items.filter(t => t.id !== task.id);
      } else {
        items = items.map(t => t.id === task.id ? { ...t, status } : t);
      }
      const message = { DONE: 'Tarefa concluída.', IN_PROGRESS: 'Tarefa em curso.', TODO: 'Tarefa a fazer.' };
      taskSavedToast(message[status], {
        description: task.title,
        cleanupDate: result?.nextCleanupDate,
        nextOccurrenceDate: result?.nextOccurrenceDate,
      });
      void invalidateAll().catch(() =>
        toast.message('Estado guardado. Atualize o quadro para ver os dados mais recentes.'),
      );
    } catch {
      toast.message('Não foi possível confirmar a alteração. A atualizar a lista de tarefas.');
    } finally {
      delete pending[task.id];
      // Supersede any request started before the write, including a change of filter.
      if (isOpen && shouldRender) void load();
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
    if (!isOpen) return;
    // A status update can remove the clicked row before this listener runs.
    // The original event path still identifies the click as inside the panel.
    const path = e.composedPath();
    if (
      (panelEl && path.includes(panelEl)) ||
      (bubbleEl && path.includes(bubbleEl)) ||
      path.some(node => node instanceof Element && node.matches('.crm-simple-options')) ||
      isOwnedDatePopup(e.target)
    )
      return;
    close();
  }

  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || isOwnedDatePopup(e.target)) return;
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
        : 'opacity ' + panelTiming + ', visibility ' + panelTiming};"
    ></button>
  {/if}

  {#if !isMobile}
    <!--
      Floating bubble: desktop entry-point only. On mobile the user opens
      the panel from the "+" affordance on the Tarefas item in the bottom
      navigation, so a separate floating bubble would be a redundant tap
      target competing with the nav bar.
    -->
    <button
      bind:this={bubbleEl}
      type="button"
      onclick={() => quickTask.toggle()}
      class="qt-bubble {isOpen ? 'is-open' : ''}"
      aria-label="Tarefas rápidas"
      aria-expanded={isOpen}
      aria-haspopup="dialog"
    >
      <span class="qt-hint" aria-hidden="true">Tarefas rápidas</span>
      <span class="qt-glyph" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="m2.8 7.3 2 2 3.8-4.1M12 7.4h9M12 16.6h7" />
          <circle class="qt-dot" cx="5.6" cy="16.6" r="2" />
          <path class="qt-tick" d="m2.8 16.4 2 2 3.8-4.1" />
        </svg>
      </span>
      <span class="qt-dismiss" aria-hidden="true"><ChevronDown size={23} /></span>
    </button>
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
      <h3>Tarefas</h3>
      <button type="button" class="qt-close crm-panel-close" onclick={close} aria-label="Fechar">
        <X size={17} />
      </button>
    </header>

    <div class="qt-workspace">
      <form class="qt-add" novalidate onsubmit={handleSubmit}>
        <div class="qt-entry">
          <input bind:this={titleInput} bind:value={title} type="text" aria-label="Título da nova tarefa"
            maxlength="160" placeholder="O que precisa de ser feito?" class="qt-input" readonly={creating} />
          <button type="submit" class="qt-submit" disabled={creating || !title.trim()}
            aria-label="Criar tarefa" title="Criar tarefa">
            {#if creating}…{:else}<ArrowUp size={19} strokeWidth={2.2} />{/if}
          </button>
        </div>
        <div class="qt-options" inert={creating}>
          <button type="button" class="qt-detail" aria-expanded={detail === 'due'}
            aria-label={'Prazo: ' + dueLabel} onclick={() => showDetail('due')}>
            <CalendarDays size={15} /><span>{dueLabel}</span>
          </button>
          <button type="button" class="qt-detail" aria-expanded={detail === 'priority'}
            aria-label={'Prioridade: ' + taskPriority(priority).label} onclick={() => showDetail('priority')}>
            <Flag size={14} color={priority === 'MEDIUM' ? 'currentColor' : taskPriority(priority).color} />
            <span>{taskPriority(priority).label}</span>
          </button>
          <button type="button" class="qt-detail" aria-expanded={detail === 'assignee'}
            aria-label={'Responsável: ' + assignedTo} onclick={() => showDetail('assignee')}>
            <UserRound size={15} /><span>{assignedTo}</span>
          </button>
        </div>
        <div class="qt-drawer" inert={creating || detail !== 'due'}>
          <div>
            <div class="qt-settings">
              <div class="qt-choices" role="group" aria-label="Prazo">
                {#each DUE_PRESETS as d (d.value)}
                  <button type="button" aria-pressed={dueChoice === d.value}
                    onclick={() => { dueChoice = d.value; customDate = ''; dateReset++; }}>{d.label}</button>
                {/each}
              </div>
              <div class="qt-date-wrap" class:is-active={dueChoice === 'custom'}>
                {#key dateReset}
                  <DateInput bind:value={customDate}
                    oninput={event => { dueChoice = event.currentTarget.value ? 'custom' : 'none'; }}
                    class="qt-date-input" aria-label="Data personalizada" />
                {/key}
              </div>
            </div>
          </div>
        </div>
        <div class="qt-drawer" inert={creating || detail !== 'priority'}>
          <div>
            <div class="qt-settings">
              <div class="qt-choices" role="group" aria-label="Prioridade">
                {#each PRIORITIES as p (p.value)}
                  <button type="button" aria-pressed={priority === p.value}
                    onclick={() => (priority = p.value)}>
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
                {#each users.filter(u => u.id !== currentUserId) as u (u.id)}
                  <option value={u.id}>{u.name}</option>
                {/each}
              </select>
            </div>
          </div>
        </div>
      </form>

      <div class="qt-tabs" role="group" aria-label="Filtrar tarefas">
        <div class="qt-scopes" style:--index={SCOPES.findIndex(item => item.value === scope)}>
          {#each SCOPES as filter (filter.value)}
            <button type="button" aria-pressed={scope === filter.value}
              onclick={() => (scope = filter.value)}>{filter.label}</button>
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
            <ListChecks size={25} strokeWidth={1.6} />
            <strong>Sem tarefas em aberto</strong>
            <span>{scope === 'all' ? 'Escreva acima para criar a primeira.' : 'Não há tarefas pendentes neste filtro.'}</span>
          </div>
        {:else}
          <ul aria-label="Tarefas em aberto" inert={loadedScope !== scope}>
            {#each items as task (task.id)}
              {@const status = pending[task.id] ?? task.status}
              {@const active = status === 'IN_PROGRESS' || (status === 'DONE' && task.status === 'IN_PROGRESS')}
              {@const person = task.assigneeId === currentUserId && currentUserId
                ? 'Para mim' : task.assignee ? shortName(task.assignee.name) : 'Geral'}
              {@const open = openTask === task.id}
              {@const overdue = isOverdue(task)}
              {@const href = crmPath('/tarefas/' + task.id + '/editar')}
              <li class="qt-row swipe-row" class:active class:open class:complete={status === 'DONE'}
                use:swipeReveal={{ open, disabled: !!pending[task.id], toggle: (show) => openTask = show ? task.id : '' }}
                aria-busy={!!pending[task.id]}
                in:slide={{ duration: $reducedMotion ? 0 : 240, easing: cubicOut }}
                out:slide={{ duration: $reducedMotion ? 0 : 220, delay: $reducedMotion || status !== 'DONE' ? 0 : 150, easing: cubicOut }}>
                <div class="swipe-front">
                  <div class="qt-content" inert={open} aria-hidden={open}>
                    <button type="button" class="qt-done" aria-disabled={!!pending[task.id]}
                      title="Concluir tarefa" aria-label={'Concluir: ' + task.title}
                      onclick={() => setStatus(task, 'DONE')}>
                      <span><Check size={13} strokeWidth={2.5} aria-hidden="true" /></span>
                    </button>
                    <a class="qt-task swipe-copy" {href} onclick={close} draggable="false" title={task.title}
                      data-swipe-return>
                      <strong>{task.title}</strong>
                      <span class="qt-meta" class:detailed={!!task.dueDate && task.priority !== 'MEDIUM'}>
                        {#if task.dueDate}
                          <span class:late={overdue} title={formatDate(task.dueDate)}>
                            <Clock3 size={13} strokeWidth={1.7} aria-hidden="true" />
                            {overdue ? 'Em atraso' : dueText(task.dueDate)}
                          </span>
                        {/if}
                        <span class="qt-owner">
                          <span class="qt-person" title={task.assignee?.name}>{person}</span>
                          <span class="qt-progress" aria-hidden={!active}>Em curso</span>
                        </span>
                        {#if task.priority !== 'MEDIUM'}
                          {@const level = taskPriority(task.priority)}
                          <span class="qt-priority" title={'Prioridade ' + level.label.toLowerCase()}>
                            <Flag size={13} color={level.color} strokeWidth={1.8} aria-hidden="true" />
                            <span>{level.label}</span>
                          </span>
                        {/if}
                      </span>
                    </a>
                    <button type="button" class="qt-state swipe-copy swipe-fade" aria-disabled={!!pending[task.id]}
                      title={active ? 'Em curso · Voltar a fazer' : 'Iniciar tarefa'}
                      aria-pressed={active}
                      aria-label={(active ? 'Voltar a fazer: ' : 'Iniciar: ') + task.title}
                      onclick={() => setStatus(task, active ? 'TODO' : 'IN_PROGRESS')}>
                      <span aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round">
                          <path class="qt-start" stroke-width="1.7" d="M6 4.7a.7.7 0 0 1 1.04-.6l12 7.3a.7.7 0 0 1 0 1.2l-12 7.3A.7.7 0 0 1 6 19.3Z" />
                          <path class="qt-running" stroke-width="2.6" d="M8 5v14M16 5v14" />
                        </svg>
                      </span>
                    </button>
                  </div>
                  {#if open}
                    <button type="button" class="qt-fold" aria-label={'Fechar ações de ' + task.title}
                      onclick={() => openTask = ''}></button>
                  {/if}
                </div>
                <div class="swipe-tray" inert={!open} aria-hidden={!open}>
                  <a {href} draggable="false" onclick={close} title="Editar tarefa" aria-label={'Editar: ' + task.title}>
                    <Pencil size={17} aria-hidden="true" />
                  </a>
                  <button type="button" title="Concluir tarefa" aria-disabled={!!pending[task.id]} aria-label={'Concluir: ' + task.title}
                    onclick={() => setStatus(task, 'DONE')}>
                    <Check size={19} aria-hidden="true" />
                  </button>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>
    <footer class="qt-footer">
      <a href={crmPath('/tarefas/nova')} onclick={close}>
        <Plus size={15} />Criar com detalhes
      </a>
      <a href={crmPath('/tarefas')} onclick={close}>
        Abrir quadro<ArrowUpRight size={15} />
      </a>
    </footer>
  {/snippet}

  {#if isMobile}
    <!--
      Keep the mobile sheet mounted for its slide and drag. A closed sheet
      stays hidden even when the search keyboard changes the visual viewport.
    -->
    <div
      bind:this={panelEl}
      class="qt-panel panel-surface is-mobile"
      class:is-fully-closed={!isOpen && !isDragging}
      role="dialog"
      aria-label="Tarefas rápidas"
      aria-modal="true"
      tabindex="-1"
      aria-hidden={!isOpen && !isDragging}
      inert={!isOpen}
      style:--qt-keyboard-inset={`${isOpen ? keyboardInset : 0}px`}
      style:opacity={1 - mobileClipPct / 100}
      style="transform: translateY({isDragging ? mobileClipPct + '%' : isOpen ? '0px' : '16px'}); transition: {isDragging
        ? 'none'
        : 'transform ' + panelTiming + ', opacity ' + panelTiming + ', visibility ' + panelTiming};"
    >
      {@render panelBody()}
    </div>
  {:else if isOpen}
    <div
      bind:this={panelEl}
      class="qt-panel panel-surface"
      role="dialog"
      aria-label="Tarefas rápidas"
      transition:panelTransition={{ fromBottom: true }}
    >
      {@render panelBody()}
    </div>
  {/if}
{/if}

<style>
  .qt-bubble {
    position: fixed;
    bottom: 24px;
    right: 28px;
    z-index: 30;
    width: 52px;
    height: 52px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid var(--color-border);
    color: var(--color-text);
    background: linear-gradient(155deg, var(--color-bg-3), var(--color-bg-2));
    box-shadow: inset 0 1px 0 #ffffff0f, 0 3px 6px #0001, 0 8px 22px #0003;
    cursor: pointer;
  }
  .qt-bubble:is(:hover, :focus-visible, .is-open) {
    border-color: var(--color-border-strong);
    box-shadow: inset 0 1px 0 #ffffff16, 0 4px 10px #0002, 0 10px 24px #0004;
  }
  .qt-bubble span { grid-area: 1 / 1; pointer-events: none; }
  .qt-hint {
    position: absolute;
    right: calc(100% + 10px);
    padding: 8px 11px;
    background: var(--color-bg-2);
    border-radius: 7px;
    border: 1px solid var(--color-border);
    box-shadow: 0 3px 12px #0002;
    font: 500 12.5px/1.35 var(--font-sans);
    white-space: nowrap;
    opacity: 0;
    transform: translateX(5px);
  }
  .qt-tick { stroke-dasharray: 10; stroke-dashoffset: 10; opacity: 0; }
  .qt-bubble:not(.is-open):is(:hover, :focus-visible) :is(.qt-hint, .qt-tick) {
    opacity: 1;
    transform: none;
    stroke-dashoffset: 0;
  }
  .qt-bubble:is(:hover, :focus-visible) .qt-dot { opacity: 0; }
  .qt-dismiss, .is-open .qt-glyph { opacity: 0; transform: translateY(4px) scale(.9); }
  .is-open .qt-glyph { transform: translateY(-4px) scale(.9); }
  .is-open .qt-dismiss { transform: none; opacity: 1; }
  .qt-backdrop { position: fixed; inset: 0; z-index: 45; background: #000; }
  .is-fully-closed { visibility: hidden; pointer-events: none; }
  .qt-panel {
    --pad: 18px;
    --line: color-mix(in srgb, var(--color-border) 72%, transparent);
    --surface: var(--color-bg-elevated);
    --tint: color-mix(in srgb, var(--color-bg-2) 55%, var(--surface));
    position: fixed;
    z-index: 50;
    right: 28px;
    bottom: 88px;
    display: flex;
    flex-direction: column;
    width: min(416px, calc(100vw - 56px));
    height: min(560px, calc(100dvh - 106px));
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--color-border-strong);
    border-radius: 15px;
    background: var(--surface);
    color: var(--color-text);
    box-shadow: 0 14px 50px #0003, 0 3px 12px #0001;
    font: 450 13px/1.4 var(--font-sans);
    text-align: left;
  }
  .qt-panel.is-mobile {
    --pad: clamp(12px, 4vw, 20px);
    inset-inline: 0;
    bottom: var(--qt-keyboard-inset, 0px);
    height: min(620px, calc(100dvh - var(--qt-keyboard-inset, 0px) - 18px));
    width: 100%;
    border-radius: 18px 18px 0 0;
    border-width: 1px 0 0;
    outline: none;
  }
  .qt-panel button { cursor: pointer; }
  .qt-panel button:disabled, .qt-panel button[aria-disabled=true] { cursor: default; }
  .qt-panel :is(button, a):focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: -2px;
  }
  .qt-header, .qt-footer, .qt-options, .qt-tabs, .qt-meta, .qt-content {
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
    font: 630 19px/1.3 var(--font-display);
    letter-spacing: -.025em;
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
  .qt-entry { position: relative; }
  .qt-entry .qt-input, .qt-assignee {
    background: var(--color-control, var(--color-bg-0));
    border: 1px solid var(--crm-field-edge);
    border-radius: var(--crm-field-radius);
    width: 100%;
    height: 46px;
    padding-inline: 12px 48px;
    color: var(--color-text);
    font-size: var(--crm-field-text-size);
    outline: none;
  }
  .qt-input::placeholder { color: var(--color-text-faint); }
  .qt-entry .qt-input:focus, .qt-assignee:focus {
    border-color: var(--crm-field-hover);
    box-shadow: var(--crm-field-ring);
  }
  .qt-submit {
    position: absolute;
    inset: 6px 6px 6px auto;
    display: grid;
    place-items: center;
    width: 34px;
    border-radius: 6px;
    background: var(--color-text);
    color: var(--surface);
  }
  .qt-submit:disabled { background: var(--color-bg-2); color: var(--color-text-muted); }
  .qt-options { gap: 4px; margin: 8px -6px 0; }
  .qt-detail, .qt-choices button, .qt-tabs button, .qt-empty button, .qt-footer a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 8px;
    min-height: 32px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 520;
    color: var(--color-text-muted);
  }
  .qt-detail { min-width: 0; }
  .qt-detail :global(svg) { flex-shrink: 0; }
  .qt-detail span, .qt-meta .qt-person {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .qt-detail[aria-expanded=true], .qt-choices button[aria-pressed=true], .qt-empty button {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .qt-drawer { display: grid; grid-template-rows: 1fr; }
  .qt-drawer[inert] { grid-template-rows: 0fr; opacity: 0; }
  .qt-drawer > div { min-height: 0; overflow: hidden; }
  .qt-settings { padding: 8px 0 3px; }
  .qt-choices {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;
  }
  .qt-choices button { padding: 0; gap: 4px; }
  .qt-choices i { width: 5px; height: 5px; border-radius: 50%; }
  .qt-date-wrap { margin-top: 8px; }
  .qt-date-wrap :global(.qt-date-input) { width: 100%; }
  .qt-date-wrap.is-active :global(.qt-date-input) { border-color: var(--crm-field-hover); }
  .qt-tabs {
    flex: none;
    padding: 12px var(--pad) 8px;
    gap: 10px;
    background: var(--queue);
  }
  .qt-workspace {
    --queue: color-mix(in srgb, var(--color-bg-0) 95%, var(--color-text));
  }
  :global([data-theme='light']) .qt-workspace { --queue: var(--surface); }
  .qt-scopes {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: repeat(3,minmax(0,1fr));
    width: min(212px, 71%);
    padding: 2px;
    background: var(--color-bg-2);
    border-radius: 9px;
  }
  .qt-tabs button {
    font-weight: 560;
    min-height: 31px;
    padding-inline: 0;
  }
  /* The row and its action supply their own hover feedback. */
  .qt-row button, .qt-tabs button { box-shadow: none; }
  .qt-tabs button[aria-pressed=true], .qt-tabs button:hover { color: var(--color-text); }
  .qt-scopes::before {
    content: '';
    position: absolute;
    inset: 2px auto 2px 2px;
    width: calc((100% - 4px) / 3);
    z-index: -1;
    border-radius: 7px;
    background: color-mix(in srgb, var(--color-text) 10%, var(--color-bg-2));
    box-shadow: inset 0 0 0 1px var(--line), 0 1px 3px #0001;
    transform: translateX(calc(var(--index) * 100%));
  }
  .qt-count { margin-left: auto; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--color-text-muted); }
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
  .qt-empty strong { font-weight: 580; font-size: 14px; color: var(--color-text); margin-top: 4px; }
  .qt-queue ul {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .qt-queue ul[inert] { opacity: .58; }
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
  .qt-row .swipe-front { background: inherit; }
  .qt-content { padding-right: calc(var(--pad) - 12px); }
  .qt-fold { position: absolute; inset: 0; width: 100%; }
  .qt-row .swipe-tray a { color: var(--color-text); background: var(--color-bg-3); }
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
    width: 17px;
    height: 17px;
    border: 1px solid color-mix(in srgb, var(--color-text-muted) 65%, transparent);
    color: var(--color-success);
    border-radius: var(--radius-btn);
  }
  .qt-done :global(svg) { opacity: 0; stroke-dasharray: 24; stroke-dashoffset: 24; }
  .qt-row.complete .qt-done span {
    background: var(--color-success);
    border-color: var(--color-success);
    color: var(--surface);
  }
  .complete .qt-done :global(svg), .qt-done:focus-visible :global(svg) { opacity: 1; stroke-dashoffset: 0; }
  .qt-task {
    position: relative;
    flex: 1;
    min-width: 0;
    padding: 16px 6px 16px 0;
    border-radius: 5px;
    color: var(--color-text);
  }
  .qt-panel .qt-task:focus-visible { outline: none; }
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
    font-size: 14px;
    font-weight: 560;
    line-height: 1.42;
    letter-spacing: -.013em;
  }
  .complete strong { text-decoration: line-through; color: var(--color-text-muted); }
  .qt-meta {
    --meta-gap: 12px;
    gap: 4px var(--meta-gap);
    margin-top: 5px;
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .qt-meta > span, .qt-progress { display: flex; align-items: center; }
  .qt-meta > span:not(.qt-owner) { flex: none; gap: 5px; }
  .qt-owner { min-width: 0; }
  .qt-meta .late { color: var(--color-danger); }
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
  .active .qt-progress { max-width: 7em; opacity: 1; }
  .qt-state {
    flex: none;
    display: grid;
    place-items: center;
    width: 48px;
    min-height: 46px;
    border-radius: var(--radius-btn);
    color: var(--color-text-muted);
  }
  .qt-state span {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: inherit;
  }
  .active .qt-state span { color: var(--color-text); }
  .qt-row:not(.active) .qt-running, .active .qt-start { opacity: 0; }
  .qt-footer {
    justify-content: space-between;
    padding: 8px calc(var(--pad) - 8px);
    border-top: 1px solid var(--line);
    background: var(--surface);
  }
  .qt-footer a:last-child { color: var(--color-text); }
  @media (hover: hover) {
    .qt-detail:hover, .qt-choices button:hover, .qt-footer a:hover {
      background: var(--color-bg-3);
      color: var(--color-text);
    }
    .qt-row:not(.open):hover {
      background: color-mix(in srgb, var(--face) 96%, var(--color-text));
    }
    .qt-row .swipe-tray a:hover { background: color-mix(in srgb, var(--color-text) 7%, var(--color-bg-3)); }
    .qt-row .swipe-tray button:hover { background: color-mix(in srgb, currentColor 18%, var(--face)); }
    .qt-state:hover span { color: var(--color-text); background: var(--color-interaction-hover); }
    .qt-done:hover :global(svg) { opacity: 1; stroke-dashoffset: 0; }
    .qt-done:hover span { border-color: var(--color-success); }
  }
  .is-mobile .qt-header { padding-top: 16px; }
  .is-mobile .qt-footer { padding-bottom: max(8px, env(safe-area-inset-bottom)); }
  .is-mobile :is(.qt-detail, .qt-choices button, .qt-footer a) { min-height: 40px; }
  .is-mobile .qt-tabs button { min-height: 36px; }
  @media (max-width: 380px) {
    .qt-detail { padding-inline: 5px; gap: 4px; }
    .qt-detail, .qt-choices button { font-size: 12px; }
    .qt-tabs { gap: 8px; }
  }
  .qt-panel { container-type: size; }
  @container (width < 400px) {
    .qt-meta { --meta-gap: 9px; }
  }
  @container (width < 380px) {
    /* Keep the same line breaks before and after starting a task. */
    .qt-meta.detailed { flex-wrap: wrap; }
    .qt-meta.detailed .qt-owner { order: 1; flex-basis: 100%; }
  }
  @container (width < 345px) {
    .qt-task { padding-block: 13px; }
    .qt-done { height: 46px; }
    .qt-meta { --meta-gap: 7px; }
  }
  @container (height < 445px) {
    .qt-queue { flex: none; overflow: visible; }
    .qt-header { padding-block: 4px; }
    .qt-footer { padding-block: 3px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .qt-bubble, .qt-bubble span, .qt-submit, .qt-detail, .qt-choices button, .qt-state span,
    .qt-done span, .qt-tabs button, .qt-footer a {
      transition: transform 190ms var(--ease-brand), opacity 150ms, color 160ms, background-color 160ms,
        border-color 160ms, box-shadow 160ms;
    }
    .qt-drawer { transition: grid-template-rows 205ms var(--ease-brand), opacity 150ms 35ms; }
    .qt-drawer[inert] { transition-delay: 0ms; }
    .qt-row { transition: background-color 185ms ease; }
    .qt-progress { transition: max-width 210ms var(--ease-brand), opacity 120ms ease; }
    .active .qt-progress { transition-delay: 0ms, 75ms; }
    .qt-done :global(svg) { transition: opacity 120ms ease, stroke-dashoffset 240ms var(--ease-brand); }
    .qt-row .swipe-tray :is(button, a) { transition: background-color 160ms ease; }
    .qt-queue ul { transition: opacity 160ms ease; }
    .qt-task strong { transition: color 190ms; }
    .qt-scopes::before { transition: transform 290ms cubic-bezier(.22,.75,.2,1); }
    .qt-bubble .qt-hint { transition: opacity 140ms ease, transform 180ms var(--ease-brand); }
    .qt-bubble:not(.is-open):is(:hover, :focus-visible) .qt-hint { transition-delay: 320ms; }
    .qt-dot { transition: opacity 130ms; }
    .qt-tick { transition: opacity 120ms, stroke-dashoffset 235ms var(--ease-brand); }
    .qt-start, .qt-running {
      transform-origin: center;
      transition: opacity 130ms, transform 220ms var(--ease-brand);
    }
    .qt-row:not(.active) .qt-running, .qt-row.active .qt-start { transform: scale(.65); }
    .qt-bubble:active, .qt-submit:enabled:active, .qt-state:active span, .qt-done:active span {
      transform: scale(.94);
    }
  }
</style>
