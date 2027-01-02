<script lang="ts">
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import ListCount from '$lib/components/common/ListCount.svelte';
  import { crmPath } from '$lib/paths';
  import { Car, Plus, AlertCircle, RefreshCw } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import { refreshCrmSession } from '$lib/auth/session';
  import { page } from '$app/stores';
  import { onMount, tick } from 'svelte';
  import { LayoutGrid, Rows3, ArrowLeftRight } from 'lucide-svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import { brand } from '$lib/brand/config';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { changeStockView } from '$lib/interactions/stockView';
  import StockComparison from '$lib/components/vehicle/StockComparison.svelte';
  import {
    compareFields,
    comparisonLimit,
    readyToShow,
    type StockMode,
    type StockChoice,
  } from '$lib/components/vehicle/stock';
  import type { VehicleListItem } from '$lib/server/vehicles';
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

  let root: HTMLElement;
  let compareToggle = $state<HTMLButtonElement>();
  let mode = $state<StockMode>('photos');
  let desired = $state<StockMode>('photos');
  let selection = $state.raw<StockChoice[]>([]);
  let selecting = $state(false);
  let owner = $state<string | null>();
  const preference = 'crm-stock-view';
  const listQuery = $derived.by(() => {
    const params = new URLSearchParams($page.url.search);
    params.delete('escolha');
    params.delete('format');
    return params.toString();
  });

  $effect(() => {
    if (owner !== data.currentUser?.id) {
      selection = [];
      selecting = false;
      owner = data.currentUser?.id;
    }
  });
  onMount(() => {
    try {
      if (localStorage.getItem(preference) === 'list') mode = desired = 'list';
    } catch {
      /* Optional appearance preference. */
    }
  });
  function switchTo(value: StockMode) {
    if (desired === value) return;
    desired = value;
    changeStockView(root, () => (mode = value));
    try {
      localStorage.setItem(preference, value);
    } catch {
      /* Private browsing may disable storage. */
    }
  }
  async function beginSelection() {
    selecting = true;
    await tick();
    root.querySelector<HTMLElement>('.selection .close')?.focus({ preventScroll: true });
  }
  async function endSelection() {
    selection = [];
    selecting = false;
    await tick();
    compareToggle?.focus({ preventScroll: true });
  }
  function remove(id: string) {
    selection = selection.filter((item) => item.id !== id);
  }
  function pick(item: VehicleListItem) {
    if (!readyToShow(item)) return;
    if (selection.some((v) => v.id === item.id)) remove(item.id);
    else if (selection.length < comparisonLimit) {
      selecting = true;
      selection = [...selection, compareFields(item)];
    }
  }
</script>

<svelte:head>
  <title>Viaturas · {brand.name}</title>
</svelte:head>

