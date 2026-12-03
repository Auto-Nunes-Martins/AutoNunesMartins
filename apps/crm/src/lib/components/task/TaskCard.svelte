<script lang="ts">
  import {
    CarFront,
    Calendar,
    CalendarClock,
    GripVertical,
    Pencil,
    RotateCw,
    Trash2,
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
  const deleteLabel = $derived(standby ? 'Cancelar próxima ocorrência' : 'Eliminar tarefa');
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
  class="task-card task-card-surface linked-row"
  class:is-standby={standby}
  class:is-pending={pending}
  aria-busy={pending}
  use:linkedRow
  style:--task-priority={priority.color}
  style:--task-status={task.status === 'DONE'
    ? 'var(--color-success)'
    : task.status === 'IN_PROGRESS'
      ? 'var(--color-info)'
      : 'var(--color-text-muted)'}
>
  <div class="card-body task-card-details">
    <div class="card-heading">
      <h3>{task.title}</h3>
      {#if !standby}
        <span class="grip-handle" data-row-action aria-hidden="true">
          <GripVertical class="drag-grip" />
        </span>
      {/if}
      <div class="task-actions" class:has-delete={!standby && !!ondelete} data-row-action>
        <a
          class="row-link edit-task"
          href={crmPath(`/tarefas/${task.id}/editar`)}
          aria-label={`Editar tarefa: ${task.title}`}
          title="Editar tarefa"
          use:preventDrag
        >
          <Pencil size={15} aria-hidden="true" />
        </a>
        {#if !standby && ondelete}
          <button
            class="delete-task"
            type="button"
            use:preventDrag
            onclick={ondelete}
            disabled={disabled || pending}
            aria-label={`${deleteLabel}: ${task.title}`}
            title={deleteLabel}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        {/if}
      </div>
      {#if standby && ondelete}
        <button
          class="cancel-task"
          type="button"
          use:preventDrag
          onclick={ondelete}
          disabled={disabled || pending}
          aria-label={`${deleteLabel}: ${task.title}`}
          title={deleteLabel}
        >
          <X size={15} aria-hidden="true" />
        </button>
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
      <span class="task-priority-badge">{priority.label}</span>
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
    --board-card-shadow: 0 2px 3px rgb(0 0 0 / 12%), 0 8px 16px -10px rgb(0 0 0 / 38%);
    display: flex;
    flex-direction: column;
    cursor: pointer;
    box-shadow:
      var(--board-card-shadow),
      inset 0 1px color-mix(in srgb, var(--color-text) 7%, transparent);
  }
  :global([data-theme='light']) .task-card {
    --board-card-shadow: 0 1px 2px rgb(35 52 42 / 14%), 0 4px 7px -5px rgb(35 52 42 / 24%);
  }
  .card-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
    padding: 12px 12px 11px;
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
  .task-actions {
    position: relative;
    flex-shrink: 0;
    --delete-visibility: hidden;
  }
  .task-actions.has-delete {
    z-index: 1;
  }
  .task-actions.has-delete::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0 0 -100%;
    background: var(--color-bg-elevated);
    border-radius: calc(var(--radius-btn) + 2px);
    box-shadow: 0 0 0 1px var(--color-border);
    visibility: var(--delete-visibility);
    pointer-events: none;
  }
  .edit-task,
  .delete-task,
  .cancel-task {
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
  .has-delete .edit-task {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
  .delete-task {
    position: absolute;
    inset-block-start: 100%;
    inset-inline-end: 0;
    visibility: var(--delete-visibility);
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }
  .task-actions:focus-within {
    --delete-visibility: visible;
  }
  @media (hover: hover) {
    .task-actions:hover {
      --delete-visibility: visible;
    }
  }
  .delete-task:not(:disabled):is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
    color: var(--color-priority-urgent);
  }
  .delete-task:disabled {
    opacity: 0.45;
  }
  .cancel-task:not(:disabled):hover {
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
  @media (pointer: coarse) {
    .status-control select,
    .edit-task,
    .delete-task,
    .cancel-task {
      min-height: 44px;
    }
    .edit-task,
    .delete-task,
    .cancel-task {
      width: 44px;
    }
  }
</style>
