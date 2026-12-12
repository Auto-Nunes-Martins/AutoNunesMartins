<script lang="ts">
  import { AlarmClock, CarFront, ChevronRight, FilePenLine } from 'lucide-svelte';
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
  const vehicleRow = $derived(group === 'stock' || group === 'drafts');
  const context = $derived([item.vehicle, item.assignee].filter(Boolean).join(' · '));
</script>

<a {href} onclick={onNavigate} class="entry" class:task={group === 'due'} class:vehicle={vehicleRow} class:reminder={group === 'reminders'}>
  {#if group === 'reminders'}
    <span class="symbol"><AlarmClock size={17} aria-hidden="true" /></span>
  {:else if vehicleRow}
    <span class="symbol">
      {#if group === 'drafts'}<FilePenLine size={16} aria-hidden="true" />{:else}<CarFront size={17} aria-hidden="true" />{/if}
    </span>
  {/if}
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
  {#if group === 'stock' && item.daysInStock != null}<span class="age">{item.daysInStock} dias</span>{/if}
  <ChevronRight size={14} class="arrow" aria-hidden="true" />
</a>

<style>
  .entry { display: flex; gap: .6rem; align-items: center; min-height: 44px; padding: .6rem; color: var(--color-text); border-radius: var(--radius-btn); line-height: 1.4; }
  .task { padding: .7rem .8rem; border: 1px solid var(--color-border); background: var(--color-bg-elevated); }
  .body { display: grid; gap: .15rem; min-width: 0; flex: 1; overflow-wrap: anywhere; }
  strong { font-size: .83rem; font-weight: 650; }
  .detail, .facts, .plate { font-size: .73rem; color: var(--color-text-muted); }
  .facts { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem .65rem; }
  .facts:not(:empty) { margin-top: .18rem; }
  .deadline, .age { color: var(--color-warning); font-weight: 600; }
  .late { color: var(--color-danger, var(--color-red)); }
  .priority { color: var(--priority); }
  .age, .plate { font-variant-numeric: tabular-nums; }
  .age { font-size: .73rem; white-space: nowrap; }
  .symbol { display: grid; place-items: center; flex: none; width: 1.95rem; height: 1.95rem; border-radius: .45rem; background: var(--color-bg-elevated); color: var(--color-text-muted); }
  .reminder .symbol { color: var(--color-info); background: color-mix(in srgb, var(--color-info) 10%, transparent); }
  .vehicle { border-bottom: 1px solid var(--color-border); }
  .entry :global(.arrow) { color: var(--color-text-muted); flex: none; }
  @media (hover: hover) { .entry:hover { background: color-mix(in srgb, var(--color-text) 6%, var(--color-bg-elevated)); } }
  .entry:focus-visible { outline: 2px solid var(--color-text-muted); outline-offset: -2px; }
</style>
