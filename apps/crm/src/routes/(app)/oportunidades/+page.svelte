<script lang="ts">
  import { AlertCircle, ChevronRight, Inbox, SlidersHorizontal } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import OpportunityConversation from './OpportunityConversation.svelte';
  import type { OpportunityFilter } from '@anm/types';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const filters: { value: OpportunityFilter; label: string }[] = [
    { value: 'abertas', label: 'Abertas' },
    { value: 'minhas', label: 'As minhas' },
    { value: 'sem-responsavel', label: 'Sem responsável' },
    { value: 'atrasadas', label: 'Em atraso' },
    { value: 'encerradas', label: 'Encerradas' },
  ];
  const dates = new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Lisbon',
  });
  const href = (filter: OpportunityFilter, page = 1, id?: string) =>
    crmPath(
      '/oportunidades?' +
        new URLSearchParams({
          filtro: filter,
          ...(page > 1 && { pagina: String(page) }),
          ...(id && { id }),
        }),
    );
  const back = $derived(href(data.filter, data.list.page));
  const detail = $derived(
    data.selected ? href(data.filter, data.list.page, data.selected.id) : back,
  );
  const pages = $derived(Math.min(5000, Math.ceil(data.list.total / data.list.pageSize)));
  let queueScroll: HTMLDivElement | undefined = $state();
  let previousPage = '';

  $effect(() => {
    const listPage = `${data.filter}/${data.list.page}`;
    const selected = data.list.items.some((item) => item.id === data.selected?.id);
    if (!queueScroll?.clientHeight || queueScroll.scrollHeight <= queueScroll.clientHeight) return;
    if (previousPage !== listPage) {
      queueScroll.scrollTop = 0;
      previousPage = listPage;
    }
    if (!selected) return;
    const row = queueScroll.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    if (!row) return;
    const pane = queueScroll.getBoundingClientRect();
    // Reveal a deeply linked selection without moving the document or keyboard focus.
    if (row.top < pane.top) queueScroll.scrollTop += row.top - pane.top;
    else if (row.bottom > pane.bottom) queueScroll.scrollTop += row.bottom - pane.bottom;
  });
</script>

<svelte:head><title>Oportunidades | Auto Nunes Martins</title></svelte:head>

