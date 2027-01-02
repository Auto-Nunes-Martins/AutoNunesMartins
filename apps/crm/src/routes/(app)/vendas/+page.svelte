<script lang="ts">
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { page } from '$app/state';
  import { Receipt, KeyRound, ChartNoAxesCombined } from 'lucide-svelte';
  import { brand } from '$lib/brand/config';
  import { crmPath } from '$lib/paths';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import Button from '$lib/components/common/Button.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import CollectionScope from './CollectionScope.svelte';
  import DealRows from './DealRows.svelte';
  import ResultsOverview from './ResultsOverview.svelte';
  import SalesControls from './SalesControls.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const listView = $derived(data.listView);
  const navigation = filterNavigation(() => page.url);
  const filters = $derived(data.filters);
  const followUp = $derived(filters.followUp === '1');
  const filtered = $derived(
    !!(
      filters.q ||
      filters.websiteContact ||
      filters.origin ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.balance ||
      filters.deliveryStatus
    ),
  );
  const schedule = $derived(
    filters.deliveryStatus === 'SCHEDULED' && !filters.q && !filters.balance,
  );
  function clear() {
    navigation.clear(followUp ? {} : { vista: 'analise' });
  }
</script>

<svelte:head><title>Vendas · {brand.name}</title></svelte:head>
<section class="sales crm-composed">
  <header>
    <CollectionTitle title="Vendas"
      >{#await $listView.value ?? data.list}…{:then list}{list._error
          ? ''
          : $listView.switching
            ? '…'
            : list.total}{/await}</CollectionTitle
    >
    <div
      class="crm-switch crm-mode view-mode"
      use:selectionTrack
      role="group"
      aria-label="Leitura das vendas"
    >
      <button
        type="button"
        aria-pressed={followUp}
        onclick={() => navigation.set('vista', 'acompanhamento')}
        ><KeyRound size={17} aria-hidden="true" />Acompanhar</button
      >
      <button
        type="button"
        aria-pressed={!followUp}
        onclick={() => navigation.set('vista', 'analise')}
        ><ChartNoAxesCombined size={17} aria-hidden="true" />Resultados</button
      >
    </div>
  </header>
  <SalesControls
    {filters}
    {navigation}
    active={filtered}
    onclear={clear}
    updating={!!$listView.switching}
  />
  <ListFreshness snapshot={$listView} />
  <Panel class="sales-report" results busy={$listView.updating} switching={!!$listView.switching}>
    {#snippet header()}
      {#await $listView.value ?? data.list}
        <div class="waiting"><Skeleton width="100%" height="88px" /></div>
      {:then list}
        {#if !list._error}
          {#if followUp && list.collections}
            <CollectionScope
              figures={list.collections}
              chosen={filters.balance}
              busy={!!$listView.switching}
              switchTo={(key) => navigation.set('balance', key)}
            />
          {:else if !followUp && list.total}
            <ResultsOverview
              totals={list.totals}
              {filters}
              busy={!!$listView.switching}
              onorder={(sortBy, sortDir) =>
                navigation.setMany({ sortBy, sortDir, vista: 'analise' })}
            />
          {/if}
        {/if}
      {/await}
    {/snippet}
    {#await $listView.value ?? data.list}
      {#each [0, 1, 2, 3, 4] as row (row)}
        <div class="placeholder">
          <Skeleton height="65px" width="86px" />
          <div><Skeleton height="18px" width="63%" /><Skeleton width="40%" height="15px" /></div>
        </div>
      {/each}
    {:then list}
      {#if list._error}
        <div class="p-4">
          <InlineNotice title={list._error}
            >{#snippet actions()}<ErrorRecovery
                status={list._status ?? 503}
              />{/snippet}</InlineNotice
          >
        </div>
      {:else if !list.items.length}
        <EmptyState
          icon={Receipt}
          title={schedule
            ? 'Sem entregas agendadas'
            : filters.balance === 'DUE'
              ? 'Sem saldos por receber confirmados'
              : filters.balance === 'UNVERIFIED'
                ? 'Sem saldos por confirmar'
                : filters.balance === 'CREDIT'
                  ? 'Sem créditos a rever'
                  : filtered
                    ? 'Nenhuma venda encontrada'
                    : 'Ainda não há vendas'}
          description={schedule
            ? 'Consulte as entregas que ainda faltam marcar ou altere os filtros.'
            : filtered
              ? 'Altere a pesquisa ou os filtros para ver outras vendas.'
              : 'Registe a primeira venda a partir de uma viatura disponível.'}
        >
          {#snippet actions()}
            {#if schedule}<Button href={crmPath('/vendas?deliveryStatus=PENDING')}
                >Entregas por marcar</Button
              >{/if}
            {#if filtered}<Button variant="outline" onclick={clear}>Limpar filtros</Button>
            {:else}<Button href={crmPath('/viaturas')}>Ver viaturas</Button>{/if}
          {/snippet}
        </EmptyState>
      {:else}
        <DealRows items={list.items} {followUp} />
        {#if list.totalPages > 1}
          <Pagination
            currentPage={list.page}
            totalPages={list.totalPages}
            total={list.total}
            pageSize={list.pageSize}
            compactPages
            touchLayout
          />
        {/if}
      {/if}
    {/await}
  </Panel>
</section>

<style>
  .sales {
    container: sales/inline-size;
    min-width: 0;
    max-width: 1536px;
    margin: 15px auto 42px;
    letter-spacing: 0;
    color: var(--color-text);
  }
  header,
  .placeholder {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  header {
    gap: 10px 24px;
    flex-wrap: wrap;
    min-height: 48px;
    margin-bottom: 16px;
  }
  .sales :global(.panel-surface.results.sales-report) {
    border: 0 !important;
    box-shadow: none !important;
    background: transparent !important;
    border-radius: 0 !important;
  }
  .waiting {
    margin: 12px 0;
  }
  .placeholder {
    padding: 10px 0;
  }
  .placeholder > div {
    display: grid;
    gap: 9px;
    flex: 1;
  }
  @container sales (max-width:600px) {
    header {
      justify-content: space-between;
      min-height: 44px;
      margin-bottom: 10px;
      gap: 5px;
    }
    .view-mode {
      margin-left: auto;
    }
    .view-mode {
      gap: 0;
    }
    .view-mode button {
      font-size: 13px;
      padding: 0 9px;
    }
    .view-mode :global(svg) {
      display: none;
    }
  }
  @container sales (max-width:345px) {
    .view-mode button {
      font-size: 12px;
      padding: 0 6px;
    }
  }
  @media (max-width: 767px) {
    .sales {
      margin-top: 11px;
    }
  }
  @container sales (max-width:314px) {
    .view-mode {
      flex: 1 0 max-content;
    }
    .view-mode button {
      flex: 1 0 auto;
    }
    header {
      margin-bottom: 5px;
    }
  }
</style>
