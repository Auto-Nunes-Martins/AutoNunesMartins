<script lang="ts">
  import ModelName from '$lib/components/vehicle/ModelName.svelte';
  import { humanEvent } from '$lib/activity/humanEvent';
  import { ArrowRight, ChevronRight, RefreshCw, CalendarDays, KeyRound } from 'lucide-svelte';
  import { appointmentState, lisbonClock } from '../task/lisbonClock';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import type { Workday, TodayTaskRow, RecentActivityRow } from '$lib/server/dashboard';
  import DayDeliveries from './DayDeliveries.svelte';
  import { crmPath } from '$lib/paths';
  import { activityHref } from '$lib/activity/activityNavigation';
  import Portrait from '../common/Portrait.svelte';
  import ModuleIcon from '../shell/ModuleIcon.svelte';
  import PriorityFocus from './PriorityFocus.svelte';
  let {
    day,
    personal,
    tasks,
    changes,
    refresh,
    refreshing,
    performance,
  }: {
    day: Workday | null;
    personal: boolean;
    performance?: Snippet;
    tasks: TodayTaskRow[];
    changes: RecentActivityRow[];
    refresh: () => void;
    refreshing: boolean;
  } = $props();
  const open = $derived(crmPath('/oportunidades?filtro=' + (personal ? 'minhas' : 'abertas')));
  const link = (id: string) => open + '&id=' + id;
  const items = $derived(day?.requests ?? []);
  const deliveries = $derived(day?.deliveries);
  const date = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const agenda = $derived(
    tasks.filter((task) => !items.some((row) => row.followUp?.id === task.id)),
  );
  // A timed task can be visible even when its request isn't among the four
  // most urgent contacts. Keep its own target and show each appointment once.
  const scheduled = $derived(
    tasks
      .filter(
        (task) => task.id !== items[0]?.followUp?.id && !!appointmentState(task, $lisbonClock),
      )
      .sort((a, b) => a.dueTime!.localeCompare(b.dueTime!) || a.id.localeCompare(b.id)),
  );
  // Keep the next appointment in view even after a busy morning.
  const upcoming = $derived(scheduled.filter((t) => appointmentState(t, $lisbonClock) !== 'past'));
  const earlier = $derived(scheduled.length - upcoming.length);
  const start = $derived(Math.max(0, earlier - Math.max(1, 3 - upcoming.length)));
  const shown = $derived(scheduled.slice(start, start + 3));
  const timedIds = $derived(new Set(scheduled.map((t) => t.id)));
  const remaining = $derived(Math.max(0, 3 - scheduled.length));
  const later = $derived(
    items
      .slice(1)
      .filter((row) => !row.followUp?.id || !timedIds.has(row.followUp.id))
      .slice(0, Math.min(personal ? 3 : 2, remaining)),
  );
  const rest = $derived(
    agenda.filter((t) => !timedIds.has(t.id)).slice(0, Math.max(0, remaining - later.length)),
  );
  const change = $derived(
    changes.find(
      (row) =>
        activityHref(row) &&
        !agenda.some((t) => t.id === row.entityId) &&
        !deliveries?.some((d) => d.id === row.entityId),
    ),
  );
  const taskCount = $derived(page.data.taskStats?.mineActive);
  const vehicles = $derived(page.data.vehicleStats?.available);
</script>

