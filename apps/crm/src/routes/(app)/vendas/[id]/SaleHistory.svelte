<script lang="ts">
  import { humanEvent } from '$lib/activity/humanEvent';
  import { invalidateAll } from '$app/navigation';
  import { ArrowRight, RefreshCw, Search, X } from 'lucide-svelte';
  import StaffSignature from '$lib/components/common/StaffSignature.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import { activityStyle } from '$lib/activity/activityPresentation';
  import { crmPath } from '$lib/paths';
  import type { PageData } from './$types';

  let { sale, timeline }: Pick<PageData, 'sale' | 'timeline'> = $props();
  const day = new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  });
  const time = new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Lisbon',
  });
  const trade = $derived(sale.tradeIn);
  let retrying = $state(false);
  let events = $state.raw<Awaited<PageData['timeline']>>();
  let refreshing = $state(true);
  // Keep the search, selection and last confirmed events in place during a save.
  $effect(() => {
    let active = true;
    refreshing = true;
    void timeline.then((result) => {
      if (!active) return;
      events = result;
      refreshing = false;
    });
    return () => {
      active = false;
    };
  });
  const scopes = [
    { id: 'all', name: 'Tudo' },
    { id: 'sale', name: 'Venda' },
    { id: 'vehicle', name: 'Viatura' },
  ] as const;
  type EventRow = Awaited<PageData['timeline']>['items'][number];
  let filter = $state<{ page: number; scope: (typeof scopes)[number]['id']; query: string }>({
    page: 1,
    scope: 'all',
    query: '',
  });
  let search = $state<HTMLInputElement>();
  const normalize = (text: string) =>
    text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').toLowerCase().trim();
  const matches = (row: EventRow, term: string) =>
    !term ||
    normalize(
      [
        row.message || activityStyle(row.type, row.semanticAction).label,
        row.actor?.name || 'Sistema',
        day.format(new Date(row.createdAt)),
        time.format(new Date(row.createdAt)),
        row.type === 'TRADE_IN_RECEIVED' ? (trade?.licensePlate ?? trade?.vin) : '',
      ].join(' '),
    ).includes(term);
  function reset(page: number) {
    filter = { page, scope: 'all', query: '' };
    search?.focus({ preventScroll: true });
  }
  async function retry() {
    if (retrying) return;
    retrying = true;
    try {
      await invalidateAll();
    } finally {
      retrying = false;
    }
  }
  const amountPattern = /(\d+(?:[. \u00a0\u202f]\d{3})*(?:,\d{1,2})?[ \u00a0\u202f]*€)/u;
  function byDate(items: Awaited<PageData['timeline']>['items']) {
    const groups: { date: string; rows: typeof items }[] = [];
    for (const row of items) {
      const date = day.format(new Date(row.createdAt));
      const last = groups[groups.length - 1];
      if (last?.date === date) last.rows.push(row);
      else groups.push({ date, rows: [row] });
    }
    return groups;
  }
</script>

