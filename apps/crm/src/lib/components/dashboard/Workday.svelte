<script lang="ts">
  import { ArrowUpRight, ArrowRight, ChevronRight, RefreshCw, CalendarCheck } from 'lucide-svelte';
  import type { Workday, TodayTaskRow, RecentActivityRow } from '$lib/server/dashboard';
  import { formatEUR } from '$lib/utils/format';
  import { crmPath } from '$lib/paths';
  import { activityHref } from '$lib/activity/activityNavigation';
  let {
    day,
    personal,
    tasks,
    changes,
    refresh,
    refreshing,
  }: {
    day: Workday | null;
    personal: boolean;
    tasks: TodayTaskRow[];
    changes: RecentActivityRow[];
    refresh: () => void;
    refreshing: boolean;
  } = $props();
  const request = $derived(day?.requests?.[0]);
  const open = $derived(crmPath('/oportunidades?filtro=' + (personal ? 'minhas' : 'abertas')));
  const delivery = $derived(day?.deliveries?.[0]);
  const date = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const deadline = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const agenda = $derived(
    tasks.filter((task) => !day?.requests?.slice(0, 3).some((row) => row.followUp?.id === task.id)),
  );
  const task = $derived(agenda[0]);
  const urgent = $derived(request?.overdue && request.followUp);
  const title = $derived(
    urgent || request?.dueToday
      ? request?.followUp?.title
      : request?.needsReply
        ? request.subject
        : (request?.followUp?.title ?? request?.subject),
  );
  const docs: Record<string, string> = {
    financing: 'financiamento',
    docs: 'documentos',
    registration: 'registo',
    imt: 'IMT',
  };
  const change = $derived(
    changes.find(
      (row) => activityHref(row) && row.entityId !== task?.id && row.entityId !== delivery?.id,
    ),
  );
</script>