<section class="brief" aria-label="Prioridades do dia">
  <div class="lead">
    {#if !day}
      <div class="rest">
        <h2>Os pedidos não estão disponíveis.</h2>
        <button class="call" disabled={refreshing} onclick={refresh}
          ><RefreshCw size={17} />{refreshing ? 'A atualizar…' : 'Tentar novamente'}</button
        >
      </div>
    {:else if items.length}
      <PriorityFocus requests={items} {link} {personal} user={page.data.currentUser?.id} />
    {:else}
      <div class="rest">
        <h2>{personal ? 'Sem pedidos atribuídos' : 'Sem pedidos em aberto'}</h2>
        <a class="call" href={crmPath('/oportunidades?filtro=sem-responsavel')}
          >Ver pedidos sem responsável<ArrowRight size={17} /></a
        >
      </div>
    {/if}
    <nav class="counters" aria-label="Atalhos do dia">
      <a href={open}>
        <span
          ><b class:long={(day?.open ?? 0) > 999}>{day?.open ?? '–'}</b><ModuleIcon
            type="oportunidades"
            size={19}
          /></span
        >{personal ? 'Meus pedidos' : 'Pedidos'}
      </a>
      {#if !personal && deliveries}
        <a
          href={deliveries.length ? '#proximas-entregas' : crmPath('/vendas')}
          title={day?.deliveryCount != null
            ? 'Entregas pendentes'
            : 'Próximas entregas em destaque'}
        >
          <span
            ><b class:long={(day?.deliveryCount ?? 0) > 999}
              >{day?.deliveryCount ?? deliveries.length}</b
            ><KeyRound size={18} aria-hidden="true" /></span
          >Entregas
        </a>
      {:else}
        <a href={crmPath('/viaturas')}>
          <span
            ><b class:long={(vehicles ?? 0) > 999}>{vehicles ?? '–'}</b><ModuleIcon
              type="viaturas"
              size={19}
            /></span
          >Disponíveis
        </a>
      {/if}
      <a
        href={crmPath(page.data.taskStats?.path ?? '/tarefas')}
        title="Tarefas por concluir, a meu cargo ou gerais"
      >
        <span
          ><b class:long={(taskCount ?? 0) > 999}>{taskCount ?? '–'}</b><ModuleIcon
            type="tarefas"
            size={18}
          /></span
        >Tarefas
      </a>
    </nav>
  </div>
  <div class="agenda">
    <header>
      <h2>
        {scheduled.length
          ? upcoming.length
            ? 'Agenda de hoje'
            : later.length + rest.length > 0
              ? 'Por tratar'
              : 'Por recuperar'
          : 'A seguir'}
      </h2>
      <a href="#dia"><CalendarDays size={16} />Ver agenda</a>
    </header>
    {#each shown as task (task.id)}
      {@const phase = appointmentState(task, $lisbonClock)}
      {@const row = items.find((r) => r.followUp?.id === task.id)}
      {@const requestId = task.opportunity?.state === 'OPEN' ? task.opportunity.id : row?.id}
      <a
        class="next appointment"
        class:passed={phase === 'past'}
        href={requestId ? link(requestId) : crmPath('/tarefas/' + task.id + '/editar')}
      >
        <span class="hour"
          ><time datetime={task.dueTime ?? undefined}>{task.dueTime}</time>
          <span
            >{phase === 'past'
              ? 'Em atraso'
              : phase === 'now'
                ? 'Agora'
                : task === upcoming[0]
                  ? 'A seguir'
                  : 'Hoje'}</span
          >
        </span>
        <div class="copy">
          <strong>{task.title}</strong>
          <span
            >{row && !task.title.includes(row.buyerName) ? row.buyerName + ' · ' : ''}<ModelName
              value={row?.vehicleLabel ??
                (task.vehicle
                  ? task.vehicle.brand + ' ' + task.vehicle.model
                  : requestId
                    ? 'Pedido'
                    : 'Tarefa')}
            /></span
          >
        </div>
        <div class="deadline">
          {#if row}<Portrait name={row.buyerName} size={34} />{:else}<ModuleIcon
              type={requestId ? 'oportunidades' : 'tarefas'}
              size={18}
            />{/if}<ChevronRight size={16} />
        </div>
      </a>
    {/each}
    {#if scheduled.length > 3}<a class="more-timed" href="#dia"
        >Mais {scheduled.length - 3}
        {scheduled.length === 4 ? 'marcação' : 'marcações'} de hoje <ArrowRight size={16} /></a
      >{/if}
    {#each later as row}
      <a class="next line" href={link(row.id)}>
        <Portrait name={row.buyerName} size={44} />
        <div class="copy">
          <strong>{row.followUp?.title || (row.needsReply ? row.subject : 'Ver pedido')}</strong>
          <span
            >{row.buyerName}{#if row.vehicleLabel}
              · <ModelName value={row.vehicleLabel} />{/if}</span
          >
        </div>
        <div class="deadline" class:late={row.overdue}>
          {#if row.dueToday}Hoje{:else if row.followUp?.dueDate}
            {date.format(new Date(row.followUp.dueDate))}{#if row.followUp.dueTime}
              · {row.followUp.dueTime}{/if}
          {:else if row.needsReply}Responder{:else}Ver{/if}
          <ChevronRight size={16} />
        </div>
      </a>
    {/each}
    {#each rest as task}
      <a class="next" href={crmPath('/tarefas/' + task.id + '/editar')}>
        <span class="icon"><ModuleIcon type="tarefas" size={21} /></span>
        <div class="copy">
          <strong
            >{task.opportunity && task.opportunity.state !== 'OPEN'
              ? 'Rever tarefa · '
              : ''}{task.title}</strong
          >
          <span
            ><ModelName
              value={task.vehicle
                ? task.vehicle.brand + ' ' + task.vehicle.model
                : (task.assignee?.name ?? 'Geral')}
            /></span
          >
        </div>
        <div class="deadline" class:late={task.isOverdue}>
          {task.dueDate ? date.format(new Date(task.dueDate)) : 'Sem prazo'}{#if task.dueTime}
            · {task.dueTime}{/if}<ChevronRight size={16} />
        </div>
      </a>
    {/each}
    {#if !agenda.length && items.length < 2 && !scheduled.length}
      <a class="next" href={crmPath('/tarefas/nova')}
        ><span class="icon"><ModuleIcon type="tarefas" size={21} /></span>
        <div class="copy"><strong>Sem outros compromissos</strong><span>Criar tarefa</span></div>
        <ArrowRight size={17} /></a
      >
    {/if}
    {#if !personal && deliveries?.length}
      <DayDeliveries items={deliveries} />
    {/if}
  </div>
  {#if performance}<div class="results">{@render performance()}</div>{/if}
  {#if change}<a class="change" href={activityHref(change)}>
      <span>Atividade recente</span><strong>{humanEvent(change.message)}</strong>
      <span>{change.actor?.name ?? 'Equipa'} · {date.format(new Date(change.createdAt))}</span
      ><ArrowRight size={17} />
    </a>{/if}
</section>

<style>
  .brief {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(345px, 1fr);
    column-gap: clamp(28px, 4cqi, 76px);
    row-gap: 15px;
    min-width: 0;
    align-items: start;
    overflow-wrap: anywhere;
    letter-spacing: 0;
    color: var(--color-text);
    font: 550 14px/1.45 var(--font-sans);
  }
  .lead,
  .agenda {
    min-width: 0;
  }
  .rest {
    border-radius: 26px;
    background: var(--color-bg-1);
    padding: 26px;
    display: grid;
    gap: 14px;
    min-height: 180px;
    align-content: center;
    justify-items: start;
  }
  .call,
  header a {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    font-weight: 650;
    font-size: 13px;
    border-radius: 12px;
  }
  .call {
    background: var(--action);
    color: var(--action-ink);
    padding: 0 16px;
  }
  .counters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: stretch;
    margin-top: 12px;
    gap: 0;
  }
  .counters a {
    display: grid;
    align-content: center;
    gap: 3px;
    position: relative;
    padding: 8px 12px;
    color: var(--color-text-muted);
    font: 610 13px/1.3 var(--font-sans);
    border-radius: 17px;
  }
  .counters span {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .counters b {
    font: 610 clamp(32px, 3cqi, 46px)/1.04 var(--font-numeric);
    letter-spacing: 0;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  .counters a + a::before {
    content: '';
    position: absolute;
    inset: 18% auto 18% 0;
    width: 1px;
    background: var(--color-border-strong);
  }
  .counters a + a {
    padding-left: clamp(18px, 2.4cqi, 39px);
  }
  .counters :global(svg) {
    color: var(--color-text-muted);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 44px;
    margin-bottom: 4px;
  }
  h2 {
    font: 760 clamp(22px, 2.15cqi, 30px)/1.22 var(--font-display);
    letter-spacing: 0;
    margin: 0;
  }
  header a {
    color: var(--brand-text);
    white-space: nowrap;
    letter-spacing: 0;
  }
  .next {
    display: grid;
    grid-template-columns: 60px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    min-height: 78px;
    padding: 11px 0;
    position: relative;
    isolation: isolate;
    border-radius: 15px;
  }
  .next.line :global(.portrait) {
    justify-self: center;
  }
  .appointment .hour {
    display: grid;
    justify-items: start;
    gap: 2px;
    color: var(--brand-text);
  }
  .hour span {
    font: 670 11.5px/1.26 var(--font-sans);
    letter-spacing: -0.012em;
  }
  .appointment.passed .hour,
  .appointment.passed time {
    color: var(--color-warning);
  }
  .appointment .hour time {
    color: inherit;
  }
  .appointment time {
    font: 620 clamp(18px, 1.63cqi, 23px)/1.2 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--brand-text);
  }
  .more-timed {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    color: var(--brand-text);
  }
  .next + .next::after {
    content: '';
    position: absolute;
    inset: 0 0 auto 74px;
    height: 1px;
    background: var(--color-border);
  }
  .next::before {
    content: '';
    position: absolute;
    inset: 0 -10px;
    border-radius: 17px;
    z-index: -1;
  }
  .next .icon {
    display: grid;
    place-items: center;
    width: 44px;
    justify-self: center;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--color-bg-3);
  }
  .results {
    grid-column: 1/-1;
    min-width: 0;
  }
  .copy {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .copy strong {
    font: 710 clamp(15px, 1.3cqi, 19px)/1.32 var(--font-display);
    letter-spacing: 0;
  }
  .copy span,
  .deadline {
    font-size: 13.5px;
    color: var(--color-text-muted);
  }
  .next .copy span {
    text-wrap: pretty;
    line-height: 1.55;
  }
  .copy strong,
  h2 {
    letter-spacing: -0.02em;
  }
  .deadline {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    font-weight: 660;
    letter-spacing: 0;
  }
  .deadline :global(svg) {
    opacity: 0.72;
  }
  .late {
    color: var(--color-danger);
  }
  .change {
    grid-column: 1/-1;
  }
  .change {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
    font-size: 13px;
    min-height: 48px;
  }
  .change span,
  .change :global(svg) {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .change strong {
    font-weight: 660;
  }
  .change span + strong {
    flex: 1;
  }
  @media (hover: hover) {
    .next:hover::before,
    .counters a:hover {
      background: var(--color-interaction-hover);
    }
    .next:hover .deadline,
    .change:hover,
    .counters a:hover :global(svg) {
      color: var(--brand-text);
    }
    header a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  .brief :global([data-crm-press]):is(.counters a),
  .next:global([data-crm-press])::before {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .counters a,
    .counters b,
    .next::before,
    .next .copy {
      transition:
        color 0.16s ease,
        background 0.16s ease,
        translate 0.26s var(--ease-brand),
        scale 0.21s var(--ease-brand);
    }
    .next:global([data-crm-press]) .copy {
      translate: 3px;
      transition-duration: 65ms;
    }
    .counters a:global([data-crm-press]) b {
      scale: 0.91;
      transition-duration: 65ms;
    }
  }
  @container dashboard (width < 820px) {
    .brief {
      grid-template-columns: 100%;
      row-gap: 15px;
    }
    .counters a {
      justify-content: center;
      padding-inline: 5px;
      text-align: left;
    }
    .counters a + a {
      padding-left: 5px;
    }
    .next {
      grid-template-columns: 53px minmax(0, 1fr) auto;
      gap: 12px;
      min-height: 70px;
      padding: 11px 0;
    }
    .next + .next::after {
      left: 65px;
    }
    .next .copy span {
      font-size: 13px;
    }
    .deadline {
      gap: 2px;
    }
    header {
      margin: 0;
    }
    .change {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 22px;
      gap: 3px;
    }
    .change :is(span, strong) {
      grid-column: 1;
    }
    .change :global(svg) {
      grid-area: 1/2/4/3;
    }
  }
  @container dashboard (width < 325px) {
    .counters a {
      font-size: 12px;
    }
    .counters b {
      font-size: 28px;
    }
    .counters span {
      gap: 6px;
    }
    header a {
      font-size: 12px;
    }
    .brief h2 {
      font-size: 21px;
    }
    .next {
      gap: 10px;
    }
    .next .copy span {
      font-size: 12px;
    }
    .deadline :global(svg) {
      display: none;
    }
  }

  @media (max-height: 810px) {
    @container dashboard (width >= 820px) {
      .brief {
        row-gap: 6px;
        column-gap: clamp(28px, 3cqi, 56px);
      }
      .next {
        min-height: 58px;
        padding: 6px 0;
      }
      .counters {
        margin-top: 5px;
      }
      .counters a {
        padding-block: 5px;
      }
      .counters b {
        font-size: clamp(29px, 2.4cqi, 35px);
      }
      .agenda h2 {
        font-size: 23px;
      }
      header {
        margin: 0;
      }
      .results :global(.snapshot) {
        padding-block: 10px;
      }
    }
  }
  .counters a:has(b.long) :global(svg) {
    display: none;
  }
  @container dashboard (width<492px) {
    .counters a b.long {
      font-size: clamp(23px, 6.6cqi, 31px);
    }
  }
</style>