<section class="list-frame registry viaturas stock pb-12" bind:this={root}>
  <header class="stock-heading" class:selecting>
    <CollectionTitle title="Viaturas" hidden={selecting}>
      {#await $listView.value ?? data.list}…{:then list}{list._error
          ? ''
          : $listView.switching
            ? '…'
            : list.total}{/await}
    </CollectionTitle>
    {#if selecting}
      <StockComparison items={selection} {remove} exit={endSelection} />
    {:else}
      <div class="stock-tools">
        <div
          class="crm-switch crm-mode density"
          use:selectionTrack
          role="group"
          aria-label="Apresentação do inventário"
        >
          <button
            type="button"
            aria-label="Galeria"
            aria-pressed={desired === 'photos'}
            title="Galeria"
            onclick={() => switchTo('photos')}><LayoutGrid size={18} /></button
          >
          <button
            type="button"
            aria-label="Lista compacta"
            aria-pressed={desired === 'list'}
            title="Lista compacta"
            onclick={() => switchTo('list')}><Rows3 size={18} /></button
          >
        </div>
        <button
          class="compare-toggle"
          bind:this={compareToggle}
          title="Comparar viaturas"
          aria-label="Comparar viaturas"
          type="button"
          onclick={beginSelection}
        >
          <ArrowLeftRight size={17} /><span>Comparar</span>
        </button>
        <div class="scope">
          <ExportMenu
            baseHref={crmPath('/viaturas/export')}
            label="Exportar lista"
            extraQuery={listQuery}
          />
        </div>
      </div>
    {/if}
  </header>

  <VehicleFilters filters={data.filters} query={listQuery} />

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
        <VehicleTable items={list.items} {mode} {selecting} {selection} {pick} />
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

  .stock {
    gap: 16px;
    padding-top: 15px;
  }
  .stock-heading,
  .stock-tools,
  .stock-tools button {
    display: flex;
    align-items: center;
  }
  .stock-heading {
    justify-content: space-between;
    min-height: 48px;
    gap: 8px;
    position: relative;
    z-index: 10;
    flex-wrap: wrap;
  }
  .stock-heading.selecting {
    position: sticky;
    top: calc(var(--crm-sticky-offset, 0px) + 4px);
  }
  .stock-heading :global(.selection) {
    width: 100%;
    position: relative;
    top: 0;
  }
  .stock-tools {
    gap: 9px;
  }
  .stock-tools button {
    cursor: pointer;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    justify-content: center;
    border-radius: 26px;
  }
  .stock-tools .compare-toggle,
  .scope :global(button) {
    background: var(--color-bg-1);
    border: 0;
    gap: 8px;
    min-height: 44px;
    padding-inline: 16px;
    border-radius: 26px !important;
    color: var(--color-text);
    font: 635 14px/1.3 var(--font-sans);
  }
  .stock-tools .compare-toggle:hover,
  .scope :global(button:hover) {
    background: var(--color-interaction-hover);
    color: var(--brand-text);
  }
  .stock-tools button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .stock-tools .density {
    gap: 0;
    border-radius: 40px;
  }

  .stock :global(.results > .results-heading) {
    position: absolute;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
    margin: -1px;
    width: 1px;
    height: 1px;
    padding: 0;
    min-height: 0;
  }
  .stock :global(.panel-surface:has(.filter-bar)) {
    grid-row: auto;
    grid-column: 1/-1;
  }
  .stock :global(.filter-search .search-field) {
    background: var(--color-bg-1);
    border: 0;
    height: 44px;
    border-radius: 24px;
    min-width: 0;
  }
  .stock :global(.filter-search .filter-toggle) {
    height: 44px;
    border-radius: 24px;
    border: 0;
    background: var(--color-bg-1);
    font: 650 14px/1.3 var(--font-sans);
    min-width: 0;
    padding-inline: 16px;
  }
  .stock :global(.filter-search .filter-toggle[aria-expanded='true']) {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  @media (hover: hover) and (pointer: fine) {
    .stock :global(.filter-search .filter-toggle:not([aria-expanded='true']):hover) {
      background: var(--color-bg-3);
    }
  }
  @media (min-width: 1040px) {
    .stock {
      grid-template-columns: minmax(0, 1fr) minmax(410px, 46%);
      column-gap: 24px;
    }
    .stock > :global(*) {
      grid-column: 1/-1;
      min-width: 0;
    }
    .stock > :global(.panel-surface:has(.filter-bar)) {
      grid-row: 2;
      grid-column: 2;
    }
    .stock > :global(.stock-states) {
      grid-row: 2;
      grid-column: 1;
      align-self: start;
      justify-self: start;
    }
  }
  @media (max-width: 767px) {
    .stock {
      padding-top: 11px;
      gap: 10px;
      grid-template-columns: 100%;
    }
    .stock-heading {
      min-height: 44px;
    }
    .stock-tools {
      flex: 1 0 max-content;
      justify-content: flex-end;
    }
    .stock-heading.selecting {
      top: calc(68px - var(--hidden-header, 0px));
    }

    .stock-tools {
      gap: 5px;
    }
    .stock-tools .compare-toggle {
      gap: 6px;
      min-height: 44px;
      padding-inline: 12px;
      background: var(--color-bg-1);
      color: var(--color-text);
      font-size: 13px;
    }
    .scope {
      display: none;
    }
    .stock-tools .density {
      order: 2;
    }
    .scope :global(button svg:first-child) {
      width: 18px;
      height: 18px;
    }
    .stock :global(.filter-search) {
      gap: 8px;
    }
    .stock :global(.filter-search .filter-toggle .toggle-label),
    .stock :global(.filter-search .filter-toggle .chevron) {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .stock :global(.filter-search .filter-toggle) {
      min-width: 44px;
      gap: 4px;
      padding-inline: 11px;
    }
    .stock :global(.filter-search .filter-toggle svg:first-child) {
      display: block;
    }
  }
  @media (max-width: 380px) {
    .stock-tools {
      justify-content: flex-end;
      gap: 8px;
    }
  }
  @media (max-width: 410px) {
    .stock-tools .compare-toggle :global(svg) {
      display: none;
    }
  }
  @media (max-width: 354px) {
    .stock-tools {
      gap: 9px;
    }
    .stock-tools .compare-toggle :global(svg) {
      display: none;
    }
    .stock-tools .compare-toggle {
      font-size: 12px;
      padding-inline: 0;
      background: transparent;
    }
    .stock-heading {
      gap: 7px;
    }
    .stock-tools .density {
      gap: 0;
    }
  }

  :global(html[data-switching-stock]) .stock :global(.panel-surface.results) {
    view-transition-name: stock-layout;
  }
  :global(html[data-switching-stock]::view-transition-old(root)),
  :global(html[data-switching-stock]::view-transition-old(stock-layout)) {
    display: none;
  }
  :global(html[data-switching-stock]::view-transition-group(stock-layout)) {
    z-index: 0;
    animation: none;
  }
  :global(html[data-switching-stock]::view-transition-new(stock-layout)) {
    animation: reveal-data 0.29s var(--ease-brand) both;
  }
  @keyframes reveal-data {
    0%,
    42% {
      opacity: 0;
      translate: 32px 0;
    }
    86%,
    100% {
      opacity: 1;
      translate: 0;
    }
  }
  :global(html[data-switching-stock='gallery']::view-transition-new(stock-layout)) {
    animation-name: reveal-gallery;
  }
  @keyframes reveal-gallery {
    0%,
    33% {
      opacity: 0;
      translate: 0 12px;
    }
    83%,
    100% {
      opacity: 1;
      translate: 0;
    }
  }
  @media (max-width: 767px) {
    :global(html[data-switching-stock='compact']::view-transition-new(stock-layout)) {
      animation-name: reveal-list;
    }
    @keyframes reveal-list {
      0%,
      34% {
        opacity: 0;
        translate: 29px 0;
      }
      80%,
      100% {
        opacity: 1;
        translate: 0;
      }
    }
  }
  @media (max-width: 767px) {
    :global(html[data-switching-stock] .travel.mobile) {
      view-transition-name: stock-dock;
    }
    :global(html[data-switching-stock]::view-transition-group(stock-dock)) {
      z-index: 5;
      animation: none;
    }
    :global(html[data-switching-stock]::view-transition-old(stock-dock)) {
      display: none;
    }
    :global(html[data-switching-stock]::view-transition-new(stock-dock)) {
      animation: none;
    }
  }

  :global(html[data-switching-stock]::view-transition-new(root)) {
    animation: none;
  }
  :global(html[data-switching-stock]::view-transition-group(.stock-visual)) {
    z-index: 2;
    animation-duration: 0.29s;
    animation-timing-function: var(--ease-brand);
    overflow: clip;
    border-radius: 16px;
  }
  :global(html[data-switching-stock]::view-transition-old(.stock-visual)) {
    height: 100%;
    width: 100%;
    object-fit: cover;
    animation: none;
  }
  :global(html[data-switching-stock='compact']::view-transition-new(.stock-visual)) {
    display: none;
  }
  :global(html[data-switching-stock='gallery']::view-transition-old(.stock-visual)) {
    display: none;
  }
  :global(html[data-switching-stock='gallery']::view-transition-new(.stock-visual)) {
    height: 100%;
    width: 100%;
    object-fit: cover;
    animation: none;
  }

  :global(html[data-switching-stock]) .density:before,
  :global(html[data-switching-stock]) .density button {
    transition: none !important;
  }
  :global(html[data-switching-stock]) .density:before {
    width: 44px !important;
    height: 44px !important;
    transform: translateX(0);
  }
  :global(html[data-switching-stock='compact']) .density:before {
    transform: translateX(44px);
  }
  :global(html[data-switching-stock]::view-transition-group(.stock-value)) {
    z-index: 3;
    animation-duration: 0.29s;
    animation-timing-function: var(--ease-brand);
  }
  :global(html[data-switching-stock]::view-transition-old(.stock-value)) {
    display: none;
  }
  :global(html[data-switching-stock]::view-transition-new(.stock-value)) {
    height: 100%;
    width: 100%;
    animation: none;
  }
</style>
