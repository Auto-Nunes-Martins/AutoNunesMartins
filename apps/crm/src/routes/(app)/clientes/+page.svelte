<script lang="ts">
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { page } from '$app/state';
  import { untrack } from 'svelte';
  import {
    Search,
    ArrowDownWideNarrow,
    ChevronDown,
    X,
    UsersRound,
    UserRoundPlus,
    PhoneIncoming,
  } from 'lucide-svelte';
  import { brand } from '$lib/brand/config';
  import { crmPath } from '$lib/paths';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import CustomerTable from '$lib/components/customer/CustomerTable.svelte';
  import CustomerTableSkeleton from '$lib/components/customer/CustomerTableSkeleton.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
  const listView = $derived(data.listView);
  const navigation = filterNavigation(() => page.url);
  const scopes = [
    { id: undefined, label: 'Todos' },
    { id: 'requests', label: 'Com pedidos' },
    { id: 'delivery', label: 'Entregas' },
  ] as const;
  const modes = [
    { id: 'createdAt', label: 'Registos recentes', dir: 'desc' },
    { id: 'name', label: 'Nome de A a Z', dir: 'asc' },
    { id: 'lastContactDate', label: 'Contacto ou compra', dir: 'desc' },
  ] as const;
  const scope = $derived(data.filters.scope);
  const sorting = $derived(data.filters.sortBy ?? 'createdAt');
  const sortName = $derived(modes.find((x) => x.id === sorting)?.label);
  const hasFilters = $derived(!!scope || !!data.filters.q);
  let input = $state<HTMLInputElement>();
  let query = $state(untrack(() => data.filters.q ?? ''));
  let sent = $state<string[]>([]);
  $effect(() => {
    const value = data.filters.q ?? '';
    // Old responses should not replace text being typed.
    untrack(() => {
      const index = sent.indexOf(value);
      if (index >= 0) {
        sent = sent.slice(index + 1);
        return;
      }
      query = value;
      sent = [];
    });
  });
  function find(value: string) {
    query = value;
    sent = [...sent.slice(-30), value];
    navigation.set('q', value || undefined, true);
  }
  function order(by: string) {
    const next = modes.find((x) => x.id === by);
    if (next)
      navigation.setMany({
        sortBy: next.id === 'createdAt' ? undefined : next.id,
        sortDir: next.dir === 'desc' ? undefined : next.dir,
      });
  }
  function clear() {
    sent = [];
    query = '';
    navigation.clear();
    input?.focus();
  }
</script>

