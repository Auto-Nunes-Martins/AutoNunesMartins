<script lang="ts">
  import { page } from '$app/stores';
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import { ArrowRight, ChevronRight } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatDate } from '$lib/utils/format';
  import { TASK_STATUS_LABELS, taskPriority } from '$lib/components/task/presentation';
  import ModuleIcon from './ModuleIcon.svelte';
  import type { AlertGroup, AlertItem } from '$lib/server/notifications';

  let {
    group,
    item,
    onNavigate,
  }: {
    group: AlertGroup;
    item: AlertItem;
    onNavigate: (event: MouseEvent) => void;
  } = $props();

  const task = $derived(group === 'due' || group === 'reminders');
  const id = $derived(encodeURIComponent(item.id));
  const access = $derived($page.data?.access);
  const href = $derived(
    crmPath(
      task
        ? '/tarefas/' + id + '/editar'
        : group === 'drafts' && access?.editCatalog
          ? access?.createVehicle
            ? '/viaturas/nova?viatura=' + id
            : '/viaturas/' + id + '/editar'
          : '/viaturas/' + id,
    ),
  );
  const context = $derived([item.assignee, item.vehicle].filter(Boolean).join(' · '));
  const clock = $derived(appointmentState(item, $lisbonClock));
  const late = $derived(item.overdue || clock === 'past');
  const calendar = $derived(item.dueDate?.slice(0, 10));
  const schedule = $derived(
    calendar === $lisbonClock.day ? todayLabel(clock) : calendar ? formatDate(calendar) : '',
  );
  const destination = $derived(
    item.opportunityId
      ? { text: 'Pedido', path: '/oportunidades?id=' + encodeURIComponent(item.opportunityId) }
      : item.saleId
        ? { text: 'Venda', path: '/vendas/' + encodeURIComponent(item.saleId) + '#documentos' }
        : null,
  );
</script>

<div class="notice-row" class:task>
  <a {href} onclick={onNavigate} class="entry">
    <span class="body">
      {#if task}
        <span class="timing">
          {#if calendar}
            <time datetime={calendar} class:late>
              {item.overdue
                ? 'Em atraso · '
                : group === 'reminders'
                  ? 'Prazo · '
                  : ''}{schedule}{#if item.dueTime}
                · {item.dueTime}{/if}
            </time>
          {/if}
          {#if item.alsoReminder || group === 'reminders'}
            <span class="reminder">Lembrete de hoje</span>
          {/if}
        </span>
      {/if}
      <strong>{item.label}</strong>
      {#if task}
        {#if context}<span class="detail">{context}</span>{/if}
        {#if item.status === 'IN_PROGRESS' || item.priority === 'URGENT' || item.priority === 'HIGH'}
          <span class="facts">
            {#if item.status === 'IN_PROGRESS'}<span>{TASK_STATUS_LABELS[item.status]}</span>{/if}
            {#if item.priority === 'URGENT' || item.priority === 'HIGH'}
              <span class="priority" style:--priority={taskPriority(item.priority).color}
                >{item.priority === 'URGENT' ? 'Urgente' : 'Prioridade alta'}</span
              >
            {/if}
          </span>
        {/if}
      {:else}
        <span class="detail">
          {#if item.plate}<span class="plate">{item.plate}</span>{/if}
          {#if group === 'drafts' && item.updatedAt}Editado a {formatDate(item.updatedAt)}{/if}
        </span>
      {/if}
    </span>
    {#if group === 'stock' && item.daysInStock != null}<span class="age"
        >{item.daysInStock} {item.daysInStock === 1 ? 'dia' : 'dias'}</span
      >{/if}
    {#if !task || !destination}<ChevronRight size={16} class="arrow" aria-hidden="true" />{/if}
  </a>
  {#if task && destination}
    <a
      class="source"
      href={crmPath(destination.path)}
      onclick={onNavigate}
      aria-label={'Abrir ' + destination.text.toLocaleLowerCase('pt-PT') + ' · ' + item.label}
    >
      <ModuleIcon
        type={item.opportunityId ? 'oportunidades' : 'vendas'}
        size={18}
      />{destination.text}<ArrowRight size={14} aria-hidden="true" />
    </a>
  {/if}
</div>

<style>
  .notice-row {
    display: flex;
    align-items: center;
    gap: 3px;
    position: relative;
  }
  :global(.notice-row) + .notice-row::before {
    content: '';
    position: absolute;
    inset: 0 10px auto;
    height: 1px;
    background: var(--panel-rule);
  }
  .entry,
  .source {
    display: flex;
    gap: 8px;
    align-items: center;
    min-height: 44px;
    border-radius: 14px;
    color: var(--color-text);
    position: relative;
  }
  .entry {
    padding: 10px 6px 10px 12px;
    flex: 1;
    min-width: 0;
  }
  .source {
    padding: 10px 11px;
    gap: 6px;
    min-width: 72px;
    justify-content: center;
    flex: none;
    font: 650 13px/1.2 var(--font-sans);
    background: var(--color-bg-0);
    border-radius: 16px;
  }
  .body {
    display: grid;
    gap: 3px;
    min-width: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  strong {
    font: 650 14px/1.38 var(--font-sans);
  }
  .detail,
  .facts,
  .timing,
  .age {
    font: 500 12.5px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .detail,
  .facts,
  .timing {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 10px;
  }
  .detail:empty,
  .timing:empty {
    display: none;
  }
  time {
    font-weight: 640;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  .late {
    color: var(--color-warning);
  }
  .priority {
    color: var(--priority);
  }
  .age,
  .plate {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: 0;
  }
  .age {
    color: var(--color-text);
    font-weight: 650;
  }
  .entry :global(.arrow) {
    color: var(--color-text-muted);
    flex: none;
  }
  @container notice (max-width:380px) {
    .entry {
      padding-inline: 7px 3px;
      gap: 2px;
    }
    .source {
      padding-inline: 9px;
      min-width: 68px;
    }
    .source :global(svg:first-child) {
      display: none;
    }
    .detail,
    .facts,
    .timing,
    .age {
      font-size: 12px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    a:hover {
      background: var(--panel-highlight);
    }
    a:hover :global(svg:last-child) {
      color: var(--color-text);
      translate: 2px 0;
    }
  }
  a:global([data-crm-press]) {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    a :global(svg:last-child) {
      transition:
        translate 170ms var(--ease-brand),
        color 170ms ease;
    }
  }
</style>