{#snippet eventText(message: string)}
  {#each message.split(amountPattern) as part, index}{#if index % 2}<span class="event-amount"
        >{part}</span
      >{:else}{part}{/if}{/each}
{/snippet}

<section
  id="historico-do-negocio"
  aria-labelledby="history-label"
  tabindex="-1"
  aria-busy={refreshing}
>
  {#if !events}
    <h2 id="history-label">Histórico</h2>
    <div role="status" class="loading">
      <span class="sr-only">A carregar histórico…</span>
      {#each [1, 2, 3] as item (item)}<Skeleton height="58px" width="100%" />{/each}
    </div>
  {:else}
    {@const filterable =
      events.items.some((i) => i.entityType === 'vehicle') &&
      events.items.some((i) => i.entityType === 'sale')}
    {@const scope = filterable && filter.page === events.page ? filter.scope : 'all'}
    {@const query = filter.page === events.page ? filter.query : ''}
    {@const term = normalize(query)}
    {@const rows = events.items.filter(
      (item) => (scope === 'all' || item.entityType === scope) && matches(item, term),
    )}
    {@const total = scope === 'all' && !term ? events.total : rows.length}
    <header>
      <h2 id="history-label">
        Histórico
        {#if !events._error}
          <small aria-live="polite">
            {total}
            {total === 1 ? 'evento' : 'eventos'}{(term || scope !== 'all') && events.pageCount > 1
              ? ' nesta página'
              : ''}
          </small>
        {/if}
      </h2>
      {#if !events._error && (events.items.length > 1 || events.pageCount > 1 || query)}
        <div class="tools">
          <div class="finder">
            <Search size={17} aria-hidden="true" />
            <input
              bind:this={search}
              type="search"
              aria-label="Pesquisar por ação ou autor nesta página"
              placeholder={events.pageCount > 1 ? 'Pesquisar nesta página' : 'Ação ou autor'}
              value={query}
              oninput={(event) =>
                (filter = { page: events?.page ?? 1, scope, query: event.currentTarget.value })}
            />
            {#if query}
              <button
                type="button"
                class="erase"
                aria-label="Limpar pesquisa"
                onclick={() => {
                  filter.query = '';
                  search?.focus({ preventScroll: true });
                }}><X size={15} aria-hidden="true" /></button
              >
            {/if}
          </div>
          {#if filterable}
            <div
              role="group"
              aria-label="Filtrar o histórico nesta página"
              class="switcher"
              style:--position={scopes.findIndex((option) => option.id === scope)}
            >
              {#each scopes as opt (opt.id)}
                <button
                  type="button"
                  aria-pressed={scope === opt.id}
                  onclick={() => (filter = { page: events?.page ?? 1, scope: opt.id, query })}
                  >{opt.name}</button
                >
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </header>
    {#if events._error}
      <div role="alert">
        <p>{events._error}</p>
        {#if events._status === 401 || events._status === 403}
          <ErrorRecovery status={events._status} />
        {:else}
          <button type="button" disabled={retrying} onclick={retry}
            ><RefreshCw size={14} aria-hidden="true" />Tentar novamente</button
          >
        {/if}
      </div>
    {:else if !events.items.length}
      <p>Sem eventos registados para esta venda.</p>
    {:else if !rows.length}
      <div class="empty">
        <p>Sem eventos para esta pesquisa{events.pageCount > 1 ? ' nesta página' : ''}.</p>
        <button type="button" onclick={() => reset(events?.page ?? 1)}
          >Limpar pesquisa e filtros</button
        >
      </div>
    {:else}
      <div class="timeline">
        {#each byDate(rows) as group (group.date)}
          <div class="day">
            <h3>{group.date}</h3>
            <ol>
              {#each group.rows as item (item.id)}
                {@const style = activityStyle(item.type, item.semanticAction)}
                {@const Icon = style.icon}
                {@const received = item.type === 'TRADE_IN_RECEIVED' ? trade : null}
                {@const target =
                  received?.disposition === 'STOCK' ? received.resultingVehicleId : null}
                <li>
                  <time datetime={item.createdAt}>{time.format(new Date(item.createdAt))}</time>
                  <span class="symbol" aria-hidden="true" style:color={style.color}
                    ><Icon size={18} strokeWidth={1.75} /></span
                  >
                  <div class="message">
                    {#if target}
                      <a href={crmPath('/viaturas/' + target)}
                        >{@render eventText(humanEvent(item.message || style.label))}
                        {received?.licensePlate ?? received?.vin ?? ''}
                        <ArrowRight size={14} aria-hidden="true" /></a
                      >
                    {:else}
                      {@render eventText(
                        item.message || style.label,
                      )}{#if received?.licensePlate || received?.vin}
                        · {received?.licensePlate ?? received?.vin}{/if}
                    {/if}
                  </div>
                  <span class="who"><StaffSignature person={item.actor} size={26} /></span>
                  <span class="source"
                    >{item.entityType === 'vehicle'
                      ? 'Viatura'
                      : item.entityType === 'sale'
                        ? 'Venda'
                        : style.label}</span
                  >
                </li>
              {/each}
            </ol>
          </div>
        {/each}
      </div>
    {/if}
    {#if !events._error && events.pageCount > 1}
      <Pagination
        currentPage={events.page}
        totalPages={events.pageCount}
        total={events.total}
        pageSize={events.pageSize}
        pageParam="activityPage"
        anchor="historico-do-negocio"
        label="Paginação do histórico do negócio"
        compactPages
        touchLayout
      />
    {/if}
  {/if}
</section>

<style>
  section {
    min-width: 0;
  }
  header,
  h2,
  .tools,
  .finder,
  button,
  .empty,
  [role='alert'] {
    display: flex;
    align-items: center;
    gap: 8px 14px;
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
    margin-bottom: 18px;
  }
  h2 {
    align-items: baseline;
  }
  h2 small,
  .who,
  time,
  .source,
  p {
    font: 500 14px/1.5 var(--font-sans);
    color: var(--muted);
  }
  .tools {
    flex: 1;
    justify-content: end;
  }
  .finder {
    flex: 1;
    min-width: 185px;
    max-width: 320px;
    position: relative;
    flex-wrap: nowrap;
    gap: 0;
    color: var(--muted);
    border: var(--rule);
    border-radius: var(--crm-field-radius);
  }
  .finder > :global(svg) {
    position: absolute;
    left: 13px;
    pointer-events: none;
  }
  .finder input {
    width: 100%;
    padding-inline: 40px 42px;
    font: 470 14px/1.42 var(--font-sans);
    color: var(--color-text);
  }
  .finder input::-webkit-search-cancel-button {
    -webkit-appearance: none;
    display: none;
  }
  button {
    font: 575 14px/1.4 var(--font-sans);
    min-height: 44px;
    cursor: pointer;
  }
  .erase {
    position: absolute;
    right: 0;
    justify-content: center;
    width: 44px;
  }
  .switcher {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, minmax(76px, 1fr));
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    isolation: isolate;
  }
  .switcher::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc((100% - 6px) / 3);
    background: var(--color-bg-3);
    border: 1px solid var(--color-border);
    border-radius: max(3px, calc(var(--radius-btn) - 2px));
    z-index: -1;
    transform: translateX(calc(var(--position) * 100%));
  }
  .switcher button {
    color: var(--muted);
    justify-content: center;
    box-shadow: none;
    background: transparent;
  }
  .switcher button[aria-pressed='true'] {
    color: var(--color-text);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 16px;
    margin: 22px 0 8px;
    font: 625 16px/1.35 var(--font-sans);
  }
  h3::after {
    content: '';
    flex: 1;
    background: var(--color-border);
    height: 1px;
  }
  ol {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: grid;
    grid-template-columns: 52px 22px minmax(0, 1fr) clamp(155px, 21cqi, 260px) 68px;
    grid-template-areas: 'time icon text who type';
    align-items: center;
    gap: 9px 16px;
    padding: 12px 0;
  }
  li + li {
    border-top: 1px solid color-mix(in srgb, var(--color-border) 52%, transparent);
  }
  time {
    grid-area: time;
    font-variant-numeric: tabular-nums;
  }
  .symbol {
    grid-area: icon;
    display: flex;
    justify-content: center;
  }
  .source {
    grid-area: type;
    text-align: right;
  }
  .who {
    grid-area: who;
    min-width: 0;
  }
  .message {
    grid-area: text;
    min-width: 0;
    font: 525 16px/1.5 var(--font-sans);
  }
  .event-amount {
    display: inline-block;
    max-width: 100%;
    font-variant-numeric: tabular-nums;
  }
  a :global(svg) {
    display: inline;
  }
  .loading {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }
  @media (hover: hover) and (pointer: fine) {
    button:enabled:hover {
      color: var(--color-text);
    }
    a:hover,
    .empty button:hover,
    [role='alert'] button:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    input,
    button {
      transition:
        color 145ms var(--ease),
        border-color 145ms var(--ease);
    }
    .switcher::before {
      transition: transform 185ms var(--ease);
    }
  }
  @container sale (max-width:710px) {
    .tools {
      min-width: 100%;
    }
    .finder {
      max-width: none;
    }
    li {
      grid-template-columns: 46px minmax(0, 1fr) auto;
      grid-template-areas: 'time text text' '. who type';
      align-items: baseline;
      gap: 6px 12px;
    }
    .symbol {
      display: none;
    }
    .who {
      align-self: center;
    }
    .source {
      align-self: center;
    }
    .message {
      font-size: 15px;
    }
    header {
      gap: 12px;
      margin-bottom: 10px;
    }
    h3 {
      font-size: 15px;
    }
    time,
    .source,
    .who {
      font-size: 13px;
    }
  }
  @container sale (max-width:480px) {
    .switcher {
      width: 100%;
    }
    .finder input {
      font-size: 16px;
    }
  }
</style>
