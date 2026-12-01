<script lang="ts">
  import {
    CarFront,
    Calendar,
    CalendarClock,
    GripVertical,
    Pencil,
    RotateCw,
    UsersRound,
    X,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { formatDate } from '$lib/utils/format';
  import { taskPriority, TASK_STATUS_LABELS } from './presentation';
  import type { TaskDto } from '$lib/server/tasks';
  import type { Recurrence, TaskStatus } from '@anm/types';

  let {
    task,
    standby = false,
    pending = false,
    disabled = false,
    ondelete,
    onstatuschange,
  }: {
    task: TaskDto;
    standby?: boolean;
    pending?: boolean;
    disabled?: boolean;
    ondelete?: () => void;
    onstatuschange?: (status: TaskStatus) => void;
  } = $props();

  const priority = $derived(taskPriority(task.priority));
  const recurrenceLabels: Record<Recurrence, string> = {
    NONE: '',
    WEEKLY: 'Semanal',
    MONTHLY: 'Mensal',
    ANNUAL: 'Anual',
  };
  const initials = $derived(
    (task.assignee?.name ?? '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join(''),
  );
  const overdue = $derived(
    Boolean(
      task.dueDate &&
      task.status !== 'DONE' &&
      new Date(task.dueDate) < new Date(new Date().toISOString().slice(0, 10)),
    ),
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
  class:is-standby={standby}
  class:is-pending={pending}
  aria-busy={pending}
  use:linkedRow
  style:--priority={priority.color}
  style:--task-status={task.status === 'DONE'
    ? 'var(--color-success)'
    : task.status === 'IN_PROGRESS'
      ? 'var(--color-info)'
      : 'var(--color-text-muted)'}
>
  <div class="card-body">
    <div class="card-heading">
      <h3>{task.title}</h3>
      {#if !standby}
        <span class="grip-handle" data-row-action aria-hidden="true">
          <GripVertical class="drag-grip" />
        </span>
      {/if}
      <a
        class="row-link edit-task"
        href={crmPath(`/tarefas/${task.id}/editar`)}
        aria-label={`Editar tarefa: ${task.title}`}
        title="Editar tarefa"
        use:preventDrag
      >
        <Pencil size={15} aria-hidden="true" />
      </a>
      {#if standby && ondelete}
        <button
          class="cancel-btn"
          type="button"
          use:preventDrag
          onclick={ondelete}
          {disabled}
          aria-label={`Cancelar próxima ocorrência: ${task.title}`}
          title="Cancelar próxima ocorrência"><X size={15} /></button
        >
      {/if}
    </div>
    {#if task.description}<p class="description">{task.description}</p>{/if}
    {#if task.vehicle}
      <a
        class="task-vehicle"
        href={crmPath(`/viaturas/${encodeURIComponent(task.vehicle.id)}`)}
        use:preventDrag
      >
        <CarFront size={14} aria-hidden="true" />
        <span>{task.vehicle.brand} {task.vehicle.model}</span>
      </a>
    {/if}
    <div class="card-meta">
      <span class="priority">{priority.label}</span>
      {#if task.recurrence !== 'NONE'}<span class="recurrence"
          ><RotateCw size={12} />{recurrenceLabels[task.recurrence]}</span
        >{/if}
      {#if task.dueDate}
        <span class="due" class:overdue>
          {#if standby}<CalendarClock size={13} />{:else}<Calendar size={13} />{/if}
          {standby ? 'Agendada · ' : overdue ? 'Em atraso · ' : ''}<time datetime={task.dueDate}
            >{formatDate(task.dueDate)}</time
          >
        </span>
      {/if}
    </div>
  </div>
  <div class="card-footer">
    <span class="assignee" title={task.assignee?.name ?? 'Geral · Sem responsável'}>
      {#if task.assignee?.imageUrl}
        <img src={task.assignee.imageUrl} alt="" referrerpolicy="no-referrer" loading="lazy" />
      {:else if task.assignee}
        <span class="initials" aria-hidden="true">{initials || 'A'}</span>
      {:else}
        <span class="initials" aria-hidden="true"><UsersRound size={14} /></span>
      {/if}
      <span class="assignee-name">{task.assignee?.name ?? 'Geral'}</span>
    </span>
    {#if onstatuschange && !standby}
      <div class="status-control">
        <label use:preventDrag>
          <span class="sr-only">Estado de {task.title}</span>
          <select
            value={task.status}
            disabled={disabled || pending}
            onchange={(event) => onstatuschange?.(event.currentTarget.value as TaskStatus)}
          >
            {#each Object.entries(TASK_STATUS_LABELS) as [value, label] (value)}
              <option {value}>{label}</option>
            {/each}
          </select>
        </label>
      </div>
    {:else}<span class="scheduled-label">Próxima ocorrência</span>{/if}
  </div>
</article>

<style>
  .task-vehicle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: fit-content;
    max-width: 100%;
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .task-vehicle :global(svg) {
    flex-shrink: 0;
  }
  .task-vehicle span {
    overflow-wrap: anywhere;
  }
  .task-vehicle:hover,
  .task-vehicle:focus-visible {
    text-decoration: underline;
    color: var(--color-text);
  }
  .task-card {
    --task-inner-radius: calc(var(--radius-card) + 2px);
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border);
    border-radius: calc(var(--task-inner-radius) + 1px);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-panel, 0 2px 6px rgb(0 0 0 / 22%));
    cursor: pointer;
    transition: border-color 150ms ease;
  }
  .task-card::before {
    content: '';
    position: absolute;
    inset: 0;
    border-inline-start: 3px solid var(--priority);
    border-radius: var(--task-inner-radius);
    pointer-events: none;
  }
  .task-card:hover,
  .task-card:focus-within {
    border-color: var(--color-border-strong);
  }
  .card-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
    padding: 12px 12px 11px;
    border-start-start-radius: var(--task-inner-radius);
    border-start-end-radius: var(--task-inner-radius);
    background: color-mix(in srgb, var(--color-bg-elevated) 25%, var(--color-control, var(--color-bg-0)));
  }
  .card-heading {
    display: flex;
    align-items: flex-start;
    gap: 4px;
  }
  h3 {
    flex: 1;
    min-width: 0;
    margin: 3px 4px 0 0;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .grip-handle {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    min-width: 22px;
    min-height: 28px;
    cursor: grab;
  }
  .grip-handle :global(.drag-grip) {
    width: 16px;
    height: 20px;
    flex-shrink: 0;
    color: var(--color-text-faint);
    opacity: 0.65;
  }
  .grip-handle:hover :global(.drag-grip) {
    opacity: 1;
  }
  .description {
    margin: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1.55;
  }
  .card-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 10px;
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .priority {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 8px;
    font-weight: 600;
    color: var(--color-text);
    border-radius: 20px;
    background: color-mix(in srgb, var(--priority) 12%, transparent);
  }
  .priority::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--priority);
  }
  .recurrence,
  .due {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .due {
    margin-inline-start: auto;
    font-variant-numeric: tabular-nums;
  }
  .overdue {
    color: var(--color-priority-urgent);
    font-weight: 600;
  }
  .card-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-top: 1px solid color-mix(in srgb, var(--color-border) 72%, transparent);
  }
  .status-control {
    margin-inline-start: auto;
  }
  @media (min-width: 768px) {
    .status-control {
      display: none;
    }
  }
  .status-control select {
    max-width: 100%;
    min-height: 32px;
    padding: 4px 22px 4px 7px;
    font-size: 11px;
    color: var(--task-status);
    background: color-mix(in srgb, var(--task-status) 8%, var(--color-bg-1));
    border: 1px solid color-mix(in srgb, var(--task-status) 35%, transparent);
    border-radius: var(--radius-btn);
  }
  .status-control select:disabled {
    opacity: 0.65;
  }
  .assignee {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .assignee-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 25ch;
  }
  .assignee img,
  .initials {
    height: 25px;
    width: 25px;
    flex-shrink: 0;
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    object-fit: cover;
  }
  .initials {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 600;
    background: var(--color-bg-3);
  }
  .is-standby {
    border-style: dashed;
  }
  .edit-task,
  .cancel-btn {
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-muted);
    border: 1px solid transparent;
    border-radius: calc(var(--radius-btn) + 2px);
  }
  .edit-task:hover {
    background: var(--color-interaction-hover);
    color: var(--color-text);
  }
  .cancel-btn:hover {
    color: var(--color-priority-urgent);
    border-color: currentColor;
  }
  .scheduled-label {
    margin-inline-start: auto;
    font-size: 11px;
    color: var(--color-text-muted);
  }
  .is-pending {
    cursor: wait;
  }
  @media (prefers-reduced-motion: reduce) {
    .task-card {
      transition: none;
    }
  }
  @media (pointer: coarse) {
    .status-control select,
    .edit-task,
    .cancel-btn {
      min-height: 44px;
    }
    .edit-task,
    .cancel-btn {
      width: 44px;
    }
  }
</style>
