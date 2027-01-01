<script lang="ts">
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import ListCount from '$lib/components/common/ListCount.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import { crmPath } from '$lib/paths';
  import { Plus, Users } from 'lucide-svelte';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { page } from '$app/stores';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import CustomerTable from '$lib/components/customer/CustomerTable.svelte';
  import CustomerTableSkeleton from '$lib/components/customer/CustomerTableSkeleton.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const listView = $derived(data.listView);
  const navigation = filterNavigation(() => $page.url);

  function setQ(value: string) {
    navigation.set('q', value, true);
  }

  const hasFilters = $derived(Boolean(data.filters.q));
</script>

<svelte:head>
  <title>Clientes · Auto Nunes Martins</title>
</svelte:head>

<section class="list-frame registry clientes pb-12">
  <ListHeading title="Clientes" exportUrl={crmPath('/clientes/export')} query={$page.url.search}>
    <Button href={crmPath('/clientes/novo')}>
      <Plus size={17} aria-hidden="true" /><span class="action-text">Novo cliente</span>
    </Button>
  </ListHeading>

  <ListFilterBar
    label="Pesquisar clientes por nome, NIF, telefone ou email"
    placeholder="Pesquisar por nome, NIF, telefone ou email…"
    value={data.filters.q ?? ''}
    onSearch={setQ}
    onCommit={navigation.flush}
    onClear={hasFilters ? () => navigation.clear() : undefined}
  />

  <ListFreshness snapshot={$listView} />
  <!-- Streamed table -->
  <Panel results busy={$listView.updating} switching={$listView.switching}>
    {#snippet header()}
      {#await $listView.value ?? data.list}
        <ListCount updating />
      {:then list}
        <ListCount
          label={list._error ? undefined : list.total + ' no registo'}
          updating={$listView.updating}
        />
      {/await}
    {/snippet}
    {#await $listView.value ?? data.list}
      <CustomerTableSkeleton rows={6} />
    {:then list}
      {#if list._error}
        <div class="p-4">
          <InlineNotice title={list._error}>
            {#snippet actions()}<ErrorRecovery status={list._status ?? 503} />{/snippet}
          </InlineNotice>
        </div>
      {:else if list.items.length === 0}
        <EmptyState
          icon={Users}
          title="Nenhum cliente encontrado"
          description={hasFilters
            ? 'Experimente outro nome, NIF, telefone ou email.'
            : 'Registe o primeiro cliente para começar.'}
        >
          {#snippet actions()}
            {#if hasFilters}<Button variant="outline" size="md" onclick={() => navigation.clear()}
                >Limpar pesquisa</Button
              >{:else}<Button variant="primary" size="md" href={crmPath('/clientes/novo')}>
                <Plus class="h-4 w-4" />
                Registar primeiro cliente
              </Button>{/if}
          {/snippet}
        </EmptyState>
      {:else}
        <CustomerTable items={list.items} />
        <Pagination
          currentPage={list.page}
          totalPages={list.totalPages}
          total={list.total}
          pageSize={list.pageSize}
        />
      {/if}
    {/await}
  </Panel>
</section>