<section class="list-frame workspace" class:reading={!!data.selected}>
  <header class="page-heading">
    <PageTitle text="Oportunidades" />
    {#if data.currentUser?.role === 'ADMIN'}
      <Button variant="outline" size="lg" href={crmPath('/definicoes/oportunidades')}>
        <SlidersHorizontal size={16} aria-hidden="true" /> Definições
      </Button>
    {/if}
  </header>

  <div class="workspace-layout">
    <section class="queue" aria-label="Caixa de oportunidades">
      <nav class="filters" aria-label="Filtrar oportunidades">
        {#each filters as filter (filter.value)}
          <a
            href={href(filter.value)}
            aria-current={data.filter === filter.value ? 'page' : undefined}
          >
            {filter.label}
          </a>
        {/each}
      </nav>
      <p class="count">
        {data.list.total}
        {data.list.total === 1 ? 'oportunidade' : 'oportunidades'}
      </p>
      {#if data.list.items.length}
        <div class="queue-scroll" bind:this={queueScroll}>
          <ul class="queue-list" aria-label="Pedidos">
            {#each data.list.items as item (item.id)}
              <li>
                <a
                  class="queue-item"
                  href={href(data.filter, data.list.page, item.id)}
                  aria-current={item.id === data.selected?.id ? 'page' : undefined}
                >
                  <span class="item-body">
                    <span class="item-row">
                      <strong>{item.buyerName}</strong>
                      <time datetime={item.lastActivity}
                        >{dates.format(new Date(item.lastActivity))}</time
                      >
                    </span>
                    <span class="subject">{item.subject}</span>
                    <span class="item-meta">
                      <span>{item.vehicleLabel ?? 'Sem viatura associada'}</span>
                      <span class="item-owner">
                        {#if item.owner}<StaffAvatar
                            name={item.owner.name}
                            imageUrl={item.owner.imageUrl}
                            size={24}
                          />{/if}
                        {item.owner?.name ?? 'Sem responsável'}
                      </span>
                    </span>
                    <span class="item-status">
                      <span class="stage"
                        >{item.state === 'LOST'
                          ? 'Perdida'
                          : item.state === 'WON'
                            ? 'Ganha'
                            : item.state === 'VOID'
                              ? 'Venda sem efeito'
                              : item.stage.name}</span
                      >
                      {#if item.overdue}<span class="attention"
                          ><AlertCircle size={13} aria-hidden="true" /> Em atraso</span
                        >{/if}
                      {#if item.needsReply && item.state === 'OPEN'}<span class="reply"
                          ><span></span>A responder</span
                        >{/if}
                      {#if item.hasEmail === false}<span class="no-contact"
                          >Sem email disponível</span
                        >{/if}
                    </span>
                  </span>
                  <ChevronRight class="item-chevron" size={16} aria-hidden="true" />
                </a>
              </li>
            {/each}
          </ul>
        </div>
      {:else}
        <div class="empty">
          <Inbox size={25} aria-hidden="true" />
          <p>Sem oportunidades neste filtro.</p>
          {#if data.filter !== 'abertas'}<a href={href('abertas')}>Ver oportunidades abertas</a
            >{/if}
        </div>
      {/if}
      {#if data.list.page > 1 || data.list.page < pages}
        <nav class="pagination" aria-label="Páginas de oportunidades">
          {#if data.list.page > 1}<a href={href(data.filter, data.list.page - 1)}>Anterior</a>{/if}
          <span>Página {data.list.page} de {Math.max(1, pages)}</span>
          {#if data.list.page < pages}<a href={href(data.filter, data.list.page + 1)}>Seguinte</a
            >{/if}
        </nav>
      {/if}
    </section>

    {#if data.selected}
      {#key data.selected.id}
        <OpportunityConversation
          item={data.selected}
          options={data.options}
          {back}
          {detail}
          {form}
          draftId={data.draftId}
          vehicles={data.vehicles}
          vehicleQuery={data.vehicleQuery}
          history={data.history}
          startReply={data.startReply}
        />
      {/key}
    {/if}
  </div>
</section>

<style>
  .workspace {
    min-width: 0;
    padding-block: 32px 48px;
    container: opportunities / inline-size;
  }
  .page-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin-bottom: 24px;
  }
  .reading .workspace-layout {
    display: grid;
    grid-template-columns: minmax(276px, 1fr) minmax(0, 2fr);
    align-items: start;
    gap: clamp(16px, 2vw, 24px);
  }
  .queue {
    min-width: 0;
    background: var(--color-bg-elevated);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-panel, 0.85rem);
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 16px 16px 8px;
  }
  .filters a {
    display: grid;
    place-items: center;
    min-height: 44px;
    padding: 6px 12px;
    border-radius: 0.45rem;
    color: var(--color-text-muted);
    font-weight: 600;
    font-size: 14px;
  }
  .filters a[aria-current],
  .filters a:hover {
    background: color-mix(in srgb, var(--color-text) 8%, transparent);
    color: var(--color-text);
  }
  .count {
    margin: 0;
    padding: 4px 20px 12px;
    font-size: 14px;
    color: var(--color-text-muted);
  }
  .queue-list {
    display: grid;
    gap: 4px;
    list-style: none;
    padding: 6px 8px 8px;
    margin: 0;
    border-top: 1px solid var(--color-border);
  }
  .queue-item {
    display: flex;
    align-items: center;
    color: var(--color-text);
    gap: 12px;
    padding: 16px 16px 16px 18px;
    border: 1px solid var(--color-border);
    border-inline-start: 3px solid transparent;
    border-radius: var(--radius-card);
    overflow-wrap: anywhere;
  }
  @media (hover: hover) and (pointer: fine) {
    .queue-item:hover {
      background: color-mix(in srgb, var(--color-red) 6%, transparent);
    }
  }
  .queue-item:focus-visible,
  .filters a:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: -2px;
  }
  .queue-item[aria-current] {
    background: color-mix(in srgb, var(--color-red) 9%, transparent);
    border-inline-start-color: var(--color-red);
  }
  .item-body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }
  .item-row,
  .item-status {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 5px 9px;
  }
  .item-row {
    justify-content: space-between;
  }
  .item-row strong {
    font-size: 17px;
  }
  .item-row time,
  .item-meta {
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .item-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }
  .item-owner {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    gap: 6px;
  }
  .subject {
    font-size: 15px;
    margin: 3px 0 5px;
  }
  .item-status {
    margin-top: 9px;
    font-size: 13px;
    font-weight: 650;
  }
  .stage {
    border: 1px solid var(--color-border-strong);
    border-radius: 2rem;
    padding: 2px 8px;
  }
  .attention,
  .reply {
    display: inline-flex;
    gap: 0.26rem;
    align-items: center;
  }
  .attention {
    color: var(--color-danger);
  }
  .no-contact {
    color: var(--color-text-muted);
  }
  .reply {
    color: var(--color-info);
  }
  .reply span {
    height: 0.38rem;
    width: 0.38rem;
    border-radius: 100%;
    background: currentColor;
  }
  .queue-item :global(.item-chevron) {
    color: var(--color-text-muted);
    flex: none;
  }
  .empty {
    color: var(--color-text-muted);
    display: grid;
    align-content: center;
    justify-items: center;
    text-align: center;
    padding: 24px;
    gap: 10px;
    min-height: 200px;
    border-top: 1px solid var(--color-border);
    font-size: 16px;
  }
  .empty a,
  .pagination a {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }
  .pagination {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem 1rem;
    justify-content: center;
    align-items: center;
    min-height: 3rem;
    padding: 0.4rem;
    border-top: 1px solid var(--color-border);
    font-size: 14px;
  }
  @container opportunities (min-width: 760px) {
    .workspace:not(.reading) .item-body {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 1fr);
      align-items: center;
      gap: 12px 20px;
    }
    .workspace:not(.reading) :is(.item-row, .item-meta) {
      display: grid;
      gap: 3px;
    }
    .workspace:not(.reading) :is(.subject, .item-status) {
      margin: 0;
    }
  }
  @container opportunities (max-width: 799px) {
    .reading .workspace-layout {
      display: block;
    }
    .reading .queue,
    .reading .page-heading {
      display: none;
    }
  }
  @media (max-width: 767px) {
    .workspace {
      padding-block: 18px 24px;
    }
    .page-heading {
      margin-bottom: 16px;
    }
  }
  @media (min-width: 768px) and (pointer: fine) {
    .queue-scroll {
      max-block-size: max(180px, calc(100dvh - 180px));
      overflow: auto;
      overscroll-behavior-y: contain;
      scrollbar-gutter: stable;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .queue-item,
    .filters a {
      transition:
        background-color 140ms,
        border-color 140ms,
        color 140ms;
    }
    .queue-item :global(.item-chevron) {
      transition:
        transform 140ms,
        color 140ms;
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .queue-item:hover :global(.item-chevron) {
      transform: translateX(2px);
      color: var(--color-text);
    }
  }
  .queue-item:active {
    background: color-mix(in srgb, var(--color-red) 13%, transparent);
  }
  @media (max-width: 385px) {
    .filters {
      gap: 0.1rem;
      padding-inline: 0.5rem;
    }
    .filters a {
      padding-inline: 9px;
    }
  }
</style>
