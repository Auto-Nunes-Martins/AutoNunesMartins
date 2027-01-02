<script lang="ts">
  import {
    Check,
    ChevronDown,
    ChevronRight,
    Clock3,
    GripVertical,
    KeyRound,
    Ellipsis,
    RotateCw,
    LoaderCircle,
    UsersRound,
    CalendarPlus,
  } from 'lucide-svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import { crmPath } from '$lib/paths';
  import { formatDate } from '$lib/utils/format';
  import { agendaToday } from './agenda';
  import { appointmentState, lisbonClock, todayLabel } from './lisbonClock';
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
    onoptions,
    onstatuschange,
    oncheck,
  }: {
    task: TaskDto;
    standby?: boolean;
    timeline?: boolean;
    today?: string;
    pending?: boolean;
    disabled?: boolean;
    movementDisabled?: boolean;
    onoptions?: (deadline: boolean) => void;
    onstatuschange?: (status: TaskStatus) => void;
    oncheck?: () => void;
  } = $props();

  const priority = $derived(taskPriority(task.priority));
  const cycle: Record<Recurrence, string> = {
    NONE: '',
    WEEKLY: 'Semanal',
    MONTHLY: 'Mensal',
    ANNUAL: 'Anual',
  };
  const done = $derived(task.status === 'DONE');
  const due = $derived(task.dueDate?.slice(0, 10));
  const overdue = $derived(!done && !!due && due < today);
  const phase = $derived(appointmentState(task, $lisbonClock));
  const month = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });
  const otherYear = $derived(due && due.slice(0, 4) !== today.slice(0, 4) ? due.slice(0, 4) : '');
  const dayLabel = $derived(
    due && due !== today
      ? Number(due.slice(8)) + ' ' + month.format(new Date(due + 'T00:00:00Z')).replace('.', '')
      : due
        ? 'Hoje'
        : 'Sem prazo',
  );
  const prominent = $derived(!!task.dueTime);
  const description = $derived(
    [
      due ? formatDate(due) : 'Sem prazo',
      task.dueTime,
      phase === 'past' ? 'Hora passada' : overdue ? 'Em atraso' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const assignee = $derived(task.assignee?.name ?? 'Geral');
  const action = $derived(done ? 'Reabrir' : 'Concluir');
  const destination = $derived(crmPath('/tarefas/' + encodeURIComponent(task.id) + '/editar'));
  const sale = $derived(
    task.documentSale && !task.documentSale.cancelledAt ? task.documentSale : null,
  );

  // Give native controls their own keyboard and pointer events inside dndzone.
  function preventDrag(node: HTMLElement) {
    if (timeline) return;
    const controller = new AbortController();
    const stop = (event: Event) => event.stopPropagation();
    for (const name of ['mousedown', 'touchstart', 'keydown'])
      node.addEventListener(name, stop, { passive: true, signal: controller.signal });
    return { destroy: () => controller.abort() };
  }
</script>

<article
  class="task-card"
  class:timeline
  class:done
  class:standby
  class:pending
  aria-busy={pending}
  style:--task-priority={priority.color}
>
  <button
    type="button"
    class="when"
    class:urgent={overdue || phase === 'past'}
    class:now={phase === 'now'}
    class:timed={prominent}
    aria-label={(done ? 'Ver prazo de ' : due ? 'Alterar prazo de ' : 'Marcar prazo de ') +
      task.title +
      ' · ' +
      description}
    title={(done ? 'Prazo' : 'Alterar prazo') + ' · ' + description}
    onclick={() => onoptions?.(!done)}
    {disabled}
    use:preventDrag
  >
    {#if task.dueTime}
      <time datetime={due + 'T' + task.dueTime}>{task.dueTime}</time>
      <span
        >{due === today && !done ? todayLabel(phase) : dayLabel}{otherYear
          ? ' ' + otherYear
          : ''}</span
      >
      {#if overdue}<span class="overdue-label">Em atraso</span>{/if}
    {:else if due}
      <time datetime={due}>{dayLabel}</time>
      <span
        >{otherYear ||
          (standby ? 'Agendada' : overdue ? 'Em atraso' : done ? 'Prazo' : 'Sem hora')}</span
      >
      {#if otherYear && overdue && !timeline}<span>Em atraso</span>{/if}
    {:else}
      <CalendarPlus size={17} aria-hidden="true" /><span>Sem prazo</span>
    {/if}
  </button>
  <div class="subject">
    <h3>
      <a
        class="edit-task"
        href={destination}
        aria-label={'Editar tarefa: ' + task.title}
        title="Editar tarefa"
        use:preventDrag>{task.title}</a
      >
    </h3>
    {#if task.description}<p class="description">{task.description}</p>{/if}
    {#if task.recurrence !== 'NONE'}<span class="recurrence"
        ><RotateCw size={14} aria-hidden="true" />{standby ? 'Próxima ocorrência · ' : ''}{cycle[
          task.recurrence
        ]}</span
      >{/if}
  </div>
  {#if task.opportunity || sale || task.vehicle}
    <div class="links" use:preventDrag>
      {#if task.opportunity}
        <a
          class="source"
          href={crmPath('/oportunidades?id=' + encodeURIComponent(task.opportunity.id))}
        >
          <ModuleIcon type="oportunidades" size={17} />
          <span
            ><span class:sr-only={task.opportunity.state === 'OPEN'}
              >{task.opportunity.state === 'OPEN' ? 'Pedido' : 'Pedido encerrado'} ·
            </span>{task.opportunity.buyerName}</span
          >
          <ChevronRight size={14} aria-hidden="true" />
        </a>
      {:else if sale}
        <a class="source" href={crmPath('/vendas/' + encodeURIComponent(sale.id) + '#entrega')}
          ><KeyRound size={16} aria-hidden="true" /><span>Consultar entrega</span><ChevronRight
            size={14}
            aria-hidden="true"
          /></a
        >
      {/if}
      {#if task.vehicle}
        <a class="task-vehicle" href={crmPath('/viaturas/' + encodeURIComponent(task.vehicle.id))}>
          <ModuleIcon type="viaturas" size={18} /><span
            ><span class="sr-only">Viatura · </span>{task.vehicle.brand} {task.vehicle.model}</span
          ><ChevronRight size={14} aria-hidden="true" />
        </a>
      {/if}
    </div>
  {/if}
  <div class="identity">
    <span
      class="assignee"
      title={task.assignee ? 'Responsável · ' + assignee : 'Geral · Visível para toda a equipa'}
    >
      {#if task.assignee}<Portrait name={assignee} src={task.assignee.imageUrl} size={24} />
      {:else}<UsersRound size={17} aria-hidden="true" />{/if}
      <span class="responsible">{assignee}</span>{#if task.assignee}<span
          class="short-name"
          aria-hidden="true">{assignee.split(' ')[0]}</span
        >{/if}
    </span>
    <span class="priority"><span class="sr-only">Prioridade </span>{priority.label}</span>
  </div>
  <div class="status-control" use:preventDrag>
    {#if onstatuschange && !standby}
      <label class:working={task.status === 'IN_PROGRESS'} class:finished={done}>
        {#if task.status === 'IN_PROGRESS'}<Clock3 size={15} aria-hidden="true" />{/if}
        <span>{TASK_STATUS_LABELS[task.status]}</span><ChevronDown size={15} aria-hidden="true" />
        <select
          aria-label={'Estado de ' + task.title}
          value={task.status}
          disabled={movementDisabled}
          onchange={(e) => {
            const desired = e.currentTarget.value as TaskStatus;
            e.currentTarget.value = task.status;
            if (desired !== task.status) onstatuschange?.(desired);
          }}
        >
          {#each Object.entries(TASK_STATUS_LABELS) as [value, label]}<option {value}
              >{label}</option
            >{/each}
        </select>
      </label>
    {:else}<span>Agendada</span>{/if}
  </div>
  {#if oncheck && !standby}
    <button
      class="finish"
      type="button"
      onclick={oncheck}
      use:preventDrag
      disabled={movementDisabled || pending}
      aria-label={action + ' tarefa: ' + task.title}
      title={action + ' tarefa'}
    >
      <span
        >{#if pending}<LoaderCircle
            class="saving-icon"
            size={20}
            aria-hidden="true"
          />{:else if done}<Check size={18} strokeWidth={2.3} aria-hidden="true" />{/if}</span
      >
      <b>{pending ? 'A guardar' : action}</b>
    </button>
  {/if}
  <button
    class="options"
    type="button"
    aria-label={'Opções da tarefa: ' + task.title}
    title="Opções da tarefa"
    aria-haspopup="dialog"
    disabled={disabled || pending}
    onclick={() => onoptions?.(false)}
    use:preventDrag><Ellipsis size={20} aria-hidden="true" /></button
  >
  {#if !timeline && !standby}<span class="grip-handle" aria-hidden="true"
      ><GripVertical size={18} /></span
    >{/if}
  {#if pending}<span class="sr-only" role="status">A guardar…</span>{/if}
</article>

<style>
  .task-card {
    --muted: var(--color-text-muted);
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr) max-content 44px;
    grid-template-areas: 'when subject subject finish' 'links links links links' 'identity identity status options';
    align-items: center;
    padding: 12px 0 8px;
    column-gap: 9px;
    min-width: 0;
    position: relative;
    isolation: isolate;
    font: 550 14px/1.4 var(--font-sans);
    color: var(--color-text);
    letter-spacing: 0;
    border-bottom: 1px solid var(--color-border);
    overflow-wrap: anywhere;
  }
  .subject {
    grid-area: subject;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font: 710 16px/1.32 var(--font-display);
    letter-spacing: -0.012em;
  }
  button,
  a,
  select {
    cursor: pointer;
    scroll-margin-block: 96px 118px;
  }
  a,
  button,
  .status-control label {
    border-radius: 14px;
  }
  button:disabled {
    cursor: wait;
  }
  .options:disabled {
    opacity: 0.55;
  }
  :is(a, button):focus-visible,
  .status-control label:has(select:focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .edit-task {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding-block: 4px;
    line-height: inherit;
    border-radius: 6px;
  }
  .description {
    color: var(--muted);
    font-size: 13px;
    font-weight: 510;
    margin: 0 0 4px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    white-space: pre-line;
  }
  .recurrence {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font: 580 12px/1.38 var(--font-sans);
  }
  .when {
    grid-area: when;
    display: flex;
    min-height: 49px;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 3px;
    padding: 4px 2px;
    color: var(--muted);
    font: 570 12px/1.26 var(--font-sans);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    text-align: center;
    background: var(--color-bg-1);
  }
  time {
    color: var(--color-text);
    font: 660 16px/1.14 var(--font-numeric);
  }
  .timed time {
    font-size: 21px;
    font-weight: 620;
    letter-spacing: -0.018em;
  }
  .urgent {
    background: color-mix(in srgb, var(--color-danger) 9%, transparent);
    color: var(--color-danger);
  }
  .urgent time {
    color: inherit;
  }
  .now {
    color: var(--action-ink);
    background: var(--action);
  }
  .now time {
    color: inherit;
  }
  .links {
    grid-area: links;
    min-width: 0;
    display: flex;
    gap: 0 14px;
    align-items: center;
  }
  .links a {
    flex: 1 1 54%;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    line-height: 1.36;
    font-weight: 580;
    font-size: 13px;
  }
  .links a :global(svg),
  .source :global(.module) {
    flex: none;
  }
  .links a :global(svg:last-child) {
    opacity: 0.7;
    margin-left: auto;
  }
  .links .source {
    flex: 1 1 42%;
    color: var(--color-text);
    font-weight: 620;
  }
  .source :global(svg:first-child) {
    color: var(--muted);
  }
  .task-vehicle {
    color: var(--muted);
  }
  .identity {
    grid-area: identity;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px 13px;
    font-size: 12px;
    line-height: 1.25;
    color: var(--muted);
    flex-wrap: wrap;
  }
  .priority,
  .assignee,
  .status-control label,
  .options,
  .finish,
  .finish span,
  .grip-handle {
    display: inline-flex;
    align-items: center;
  }
  .assignee {
    gap: 7px;
    min-height: 26px;
    min-width: 0;
  }
  .short-name {
    display: none;
  }
  .priority {
    gap: 6px;
    font-weight: 610;
  }
  .priority::before {
    content: '';
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--task-priority);
  }
  .status-control {
    grid-area: status;
    min-width: 0;
    justify-self: end;
    text-align: center;
    font-size: 13px;
    color: var(--muted);
  }
  .status-control label {
    position: relative;
    flex-direction: row;
    white-space: nowrap;
    min-height: 44px;
    gap: 5px;
    padding: 5px 6px;
    justify-content: center;
    font: 650 13px/1.32 var(--font-sans);
    color: var(--color-text);
  }
  .status-control label.working {
    color: var(--color-info);
  }
  .status-control label.finished {
    color: var(--color-success);
  }
  select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    font-size: 16px;
  }
  .finish {
    grid-area: finish;
    justify-content: center;
    gap: 7px;
    min-width: 44px;
    min-height: 48px;
    color: var(--color-text);
    border-radius: 26px;
    font-weight: 690;
    font-size: 13px;
  }
  .finish span {
    justify-content: center;
    border-radius: 50%;
    width: 35px;
    height: 35px;
    border: 1.75px solid var(--color-text-muted);
    color: var(--color-text);
    background: transparent;
  }
  .finish:not(:disabled) span:empty::after {
    content: '';
    display: block;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--brand-text);
    opacity: 0;
  }
  .pending .finish {
    opacity: 1;
    color: var(--brand-text);
    cursor: wait;
  }
  .pending .finish span {
    border: none;
  }
  .finish b {
    display: none;
    font-weight: inherit;
  }
  .options {
    grid-area: options;
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    color: var(--muted);
    border-radius: 50%;
  }
  .done .finish span {
    border-color: transparent;
    color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 9%, transparent);
  }
  .done h3,
  .done .when {
    color: var(--muted);
  }
  .standby {
    grid-template-areas: 'when subject subject options' 'links links links links' 'identity identity status status';
  }
  .task-card:not(.timeline) {
    padding: 22px 14px 7px;
    border: 0;
    border-radius: 22px;
    background: var(--color-bg-1);
  }
  .task-card:not(.timeline) .when:not(.urgent, .now) {
    background: var(--color-bg-2);
  }
  .grip-handle {
    grid-column: 1;
    grid-row: 1;
    align-self: start;
    justify-self: center;
    cursor: grab;
    height: 25px;
    color: var(--muted);
    position: absolute;
    inset: 0 auto auto 50%;
    translate: -50% -21px;
  }
  .grip-handle :global(svg) {
    rotate: 90deg;
  }
  .pending {
    border-radius: 16px;
  }
  .status-control select:disabled {
    opacity: 0 !important;
  }
  .status-control label:has(select:disabled) {
    opacity: 0.6;
  }
  .pending::before {
    z-index: -1;
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--brand-faint);
    pointer-events: none;
  }
  @container agenda (width >= 730px) {
    .timeline {
      grid-template-columns: 85px minmax(0, 1.3fr) minmax(136px, 1fr) minmax(
          92px,
          0.63fr
        ) auto 44px 44px;
      grid-template-areas: 'when subject links identity status finish options';
      gap: clamp(7px, 1cqi, 21px);
      padding-block: 10px;
    }
    .timeline.standby {
      grid-template-areas: 'when subject links identity status status options';
    }
    .timeline .links {
      display: grid;
      grid-template-columns: 100%;
      align-items: center;
    }
    .timeline .links a {
      justify-content: flex-start;
      min-height: 40px;
      padding-inline: 5px;
    }
    .timeline .links a :global(svg:last-child) {
      margin-left: 2px;
    }
    .timeline .status-control {
      justify-self: center;
      min-width: 86px;
    }
    .timeline .identity {
      align-items: flex-start;
      flex-direction: column;
      gap: 5px;
    }
    .timeline .priority {
      margin-left: 6px;
    }
    .timeline .when {
      min-height: 62px;
      padding: 7px 4px;
    }
    .timeline .responsible {
      display: inline;
    }
    .timeline h3 {
      font-size: 16.5px;
    }
    .timeline .description {
      margin-top: -5px;
    }
  }
  @container agenda (width >= 935px) {
    .timeline {
      grid-template-columns: 92px minmax(0, 1.36fr) minmax(165px, 1.07fr) minmax(
          122px,
          0.65fr
        ) minmax(95px, 0.48fr) 100px 44px;
    }
    .timeline .finish {
      gap: 7px;
    }
    .timeline .finish b {
      display: inline;
    }
    .timeline .finish span {
      width: 26px;
      height: 26px;
    }
    .timeline .links a {
      min-height: 42px;
    }
  }
  @media (pointer: coarse) {
    .timeline .links a {
      min-height: 44px;
    }
  }
  @container taskspace (width < 383px) {
    .task-card {
      column-gap: 5px;
      grid-template-columns: 69px minmax(0, 1fr) max-content 44px;
    }
    .identity {
      gap: 5px 9px;
    }
    .assignee:has(.short-name) .responsible {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .short-name {
      display: inline;
    }
    .assignee {
      gap: 5px;
    }
    .links {
      gap: 0 9px;
    }
    .links a {
      font-size: 12.5px;
      gap: 5px;
    }
    .links a :global(svg:last-child) {
      display: none;
    }
    .status-control label {
      font-size: 12.5px;
      gap: 4px;
      padding-inline: 3px;
    }
    .status-control label :global(svg:first-child) {
      display: none;
    }
    .when {
      font-size: 11.5px;
    }
    .links .source {
      flex-basis: 45%;
    }
    .when time {
      font-size: 15px;
    }
    .timed time {
      font-size: 19px;
    }
  }
  @container taskspace (width < 310px) {
    h3 {
      font-size: 15px;
    }
    .task-card {
      padding: 9px 0 4px;
    }
    .task-card:not(.timeline) {
      padding-inline: 9px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .links a:hover,
    .edit-task:hover {
      color: var(--brand-text);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .when:hover:not(:disabled),
    .status-control label:hover,
    .options:hover:not(:disabled) {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
    .finish:hover:not(:disabled) span {
      background: color-mix(in srgb, var(--color-success) 9%, transparent);
      border-color: var(--color-success);
    }
    .finish:hover:not(:disabled) {
      color: var(--color-success);
    }
  }
  :is(.when, .options, .links a):global([data-crm-press]),
  .status-control label:has(select:global([data-crm-press])) {
    color: var(--action-ink);
    background: var(--action-pressed);
  }
  .finish:not(:disabled):global([data-crm-press]) span {
    border-color: var(--brand-text);
    background: var(--brand-faint);
  }
  .finish:not(:disabled):global([data-crm-press]) span:empty::after {
    opacity: 1;
  }
  .edit-task:global([data-crm-press]) {
    color: var(--brand-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .when,
    .finish,
    .finish span,
    .options,
    .status-control label,
    a {
      transition:
        background 0.16s ease,
        color 0.16s ease,
        scale 0.22s var(--ease-brand);
    }
    .finish:global([data-crm-press]) span {
      scale: 0.85;
      transition-duration: 0.065s;
    }
    .finish :global(.saving-icon) {
      animation: turn 0.8s linear infinite;
    }
    @keyframes turn {
      to {
        rotate: 1turn;
      }
    }
    .when time,
    .links a :global(svg) {
      transition: translate 0.2s var(--ease-brand);
    }
    .when:global([data-crm-press]) time {
      translate: 0 1px;
    }
    .links a:global([data-crm-press]) :global(svg:last-child) {
      translate: 3px 0;
    }
  }
</style>
