<script lang="ts">
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import ListCount from '$lib/components/common/ListCount.svelte';
  import { crmPath } from '$lib/paths';
  import { Car, Plus, AlertCircle, RefreshCw } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import { refreshCrmSession } from '$lib/auth/session';
  import { page } from '$app/stores';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import VehicleFilters from '$lib/components/vehicle/VehicleFilters.svelte';
  import VehicleTable from '$lib/components/vehicle/VehicleTable.svelte';
  import VehicleDrafts from '$lib/components/vehicle/VehicleDrafts.svelte';
  import VehicleTableSkeleton from '$lib/components/vehicle/VehicleTableSkeleton.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const listView = $derived(data.listView);
  const draftsView = $derived(data.draftsView);
  let retrying = $state(false);
  let retryError = $state('');
  async function retryLoading() {
    if (retrying) return;
    retrying = true;
    retryError = '';
    try {
      await refreshCrmSession();
      await invalidateAll();
    } catch {
      retryError = 'A ligação continua indisponível. Tente novamente dentro de instantes.';
    } finally {
      retrying = false;
    }
  }
  const filtered = $derived(
    Boolean(
      data.filters.q ||
      data.filters.status ||
      data.filters.fuel ||
      data.filters.brand ||
      data.filters.model ||
      data.filters.agedStock ||
      data.filters.yearMin != null ||
      data.filters.yearMax != null ||
      data.filters.mileageMin != null ||
      data.filters.mileageMax != null,
    ),
  );
</script>

<svelte:head>
  <title>Viaturas · Auto Nunes Martins</title>
</svelte:head>

<section class="list-frame registry viaturas pb-12">
  <ListHeading title="Viaturas" exportUrl={crmPath('/viaturas/export')} query={$page.url.search} />

  <VehicleFilters filters={data.filters} />

  {#await $draftsView.value ?? data.drafts then drafts}
    {#if drafts._error}
      <Panel>{@render loadFailure('Não foi possível carregar os rascunhos.', drafts._status)}</Panel
      >
    {:else if drafts.items.length > 0 && data.access?.editCatalog}
      <VehicleDrafts
        items={drafts.items}
        total={drafts.total}
        canCreate={!!data.access.createVehicle}
        busy={$draftsView.updating}
      />
    {/if}
  {/await}

  <ListFreshness snapshot={$listView} />
  <ListFreshness snapshot={$draftsView} label="Lista de rascunhos" />
  <!-- Streamed table: skeleton first, then data flows in -->
  <Panel results busy={$listView.updating} switching={$listView.switching}>
    {#snippet header()}
      {#await $listView.value ?? data.list}
        <ListCount updating />
      {:then list}
        <ListCount
          label={list._error
            ? undefined
            : list.total +
              (filtered
                ? list.total === 1
                  ? ' viatura encontrada'
                  : ' viaturas encontradas'
                : ' no inventário')}
          updating={$listView.updating}
        />
      {/await}
    {/snippet}
    {#await $listView.value ?? data.list}
      <VehicleTableSkeleton rows={6} />
    {:then list}
      {#if list._error}
        {@render loadFailure('Não foi possível carregar as viaturas.', list._status)}
      {:else if list.items.length === 0}
        <EmptyState
          icon={Car}
          title="Nenhuma viatura encontrada"
          description={filtered
            ? 'Ajuste os filtros para encontrar a viatura.'
            : 'Sem viaturas no inventário.'}
        >
          {#snippet actions()}
            {#if filtered}<Button variant="outline" size="md" href={crmPath('/viaturas?status=ALL')}
                >Limpar filtros</Button
              >{:else if data.access?.createVehicle}<Button
                variant="primary"
                size="md"
                href={crmPath('/viaturas/nova')}
              >
                <Plus class="h-4 w-4" />
                Adicionar primeira viatura
              </Button>{/if}
          {/snippet}
        </EmptyState>
      {:else}
        <VehicleTable items={list.items} />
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

{#snippet loadFailure(title: string, status?: number)}
  <div class="list-load-error status-surface" data-tone="warning" role="status" aria-live="polite">
    <AlertCircle size={20} aria-hidden="true" />
    <div>
      <h2>{title}</h2>
      <p>
        {retryError ||
          (status === 401
            ? 'Não foi possível validar a sessão. Tente novamente para restabelecer a ligação.'
            : status === 403
              ? 'A sua conta não tem autorização para consultar estes dados.'
              : 'O carregamento falhou. Isto não significa que o inventário esteja vazio.')}
      </p>
    </div>
    <Button
      variant="outline"
      type="button"
      disabled={retrying}
      loading={retrying}
      onclick={retryLoading}
    >
      <RefreshCw size={14} aria-hidden="true" />Tentar novamente
    </Button>
  </div>
{/snippet}

<style>
  .list-load-error {
    display: flex;
    align-items: center;
    gap: 16px;
    margin: 14px;
    padding: 16px;
    border-radius: var(--radius-card);
  }
  .list-load-error > :global(svg) {
    color: var(--color-warning);
    flex-shrink: 0;
  }
  .list-load-error > div {
    flex: 1;
    min-width: 0;
  }
  .list-load-error h2 {
    margin: 0;
    color: var(--color-text);
    font: 650 14px/1.5 var(--font-sans);
  }
  .list-load-error p {
    margin: 6px 0 0;
    color: var(--color-text-muted);
    font: 12px/1.7 var(--font-sans);
  }
  @media (max-width: 600px) {
    .list-load-error {
      flex-wrap: wrap;
      align-items: flex-start;
      padding: 14px;
    }
    .list-load-error > :global(button) {
      margin-left: 36px;
    }
  }
</style>