<section class="brief" aria-label="Prioridades do dia">
  <div class="lead">
    {#if !day}
      <h2>Os pedidos não estão disponíveis.</h2>
      <button class="call" disabled={refreshing} onclick={refresh}
        ><RefreshCw size={17} />{refreshing ? 'A atualizar…' : 'Tentar novamente'}</button
      >
    {:else if request}
      <div class="focus" class:with-photo={!!request.stock?.photo}>
        {#if request.stock?.photo}
          <div class="exposure">
            <img
              src={request.stock.photo}
              alt={request.vehicleLabel || ''}
              width="508"
              height="337"
              fetchpriority="high"
            />
          </div>
        {/if}
        <div class="lead-copy">
          <div class="rubric" class:late={!!urgent}>
            {#if urgent}Em atraso · {deadline.format(new Date(urgent.dueDate!))}
            {:else if request.dueToday}Compromisso de hoje
            {:else if request.needsReply}À espera de resposta
            {:else if request.followUp?.dueDate}Prazo · {deadline.format(
                new Date(request.followUp.dueDate),
              )}
            {:else}Próximo contacto{/if}
          </div>
          <h2>{title || 'Ver pedido'}</h2>
          <p class="buyer">{request.buyerName}</p>
          <p class="model">
            {request.vehicleLabel || 'Sem viatura associada'}{#if request.stock?.plate}
              <span>&nbsp;· {request.stock.plate}</span>{/if}
          </p>
        </div>
        <div class="decide">
          <a class="call" href={open + '&id=' + request.id}
            >{request.followUp
              ? 'Ver compromisso'
              : request.needsReply
                ? 'Preparar resposta'
                : 'Abrir pedido'}<ArrowRight size={18} /></a
          >
          {#if !personal}<span
              >{request.owner?.name ? 'A cargo de ' + request.owner.name : 'Sem responsável'}</span
            >{/if}
        </div>
      </div>
      <div class="more">
        <a class="heading" href={open}
          >{personal ? 'Os meus pedidos' : 'Pedidos em aberto'} <b>{day.open}</b><ArrowUpRight
            size={17}
          /></a
        >
        {#each day.requests.slice(1, 3) as row}
          <a class="line" href={open + '&id=' + row.id}>
            <span><strong>{row.buyerName}</strong> {row.vehicleLabel || row.subject}</span>
            <span
              >{row.followUp?.title ||
                (row.needsReply ? row.subject : 'Ver pedido')}{#if row.dueToday}<small>Hoje</small
                >{/if}</span
            >
            <ChevronRight size={16} />
          </a>
        {/each}
      </div>
    {:else}
      <div class="rubric">{personal ? 'Os meus pedidos' : 'Atendimento'}</div>
      <h2>{personal ? 'Sem pedidos atribuídos' : 'Sem pedidos em aberto'}</h2>
      <a class="call" href={crmPath('/oportunidades?filtro=sem-responsavel')}
        >Ver pedidos sem responsável<ArrowRight size={18} /></a
      >
    {/if}
  </div>
  <aside>
    {#if !personal && day}
      <a class="heading" href={crmPath('/vendas')}>Próximas entregas<ArrowUpRight size={17} /></a>
      {#each day.deliveries?.slice(0, 3) ?? [] as sale}
        <a class="delivery" href={crmPath('/vendas/' + sale.id)}>
          <div>
            <strong>{sale.vehicle}</strong><time
              >{sale.deliveryDate ? date.format(new Date(sale.deliveryDate)) : 'Por marcar'}</time
            >
          </div>
          <p>{sale.customer}</p>
          {#if sale.documents?.length}<p class="attention">
              Falta confirmar {sale.documents.map((k) => docs[k] || k).join(', ')}
            </p>{/if}
          <p class="balance">
            {sale.remaining == null
              ? 'Rever recebimentos'
              : sale.remaining > 0
                ? formatEUR(sale.remaining / 100) + ' por receber'
                : sale.remaining < 0
                  ? 'Rever crédito de ' + formatEUR(-sale.remaining / 100)
                  : 'Saldo liquidado'}
          </p>
          {#if sale.lender != null && sale.lender > 0}<p>
              Inclui {formatEUR(sale.lender / 100)} da financeira
            </p>{/if}
        </a>
      {:else}
        <p>Sem entregas pendentes.</p>
      {/each}
    {:else}
      <a class="heading" href={crmPath('/tarefas')}>Outras tarefas<CalendarCheck size={18} /></a>
      {#each agenda.slice(0, 3) as row}
        <a class="delivery" href={crmPath('/tarefas/' + row.id + '/editar')}
          ><strong
            >{row.opportunity && row.opportunity.state !== 'OPEN'
              ? 'Rever tarefa · '
              : ''}{row.title}</strong
          >
          <p>{row.dueDate ? 'Prazo · ' + date.format(new Date(row.dueDate)) : 'Sem prazo'}</p></a
        >
      {:else}<a class="line" href={crmPath('/tarefas/nova')}>Criar tarefa<ArrowRight size={16} /></a
        >{/each}
    {/if}
    {#if change}<a class="change" href={activityHref(change)}>
        <div class="rubric">Atividade recente</div>
        <p>{change.message}</p>
        <small>{change.actor?.name ?? 'Equipa'} · {date.format(new Date(change.createdAt))}</small>
      </a>{/if}
  </aside>
</section>

<style>
  .brief {
    display: grid;
    grid-template-columns: minmax(0, 1.9fr) minmax(290px, 1fr);
    gap: clamp(24px, 3.8cqi, 64px);
    font-size: 14px;
    line-height: 1.45;
    overflow-wrap: anywhere;
    align-items: start;
  }
  .lead,
  aside {
    min-width: 0;
  }
  .focus {
    isolation: isolate;
    position: relative;
    display: grid;
    align-content: space-between;
    background: linear-gradient(115deg, #16191e, #2f3742);
    color: white;
    overflow: hidden;
    border-radius: 10px;
    padding: clamp(20px, 2.4cqi, 36px);
    gap: 26px;
    min-height: clamp(262px, 24cqi, 390px);
    margin-bottom: 20px;
  }
  .exposure {
    position: absolute;
    inset: 0 0 0 41%;
    z-index: -1;
    mask-image: linear-gradient(90deg, transparent 0%, black 42%);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 55% center;
  }
  .exposure::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(to top, #14181fe8 1%, transparent 42%),
      linear-gradient(to right, #1a1f26aa, transparent 60%);
  }
  .rubric {
    color: var(--color-text-muted);
    font: 600 12px/1.35 var(--font-sans);
  }
  .focus .rubric {
    font-weight: 550;
    color: #d9e0e8;
    letter-spacing: 0.015em;
  }
  .focus .late {
    color: #ff979d;
  }
  .with-photo .lead-copy {
    width: 55%;
  }
  h2 {
    font: 700 clamp(30px, 3cqi, 49px)/1.05 var(--font-display);
    letter-spacing: -0.03em;
    margin: 10px 0 18px;
    text-wrap: balance;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    padding-bottom: 0.06em;
  }
  .buyer {
    font: 600 clamp(15px, 1.3cqi, 19px)/1.35 var(--font-sans);
  }
  .model span {
    display: inline-block;
    white-space: nowrap;
  }
  .line,
  .delivery p,
  small,
  aside > p {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .model {
    color: #cdd4db;
    font-size: 13px;
    margin-top: 3px;
  }
  .decide {
    display: flex;
    align-items: center;
    gap: 12px 20px;
    flex-wrap: wrap;
  }
  .decide > span {
    font-size: 12px;
    color: #e3e9ee;
  }
  .with-photo .decide {
    width: 55%;
  }
  .call {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 20px;
    min-height: 46px;
    color: white;
    background: #d60919;
    padding: 0 18px;
    font: 600 14px var(--font-sans);
    border-radius: var(--radius-btn);
  }
  .call:hover {
    background: #bb0d1a;
  }
  .call:global([data-crm-press]) {
    background: #990819;
    opacity: 1;
  }
  .heading,
  .delivery div,
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .heading {
    min-height: 47px;
    font: 750 22px/1.2 var(--font-display);
    letter-spacing: -0.02em;
    border-bottom: 1px solid var(--color-border-strong);
    padding-bottom: 6px;
  }
  .heading b {
    color: var(--color-text-muted);
    font-size: 17px;
  }
  .heading :global(svg) {
    margin-left: auto;
    color: var(--color-red-soft);
  }
  .line,
  .delivery,
  .change {
    padding: 14px 0;
    border-bottom: 1px solid var(--color-border);
    min-height: 50px;
  }
  .line span {
    display: grid;
    gap: 3px;
  }
  .line span + span {
    margin-left: auto;
    text-align: right;
    font-size: 13px;
    max-width: 48%;
  }
  strong {
    font: 600 15px/1.3 var(--font-sans);
    color: var(--color-text);
    letter-spacing: -0.01em;
  }
  .line :global(svg) {
    flex: none;
  }
  .delivery,
  .change {
    display: grid;
    gap: 4px;
  }
  time {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .delivery .balance {
    font: 650 15px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    margin-top: 3px;
  }
  .delivery .attention {
    color: var(--color-warning);
  }
  .change {
    padding-top: 20px;
    border: 0;
  }
  .change p {
    font-weight: 550;
    margin-top: 3px;
  }
  .brief :is(a, button):focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: 3px;
  }
  @media (hover: hover) {
    .line:hover,
    .delivery:hover,
    .change:hover,
    .heading:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .brief a,
    .brief :global(svg) {
      transition:
        background 0.16s,
        translate 0.22s var(--ease-brand),
        scale 0.2s;
    }
    .brief a:hover :global(svg) {
      translate: 3px 0;
    }
    .brief a:global([data-crm-press]) :global(svg) {
      scale: 0.8;
      transition-duration: 0.065s;
    }
  }
  @container dashboard (max-width:1030px) {
    .brief {
      grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
    }
    .with-photo .lead-copy,
    .with-photo .decide {
      width: 62%;
    }
    .call {
      font-size: 13px;
      gap: 10px;
      padding-inline: 12px;
    }
    .exposure {
      left: 49%;
    }
  }
  @container dashboard (max-width:820px) {
    .brief {
      grid-template-columns: minmax(0, 1fr);
    }
    .exposure {
      left: 43%;
    }
    .with-photo .lead-copy {
      width: 55%;
    }
  }
  @container dashboard (max-width:540px) {
    .brief {
      gap: 20px;
    }
    .focus {
      min-height: 0;
      padding: 18px;
      gap: 16px;
      margin-bottom: 12px;
    }
    .lead-copy,
    .with-photo .lead-copy,
    .with-photo .decide {
      width: 100%;
    }
    .exposure {
      inset: 0 0 auto auto;
      width: 46%;
      height: clamp(110px, 35cqi, 165px);
      mask-image: linear-gradient(90deg, transparent, black 43%);
    }
    .exposure {
      mask-image:
        linear-gradient(90deg, transparent, black 43%),
        linear-gradient(to top, transparent, black 42%);
      mask-composite: intersect;
    }
    .exposure::after {
      background: linear-gradient(to right, #1a1e2380, transparent 58%);
    }
    .focus .rubric {
      font-size: 12px;
    }
    .with-photo .rubric,
    .with-photo h2 {
      width: 60%;
    }
    h2 {
      font-size: clamp(23px, 6.6cqi, 32px);
      line-height: 1.04;
      margin: 7px 0 12px;
      line-clamp: 4;
      -webkit-line-clamp: 4;
      text-wrap: pretty;
    }
    .with-photo h2 {
      min-height: 2.08em;
    }
    .with-photo .buyer {
      width: 65%;
    }
    .model {
      font-size: 12px;
    }
    .buyer {
      font-size: 14px;
    }
    .decide {
      flex-wrap: nowrap;
      gap: 10px;
    }
    .decide > span {
      font-size: 11px;
      max-width: 33%;
    }
    .call {
      justify-content: space-between;
      font-size: 13px;
      gap: 8px;
      padding-inline: 12px;
      flex-shrink: 0;
    }
    .heading {
      font-size: 20px;
      min-height: 44px;
    }
    .line,
    .delivery {
      padding-block: 12px;
    }
    .line span + span {
      max-width: 39%;
    }
  }
  @container dashboard (max-width:340px) {
    .focus {
      padding: 14px;
      gap: 13px;
    }
    .focus .rubric {
      font-size: 11px;
    }
    .with-photo .rubric,
    .with-photo h2 {
      width: 64%;
    }
    .exposure {
      width: 42%;
    }
    .decide .call {
      font-size: 12px;
      padding-inline: 10px;
    }
  }
</style>
