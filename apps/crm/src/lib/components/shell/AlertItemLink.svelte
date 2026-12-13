<script lang="ts">
  import { ChevronRight } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatDate } from '$lib/utils/format';
  import { TASK_STATUS_LABELS, taskPriority } from '$lib/components/task/presentation';
  import type { AlertGroup, AlertItem } from '$lib/server/notifications';

  let { group, item, onNavigate }: {
    group: AlertGroup;
    item: AlertItem;
    onNavigate: (event: MouseEvent) => void;
  } = $props();

  const id = $derived(encodeURIComponent(item.id));
  const href = $derived(crmPath(group === 'stock' ? '/viaturas/' + id :
    group === 'drafts' ? '/viaturas/' + id + '/editar' : '/tarefas/' + id + '/editar'));
  const context = $derived([item.vehicle, item.assignee].filter(Boolean).join(' · '));
</script>

<a {href} onclick={onNavigate} class="entry">
  <span class="body">
    <strong>{item.label}</strong>
    {#if group === 'due'}
      {#if context}<span class="detail">{context}</span>{/if}
      <span class="facts">
        {#if item.dueDate}
          <time class="deadline" class:late={item.overdue} datetime={item.dueDate}>
            {item.overdue ? 'Em atraso · ' + formatDate(item.dueDate) : 'Para hoje'}
          </time>
        {/if}
        {#if item.status}<span>{TASK_STATUS_LABELS[item.status]}</span>{/if}
        {#if item.priority === 'URGENT' || item.priority === 'HIGH'}
          <span class="priority" style:--priority={taskPriority(item.priority).color}>{item.priority === 'URGENT' ? 'Urgente' : 'Prioridade alta'}</span>
        {/if}
      </span>
    {:else if group === 'reminders'}
      {#if item.reminderDate}<time class="detail" datetime={item.reminderDate}>Lembrar hoje · {formatDate(item.reminderDate)}</time>{/if}
      {#if context}<span class="detail">{context}</span>{/if}
      {#if item.dueDate}<span class="detail">Prazo · {formatDate(item.dueDate)}</span>{/if}
    {:else}
      {#if item.plate}<span class="plate">{item.plate}</span>{/if}
      {#if group === 'drafts' && item.updatedAt}<span class="detail">Editado a {formatDate(item.updatedAt)}</span>{/if}
    {/if}
  </span>
  {#if group === 'stock' && item.daysInStock != null}<span class="age">{item.daysInStock} {item.daysInStock === 1 ? 'dia' : 'dias'}</span>{/if}
  <ChevronRight size={14} class="arrow" aria-hidden="true" />
</a>

<style>
  .entry {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 48px;
    padding: 12px 10px 12px 18px;
    color: var(--color-text);
    border-radius: var(--radius-btn);
    line-height: 1.4;
    position: relative;
  }
  .entry:not(:first-child)::before {
    content: '';
    position: absolute;
    inset: 0 10px auto 18px;
    height: 1px;
    background: var(--panel-rule);
  }
  .body { display: grid; gap: 3px; min-width: 0; flex: 1; overflow-wrap: anywhere; }
  strong { font-size: 13px; font-weight: 600; }
  .detail, .facts, .plate { font-size: 12px; color: var(--color-text-muted); }
  .facts { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 12px; }
  .facts:not(:empty) { margin-top: 2px; }
  .deadline { color: var(--color-text); font-weight: 500; }
  .late { color: var(--color-warning); }
  .priority { color: var(--priority); }
  .age, .plate { font-variant-numeric: tabular-nums; }
  .age { font-size: 12px; font-weight: 550; white-space: nowrap; }
  .entry :global(.arrow) { color: var(--color-text-muted); flex: none; }
  @media (hover: hover) {
    .entry:hover { background: var(--panel-highlight); }
    .entry:hover :global(.arrow) { color: var(--color-text); transform: translateX(2px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .entry :global(.arrow) { transition: transform 170ms var(--ease-brand), color 170ms ease; }
  }
</style>
