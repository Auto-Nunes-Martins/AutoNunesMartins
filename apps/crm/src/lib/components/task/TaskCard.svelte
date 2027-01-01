<script lang="ts">
  import {
    CarFront,
    ArrowUpRight,
    Calendar,
    CalendarClock,
    GripVertical,
    Pencil,
    RotateCw,
    Trash2,
    UsersRound,
    X,
  } from 'lucide-svelte';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { formatDate } from '$lib/utils/format';
  import { agendaToday } from './agenda';
  import { taskPriority, TASK_STATUS_LABELS } from './presentation';
  import type { TaskDto } from '$lib/server/tasks';
  import type { Recurrence, TaskStatus } from '@anm/types';

  let {
    task,
    standby = false,
    timeline = false,
    today = agendaToday(),
    pending = false,
    disabled = false,
    movementDisabled = false,
    ondelete,
    onstatuschange,
  }: {
    task: TaskDto;
    standby?: boolean;
    timeline?: boolean;
    today?: string;
    pending?: boolean;
    disabled?: boolean;
    movementDisabled?: boolean;
    ondelete?: () => void;
    onstatuschange?: (status: TaskStatus) => void;
  } = $props();

  const priority = $derived(taskPriority(task.priority));
  const deleteLabel = $derived(standby ? 'Cancelar próxima ocorrência' : 'Eliminar tarefa');
  const recurrenceLabels: Record<Recurrence, string> = {
    NONE: '',
    WEEKLY: 'Semanal',
    MONTHLY: 'Mensal',
    ANNUAL: 'Anual',
  };
  const overdue = $derived(
    Boolean(task.dueDate && task.status !== 'DONE' && task.dueDate.slice(0, 10) < today),
  );

  // Native controls retain their own pointer and keyboard behavior inside the draggable wrapper.
  function preventDrag(node: HTMLElement) {
    const stop = (event: Event) => event.stopPropagation();
    node.addEventListener('mousedown', stop);
    node.addEventListener('touchstart', stop, { passive: true });
    node.addEventListener('keydown', stop);
    return {
      destroy() {
        node.removeEventListener('mousedown', stop);
        node.removeEventListener('touchstart', stop);
        node.removeEventListener('keydown', stop);
      },
    };
  }
</script>

<article
  class="task-card linked-row"
  class:timeline
  class:is-standby={standby}
  class:is-pending={pending}
  aria-busy={pending}
  use:linkedRow
  style:--task-priority={priority.color}