<svelte:head><title>Clientes · {brand.name}</title></svelte:head>
<section class="directory crm-composed">
  <header>
    <CollectionTitle title="Clientes"
      >{#await $listView.value ?? data.list}…{:then list}{list._error
          ? ''
          : $listView.switching
            ? '…'
            : list.total}{/await}</CollectionTitle
    >
    <div class="manage">
      <a
        class="call-in"
        href={crmPath('/oportunidades/novo')}
        aria-label="Novo pedido"
        title="Registar chamada ou visita, mesmo sem NIF"
        ><PhoneIncoming size={17} aria-hidden="true" />Novo pedido</a
      >
      <a class="person-add" href={crmPath('/clientes/novo')}
        ><UserRoundPlus size={18} aria-hidden="true" />Novo cliente</a
      >
    </div>
    <div class="export">
      <ExportMenu
        baseHref={crmPath('/clientes/export')}
        label="Exportar lista"
        extraQuery={page.url.search}
      />
    </div>
  </header>
  <nav aria-label="Pesquisar e filtrar clientes">
    <div class="search crm-lookup">
      <Search size={18} aria-hidden="true" />
      <input
        bind:this={input}
        type="search"
        aria-label="Pesquisar clientes por nome, NIF, telefone ou email"
        placeholder="Nome, NIF, telefone ou email"
        value={query}
        autocomplete="off"
        oninput={(e) => find(e.currentTarget.value)}
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) navigation.flush();
        }}
      />
      {#if query}<button
          type="button"
          class="erase"
          aria-label="Limpar pesquisa"
          title="Limpar pesquisa"
          onclick={() => {
            find('');
            input?.focus();
          }}><X size={17} aria-hidden="true" /></button
        >{/if}
    </div>
    <div
      class="crm-filter-line kinds"
      role="group"
      aria-label="Clientes a acompanhar"
      use:selectionTrack
    >
      {#each scopes as item}
        <button
          type="button"
          aria-pressed={scope === item.id}
          title={item.id === 'delivery'
            ? 'Clientes com entregas por marcar ou agendadas'
            : item.id === 'requests'
              ? 'Clientes com pedidos em aberto'
              : 'Todos os clientes'}
          onclick={() => navigation.set('scope', item.id)}>{item.label}</button
        >
      {/each}
    </div>
    <label class="sorting" class:changed={sorting !== 'createdAt'} title={'Ordenar · ' + sortName}>
      <ArrowDownWideNarrow size={19} aria-hidden="true" />
      <span>{sortName}</span><ChevronDown size={16} aria-hidden="true" />
      <select
        value={sorting}
        aria-label="Ordenar clientes"
        onchange={(e) => order(e.currentTarget.value)}
      >
        {#each modes as mode}<option value={mode.id}>{mode.label}</option>{/each}
      </select>
    </label>
  </nav>
  <ListFreshness snapshot={$listView} />
  <Panel results busy={$listView.updating} switching={$listView.switching} class="people-list">
    {#snippet header()}<span class="sr-only" aria-live="polite"
        >{#await $listView.value ?? data.list}A obter clientes…{:then list}{#if !list._error}{list.total}
            {list.total === 1 ? 'cliente' : 'clientes'}{/if}{/await}</span
      >{/snippet}
    {#await $listView.value ?? data.list}
      <CustomerTableSkeleton rows={6} />
    {:then list}
      {#if list._error}
        <div class="p-4">
          <InlineNotice title={list._error}
            >{#snippet actions()}<ErrorRecovery
                status={list._status ?? 503}
              />{/snippet}</InlineNotice
          >
        </div>
      {:else if list.items.length === 0}
        <EmptyState
          icon={UsersRound}
          title={data.filters.q
            ? 'Sem clientes com essa pesquisa'
            : scope === 'requests'
              ? 'Sem clientes com pedidos em aberto'
              : scope === 'delivery'
                ? 'Nenhuma entrega pendente'
                : 'Ainda não há clientes'}
          description={hasFilters
            ? 'Experimente outro nome, NIF ou contacto, ou volte à lista completa.'
            : 'Pode registar um pedido enquanto aguarda pelos dados do cliente.'}
        >
          {#snippet actions()}
            {#if hasFilters}<Button variant="outline" onclick={clear}>Ver todos os clientes</Button>
            {:else}<Button href={crmPath('/clientes/novo')}>Registar primeiro cliente</Button>{/if}
          {/snippet}
        </EmptyState>
      {:else}
        <CustomerTable items={list.items} />
        {#if list.totalPages > 1}<Pagination
            currentPage={list.page}
            totalPages={list.totalPages}
            total={list.total}
            pageSize={list.pageSize}
          />{/if}
      {/if}
    {/await}
  </Panel>
</section>

<style>
  .directory {
    color: var(--color-text);
    max-width: 1536px;
    min-width: 0;
    margin: 15px auto 38px;
    letter-spacing: 0;
    container: directory/inline-size;
  }
  header,
  nav,
  .manage,
  .manage a,
  .search,
  .sorting,
  .erase {
    display: flex;
    align-items: center;
  }
  header {
    gap: 15px;
    min-height: 48px;
    margin-bottom: 16px;
  }
  .manage {
    gap: 9px;
    margin-left: auto;
  }
  .manage a,
  .sorting {
    border-radius: 34px;
    gap: 8px;
    justify-content: center;
    min-height: 44px;
    padding: 8px 18px;
    font: 690 14px/1.26 var(--font-sans);
    background: var(--color-bg-1);
    cursor: pointer;
  }
  .manage .person-add {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .manage :global(svg) {
    flex: none;
  }
  .export :global(button) {
    border: 0 !important;
    min-height: 44px;
    background: transparent;
    font: 620 13px/1.3 var(--font-sans);
    color: var(--color-text-muted);
    border-radius: 32px !important;
  }
  nav {
    gap: 14px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .kinds {
    margin-right: auto;
    order: -1;
  }
  .search,
  .sorting {
    border-radius: 23px;
    background: var(--color-bg-1);
    color: var(--color-text-muted);
  }
  .search {
    height: 44px;
    flex: 0 1 32%;
    min-width: 285px;
    padding: 0 0 0 16px;
    gap: 10px;
  }
  .search input {
    padding: 0 6px 0 0;
    font: 530 15px/1.3 var(--font-sans);
    flex: 1;
    min-width: 0;
    color: var(--color-text);
    height: 44px;
    outline: none;
  }
  .search input::-webkit-search-cancel-button {
    appearance: none;
  }
  .search input::placeholder {
    color: var(--color-text-muted);
    opacity: 1;
  }
  .erase {
    min-height: 44px;
    min-width: 44px;
    justify-content: center;
    border-radius: 50%;
  }
  .sorting {
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    font-size: 13px;
    font-weight: 625;
    color: var(--color-text);
  }
  .sorting.changed {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  .directory .sorting select {
    position: absolute;
    inset: 0;
    cursor: pointer;
    width: 100%;
    height: 100%;
    opacity: 0;
  }
  .directory :is(.sorting, .search):focus-within,
  .manage a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .directory :global(.panel-surface.results.people-list) {
    border: 0 !important;
    box-shadow: none !important;
    background: transparent !important;
    border-radius: 0 !important;
  }
  @media (hover: hover) and (pointer: fine) {
    .manage .person-add:hover {
      background: var(--action);
      color: var(--action-ink);
    }
    .call-in:hover,
    .sorting:hover,
    .erase:hover,
    .export :global(button:hover) {
      background: var(--color-bg-3);
    }
  }
  header .manage a:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    .manage a,
    .manage a :global(svg),
    .sorting,
    .erase {
      transition:
        background 0.19s,
        color 0.2s,
        scale 0.2s var(--ease-brand);
    }
    .manage a:global([data-crm-press]) :global(svg) {
      scale: 0.86;
      transition-duration: 0.065s;
    }
  }
  @container directory (width < 933px) {
    .sorting {
      min-width: 44px;
      min-height: 44px;
      padding: 0;
    }
    .sorting span,
    .sorting :global(svg:nth-of-type(2)) {
      display: none;
    }
    .search {
      flex: 1;
      min-width: 0;
    }
    .export :global(button[aria-haspopup]) {
      padding: 0;
      font-size: 0;
      gap: 0;
      min-width: 44px;
    }
    .export :global(button[aria-haspopup] svg) {
      height: 19px;
      width: 19px;
    }
    .export :global(button[aria-haspopup] svg + svg) {
      display: none;
    }
    header {
      gap: 7px;
    }
  }
  @container directory (width < 714px) {
    header {
      flex-wrap: wrap;
      justify-content: space-between;
      margin-bottom: 10px;
      gap: 10px;
    }
    .manage {
      order: 2;
      width: 100%;
      gap: 8px;
    }
    .manage a {
      flex: 1;
      padding-inline: 5px;
      font-size: 13.5px;
    }
  }
  @container directory (width < 740px) {
    nav {
      display: grid;
      grid-template-columns: 1fr 44px;
      gap: 5px 8px;
      margin-bottom: 6px;
    }
    .search {
      min-width: 0;
      padding-left: 13px;
      gap: 8px;
    }
    .search input {
      font-size: 16px;
    }
    .search input::placeholder {
      font-size: 14px;
    }
    .kinds {
      grid-column: span 2;
      order: 2;
      display: flex;
      justify-content: space-between;
      max-width: 480px;
      gap: 8px;
      width: 100%;
    }
    .kinds button {
      padding: 0;
      font-size: clamp(12.5px, 3.55vw, 14px);
      letter-spacing: 0;
    }
  }
  @media (max-width: 767px) {
    .directory {
      margin-top: 11px;
    }
  }
  @container directory (width < 357px) {
    .manage a {
      font-size: 13px;
      gap: 6px;
    }
    .search {
      padding-left: 12px;
      gap: 7px;
    }
    .search input::placeholder {
      font-size: 13px;
    }
    .kinds button {
      font-size: 12.5px;
    }
  }
</style>