>
  <div class="subject">
    <h3>{task.title}</h3>
    {#if !standby && !timeline}
      <span class="grip-handle" data-row-action aria-hidden="true"><GripVertical size={17} /></span>
    {/if}
  </div>
  {#if task.description}<p class="description">{task.description}</p>{/if}
  <div class="card-meta">
    <span class="priority">
      <span class="sr-only">Prioridade </span>{priority.label}
    </span>
    {#if task.dueDate}
      <span class="due" class:overdue>
        {#if standby}<CalendarClock size={14} aria-hidden="true" />{:else}<Calendar
            size={14}
            aria-hidden="true"
          />{/if}
        {#if standby}<span>Agendada</span>{:else if overdue && !timeline}<span>Em atraso</span>{/if}
        <time datetime={task.dueDate}>{formatDate(task.dueDate)}</time>
      </span>
    {/if}
  </div>
  {#if task.opportunity}
    <a
      class="source"
      href={crmPath('/oportunidades?id=' + encodeURIComponent(task.opportunity.id))}
      use:preventDrag
    >
      {task.opportunity.state === 'OPEN' ? 'Pedido' : 'Pedido encerrado'} · {task.opportunity
        .buyerName}
      <ArrowUpRight size={16} />
    </a>
  {:else if task.documentSale && !task.documentSale.cancelledAt}
    <a
      class="source"
      href={crmPath('/vendas/' + encodeURIComponent(task.documentSale.id))}
      use:preventDrag
    >
      Consultar entrega <ArrowUpRight size={16} />
    </a>
  {/if}
  {#if task.vehicle || task.recurrence !== 'NONE'}
    <div class="details">
      {#if task.vehicle}
        <a
          class="task-vehicle"
          href={crmPath(`/viaturas/${encodeURIComponent(task.vehicle.id)}`)}
          use:preventDrag
        >
          <CarFront size={15} aria-hidden="true" />
          <span>{task.vehicle.brand} {task.vehicle.model}</span>
        </a>
      {/if}
      {#if task.recurrence !== 'NONE'}
        <span><RotateCw size={13} aria-hidden="true" />{recurrenceLabels[task.recurrence]}</span>
      {/if}
    </div>
  {/if}
  <div class="card-footer">
    <span class="assignee" title={task.assignee?.name ?? 'Geral · Sem responsável'}>
      {#if task.assignee}
        <StaffAvatar name={task.assignee.name} imageUrl={task.assignee.imageUrl} size={25} />
      {:else}
        <span class="general"><UsersRound size={15} aria-hidden="true" /></span>
      {/if}
      <span class="assignee-name">{task.assignee?.name ?? 'Geral'}</span>
    </span>
    {#if onstatuschange && !standby}
      <div class="status-control" use:preventDrag>
        <select
          aria-label={`Estado de ${task.title}`}
          value={task.status}
          disabled={movementDisabled}
          onchange={(event) => onstatuschange?.(event.currentTarget.value as TaskStatus)}
        >
          {#each Object.entries(TASK_STATUS_LABELS) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </div>
    {:else if standby}
      <span class="scheduled-label">Próxima ocorrência</span>
    {/if}
    <div class="task-actions" data-row-action>
      <a
        class="row-link edit-task"
        href={crmPath(`/tarefas/${task.id}/editar`)}
        aria-label={`Editar tarefa: ${task.title}`}
        title="Editar tarefa"
        use:preventDrag
      >
        <Pencil size={15} aria-hidden="true" />
      </a>
      {#if ondelete}
        <button
          type="button"
          class:cancel-task={standby}
          class:delete-task={!standby}
          use:preventDrag
          onclick={ondelete}
          disabled={disabled || pending}
          aria-label={`${deleteLabel}: ${task.title}`}
          title={deleteLabel}
        >
          {#if standby}<X size={17} aria-hidden="true" />{:else}<Trash2
              size={15}
              aria-hidden="true"
            />{/if}
        </button>
      {/if}
    </div>
  </div>
</article>

<style>
  .task-card {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    container: task / inline-size;
    background: var(--color-bg-1);
    color: var(--color-text);
    border: 1px solid color-mix(in srgb, var(--color-border) 28%, transparent);
    border-radius: var(--radius-card);
    padding: 15px 16px 8px;
    overflow-wrap: anywhere;
    font: 500 13px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .card-meta,
  .priority,
  .due,
  .details,
  .details > *,
  .card-footer,
  .assignee,
  .task-actions {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 6px;
  }
  .card-meta,
  .details,
  .card-footer {
    flex-wrap: wrap;
  }
  .card-meta {
    position: relative;
    gap: 3px 14px;
    min-height: 24px;
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.55;
    margin-top: 10px;
  }
  .priority {
    font-weight: 570;
    color: var(--color-text);
  }
  .priority::before {
    content: '';
    border-radius: 50%;
    width: 7px;
    height: 7px;
    background: var(--task-priority);
  }
  .overdue {
    color: var(--color-priority-urgent);
    font-weight: 575;
  }
  .due {
    flex-wrap: wrap;
    gap: 2px 6px;
  }
  .due :is(time, span) {
    white-space: nowrap;
  }
  .grip-handle {
    display: grid;
    place-items: center;
    position: absolute;
    top: -6px;
    right: -12px;
    width: 36px;
    height: 36px;
    color: var(--color-text-faint);
    cursor: grab;
  }
  .grip-handle:active {
    cursor: grabbing;
  }
  .subject {
    position: relative;
  }
  .subject:has(.grip-handle) {
    padding-right: 26px;
  }
  h3 {
    margin: 0;
    font: 645 17px/1.31 var(--font-sans);
    letter-spacing: -0.016em;
  }
  .description {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--color-text-muted);
    font-weight: 425;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .details {
    margin-top: 3px;
    gap: 4px 14px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .due :global(svg) {
    width: 14px;
    height: 14px;
  }
  .details > * {
    max-width: 100%;
    min-height: 24px;
  }
  .details :global(svg),
  .due :global(svg) {
    flex: none;
  }
  .task-vehicle {
    color: inherit;
    text-underline-offset: 3px;
  }
  .task-vehicle:focus-visible {
    text-decoration: underline;
    color: var(--color-text);
  }
  .card-footer {
    color: var(--color-text-muted);
    gap: 3px 5px;
    margin-top: 10px;
    padding-top: 5px;
    border-top: 1px solid color-mix(in srgb, var(--color-border) 75%, transparent);
  }
  .assignee {
    flex: 1 1 5em;
    gap: 7px;
    font-size: 13px;
  }
  .assignee-name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .general {
    display: grid;
    place-items: center;
    flex: none;
    width: 25px;
    height: 25px;
    background: var(--color-bg-3);
    border-radius: 50%;
  }
  .task-actions {
    margin-inline: 0 -8px;
    gap: 1px;
  }
  .task-actions > * {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    color: var(--color-text-muted);
    border: none;
    background: transparent;
    box-shadow: none;
    padding: 0;
    border-radius: var(--radius-btn);
  }
  .task-card:has(:focus-visible) {
    border-color: var(--color-border-strong);
  }
  .task-actions button:disabled {
    opacity: 0.55;
  }
  .status-control {
    display: none;
  }
  .status-control select {
    scroll-margin: 105px 10px 91px;
    max-width: 100%;
    height: 44px;
    background-color: var(--color-control);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    padding: 4px 26px 4px 9px;
    color: var(--color-text);
    font-size: 16px;
  }
  .scheduled-label {
    font-size: 12px;
  }
  .is-standby {
    border: 1px dashed var(--color-border-strong);
  }
  .is-pending .grip-handle {
    color: var(--color-text-muted);
  }
  @media (hover: hover) {
    .task-card:hover {
      background: var(--color-bg-2);
      border-color: var(--color-border);
    }
    .task-vehicle:hover {
      text-decoration: underline;
      color: var(--color-text);
    }
    .task-card:hover .grip-handle,
    .task-actions a:hover {
      color: var(--color-text);
    }
    .task-actions :is(a, button:not(:disabled)):hover {
      background: var(--color-bg-3);
      box-shadow: none;
    }
    .task-actions button:not(:disabled):hover {
      color: var(--color-priority-urgent);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .task-card,
    .grip-handle,
    .task-vehicle,
    .task-actions > * {
      transition:
        background-color 140ms,
        border-color 140ms,
        color 140ms;
    }
  }
  @media (max-width: 767px), (pointer: coarse) {
    .status-control {
      display: block;
    }
    .task-actions > * {
      width: 44px;
      height: 44px;
    }
    .task-vehicle {
      min-height: 44px;
    }
    .grip-handle {
      width: 44px;
      height: 44px;
      top: -10px;
      right: -14px;
    }
    .subject:has(.grip-handle) {
      padding-right: 31px;
    }
    .card-footer {
      margin-top: 7px;
    }
    .details {
      margin-top: 0;
    }
    .assignee {
      flex-basis: 84px;
    }
  }
  @container task (width < 281px) {
    .card-meta {
      gap: 2px 9px;
    }
    .assignee {
      flex-basis: 70px;
    }
    .due.overdue :global(svg) {
      display: none;
    }
    @media (max-width: 767px), (pointer: coarse) {
      .card-footer:has(.status-control) .assignee {
        flex-basis: 100%;
      }
    }
    .status-control {
      margin-right: auto;
    }
    .scheduled-label {
      margin-right: auto;
    }
    .task-actions {
      margin-inline-start: auto;
    }
  }
  @media (min-width: 768px) {
    @container records (width < 635px) {
      .status-control {
        display: block;
      }
      .card-footer:has(.status-control) .assignee {
        flex-basis: 100%;
      }
    }
  }
  @container task (width < 197px) {
    .assignee {
      flex-basis: 65px;
    }
    .status-control {
      max-width: 100%;
    }
  }
  .source {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font-weight: 600;
    justify-self: start;
  }
  .source :global(svg) {
    color: var(--color-red-soft);
    flex: none;
  }
  .source:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .task-card .subject h3 {
    font: 600 16px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  @media (max-width: 767px) {
    .task-card:not(.is-pending) {
      background: none;
      border-radius: 0;
      border: none;
      border-bottom: 1px solid var(--color-border);
      padding: 12px 4px 8px;
    }
    .task-card .grip-handle {
      right: 0;
    }
    .task-card .card-footer {
      padding-block: 3px;
      margin-top: 3px;
      border: 0;
    }
  }
  .timeline {
    border-radius: 0;
    border: 0;
    border-bottom: 1px solid var(--color-border);
    padding: 16px 0 8px;
    background: transparent;
  }
  .timeline .card-footer {
    border: 0;
    margin: 0;
    padding: 0;
  }
  .timeline .card-meta {
    margin-top: 4px;
  }
  .timeline .source,
  .timeline .task-vehicle {
    min-height: 42px;
  }
  @media (min-width: 1120px) {
    .timeline {
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.95fr) minmax(305px, 1fr);
      column-gap: 18px;
      padding: 17px 0;
      align-items: center;
    }
    .timeline .subject,
    .timeline .description,
    .timeline .card-meta {
      grid-column: 1;
    }
    .timeline .source,
    .timeline .details {
      grid-column: 2;
      grid-row: 1/4;
    }
    .timeline .source:has(+ .details) {
      grid-row: 1/2;
    }
    .timeline .source + .details {
      grid-row: 2/4;
    }
    .timeline .card-footer {
      grid-column: 3;
      grid-row: 1/4;
    }
  }
</style>
