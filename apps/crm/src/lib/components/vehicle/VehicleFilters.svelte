<script lang="ts">
  import ExportMenu from '../common/ExportMenu.svelte';
  import { crmPath } from '$lib/paths';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { ChevronDown, CalendarRange, Gauge } from 'lucide-svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import FilterChoice from '$lib/components/common/FilterChoice.svelte';
  import FilterChoiceGroup from '$lib/components/common/FilterChoiceGroup.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import { page } from '$app/stores';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import type { Fuel, VehicleStatus } from '@anm/types';

  interface Props {
    query: string;
    filters: {
      agedStock?: boolean;
      brand?: string;
      model?: string;
      fuel?: Fuel;
      status?: VehicleStatus;
      yearMin?: number;
      yearMax?: number;
      mileageMin?: number;
      mileageMax?: number;
      q?: string;
    };
  }

  let { filters, query }: Props = $props();
  const activeRanges = $derived(
    [
      { label: 'Ano mín.', value: filters.yearMin, key: 'yearMin' },
      { label: 'Ano máx.', value: filters.yearMax, key: 'yearMax' },
      { label: 'Km mín.', value: filters.mileageMin, key: 'mileageMin' },
      { label: 'Km máx.', value: filters.mileageMax, key: 'mileageMax' },
    ].filter((range) => range.value != null),
  );
  const rangesId = $props.id();
  let expanded = $state<boolean>();
  const showRanges = $derived(expanded ?? activeRanges.length > 0);
  const navigation = filterNavigation(() => $page.url);

  const FUELS: { value: Fuel; label: string }[] = [
    { value: 'GASOLINE', label: 'Gasolina' },
    { value: 'DIESEL', label: 'Gasóleo' },
    { value: 'HYBRID', label: 'Híbrido' },
    { value: 'PLUGIN_HYBRID', label: 'Híbrido Plug-in' },
    { value: 'ELECTRIC', label: 'Elétrico' },
    { value: 'LPG', label: 'GPL' },
  ];

  const STATUSES: { value: VehicleStatus; label: string }[] = [
    { value: 'AVAILABLE', label: 'Disponível' },
    { value: 'RESERVED', label: 'Reservado' },
    { value: 'SOLD', label: 'Vendido' },
    { value: 'DELIVERED', label: 'Entregue' },
    { value: 'DOCS_PENDING', label: 'Documentação em falta' },
    { value: 'DRAFT', label: 'Rascunho' },
    { value: 'RETURNED', label: 'Devolvidas' },
  ];

  function setFilter(key: string, value: string | undefined) {
    navigation.set(key, value);
  }
  function setNumberFilter(key: string, value: string, input: HTMLInputElement) {
    if (input.validity.valid) navigation.set(key, value, true);
  }

  function toggleChip(key: string, value: string, currentValue: string | undefined) {
    setFilter(key, currentValue === value ? (key === 'status' ? 'ALL' : undefined) : value);
  }

  const hasFilters = $derived(
    Boolean(
      filters.agedStock ||
      filters.brand ||
      filters.model ||
      filters.fuel ||
      filters.status ||
      activeRanges.length ||
      filters.q,
    ),
  );

  function clearAll() {
    navigation.clear({ status: 'ALL' });
  }
  const extraStatus = $derived(STATUSES.slice(2).find((item) => item.value === filters.status));
</script>

<ListFilterBar
  compact
  resetInside
  shortPlaceholder="Marca, modelo ou matrícula"
  label="Pesquisar viaturas por marca, modelo, matrícula ou VIN"
  placeholder="Marca, modelo, matrícula ou VIN"
  value={filters.q ?? ''}
  onSearch={(value) => navigation.set('q', value, true)}
  onCommit={navigation.flush}
  active={[
    [
      extraStatus?.value === 'DOCS_PENDING' && 'Documentação em falta',
      () => setFilter('status', 'ALL'),
    ],
    [FUELS.find((f) => f.value === filters.fuel)?.label, () => setFilter('fuel', undefined)],
    [filters.brand, () => setFilter('brand', undefined)],
    [filters.model, () => setFilter('model', undefined)],
    [filters.agedStock && 'Stock antigo', () => setFilter('agedStock', undefined)],
    ...activeRanges.map((range): [string, () => void] => [
      range.label + ' ' + range.value,
      () => setFilter(range.key, undefined),
    ]),
  ]}
  onClear={hasFilters ? clearAll : undefined}
>
  {#if filters.agedStock}<div
      class="flex flex-wrap items-center gap-2 text-[12px] text-[var(--color-text-muted)]"
    >
      <span>Stock disponível acima do limite de antiguidade definido.</span><button
        type="button"
        class="text-[var(--color-red)] underline"
        onclick={() => setFilter('agedStock', undefined)}>Retirar filtro</button
      >
    </div>{/if}
  <div class="categories">
    {#if filters.brand || filters.model}
      <FilterChoiceGroup label="Filtros aplicados">
        {#if filters.brand}<FilterChoice selected onclick={() => setFilter('brand', undefined)}>
            Marca · {filters.brand}
          </FilterChoice>{/if}
        {#if filters.model}<FilterChoice selected onclick={() => setFilter('model', undefined)}>
            Modelo · {filters.model}
          </FilterChoice>{/if}
      </FilterChoiceGroup>
    {/if}

    <FilterChoiceGroup label="Combustível">
      {#each FUELS as f (f.value)}
        <FilterChoice
          selected={filters.fuel === f.value}
          onclick={() => toggleChip('fuel', f.value, filters.fuel)}>{f.label}</FilterChoice
        >
      {/each}
    </FilterChoiceGroup>
  </div>
  <div class="range-section">
    <button
      class="range-toggle"
      aria-expanded={showRanges}
      aria-controls={rangesId}
      onclick={() => (expanded = !showRanges)}
    >
      <CalendarRange size={16} /> Ano e quilometragem
      {#if activeRanges.length}<span
          >{activeRanges.length} {activeRanges.length === 1 ? 'limite' : 'limites'}</span
        >{/if}
      <ChevronDown size={16} class="arrow" />
    </button>
    <div
      id={rangesId}
      class="ranges"
      class:visible={showRanges}
      inert={!showRanges}
      aria-hidden={!showRanges}
    >
      <div>
        <div class="pairing">
          <div class="pair">
            <strong>Ano</strong>
            <div class="list-filter-fields">
              <label class:applied={filters.yearMin != null}>
                <span class="sr-only">Ano mínimo</span>
                <NumericInput
                  group={false}
                  min={1950}
                  placeholder="Desde"
                  value={filters.yearMin ?? ''}
                  onvalue={(value, input) => setNumberFilter('yearMin', value, input)}
                  class="list-filter-control"
                />
              </label>
              <label class:applied={filters.yearMax != null}>
                <span class="sr-only">Ano máximo</span>
                <NumericInput
                  group={false}
                  min={1950}
                  placeholder="Até"
                  value={filters.yearMax ?? ''}
                  onvalue={(value, input) => setNumberFilter('yearMax', value, input)}
                  class="list-filter-control"
                />
              </label>
            </div>
          </div>
          <div class="pair">
            <strong><Gauge size={15} /> Quilometragem</strong>
            <div class="list-filter-fields">
              <label class:applied={filters.mileageMin != null}>
                <span class="sr-only">Quilometragem mín.</span>
                <NumericInput
                  unit="km"
                  min={0}
                  placeholder="Desde"
                  value={filters.mileageMin ?? ''}
                  onvalue={(value, input) => setNumberFilter('mileageMin', value, input)}
                  class="list-filter-control"
                />
              </label>
              <label class:applied={filters.mileageMax != null}>
                <span class="sr-only">Quilometragem máx.</span>
                <NumericInput
                  unit="km"
                  min={0}
                  placeholder="Até"
                  value={filters.mileageMax ?? ''}
                  onvalue={(value, input) => setNumberFilter('mileageMax', value, input)}
                  class="list-filter-control"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div class="scope">
    <ExportMenu
      inFlow
      label="Exportar lista"
      baseHref={crmPath('/viaturas/export')}
      extraQuery={query}
    />
  </div>
</ListFilterBar>

<nav class="crm-filter-line stock-states" use:selectionTrack aria-label="Estado do inventário">
  {#each [{ value: 'AVAILABLE', label: 'Disponíveis' }, { value: 'RESERVED', label: 'Reservadas' }, { value: undefined, label: 'Todas' }] as tab}
    <button
      aria-pressed={tab.value === filters.status}
      onclick={() => setFilter('status', tab.value ?? 'ALL')}>{tab.label}</button
    >
  {/each}
  <div
    class="more-stock"
    aria-current={extraStatus ? 'page' : undefined}
    class:active={!!extraStatus}
  >
    <span>{extraStatus?.value === 'DOCS_PENDING' ? 'Mais' : (extraStatus?.label ?? 'Mais')}</span
    ><ChevronDown size={14} aria-hidden="true" />
    <select
      value={filters.status && !['AVAILABLE', 'RESERVED'].includes(filters.status)
        ? filters.status
        : ''}
      aria-label="Outros estados"
      onchange={(e) => setFilter('status', e.currentTarget.value)}
    >
      <option value="" disabled>Mais</option>
      {#each STATUSES.slice(2) as opt}<option value={opt.value}>{opt.label}</option>{/each}
    </select>
  </div>
</nav>

<style>
  .scope {
    display: none;
  }
  @media (max-width: 767px) {
    .scope {
      display: grid;
      grid-template-columns: 100%;
      padding-block: 9px 5px;
    }
    .scope :global(button) {
      width: 100%;
      height: 44px;
    }
  }

  .categories {
    display: grid;
    gap: 12px;
  }
  .range-section {
    border-top: 1px solid var(--color-border);
    padding-top: 8px;
    margin-bottom: -8px;
  }
  .range-toggle,
  strong {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--color-text-muted);
    font: 550 13px/1.45 var(--font-sans);
  }
  .range-toggle {
    width: calc(100% + 16px);
    margin-inline: -8px;
    padding-inline: 8px;
    border-radius: 6px;
    box-shadow: none;
    min-height: 36px;
    text-align: left;
  }
  @media (hover: hover) {
    .range-toggle:hover {
      background-color: color-mix(in srgb, var(--color-interaction-hover) 55%, transparent);
    }
  }
  .range-toggle:active {
    background-color: var(--color-interaction-hover);
  }
  .range-toggle:is(:hover, [aria-expanded='true']) {
    color: var(--color-text);
  }
  .range-toggle :global(.arrow) {
    margin-left: auto;
    flex: none;
  }
  .range-toggle[aria-expanded='true'] :global(.arrow) {
    transform: rotate(180deg);
  }
  .range-toggle span {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .ranges {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .ranges.visible {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .ranges > div {
    min-height: 0;
    overflow: clip;
  }
  .pairing {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 24px;
    padding: 12px 4px;
  }
  .pair {
    display: grid;
    gap: 8px;
  }
  .pair .list-filter-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .pair label.applied {
    border-radius: 7px;
    box-shadow: 0 0 0 1px var(--color-border-strong);
  }
  @container list-controls (max-width:720px) {
    .pairing {
      grid-template-columns: 1fr;
    }
  }
  @container list-controls (max-width:305px) {
    .pair .list-filter-fields {
      grid-template-columns: 1fr;
    }
  }
  @media (pointer: coarse) {
    .range-toggle {
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .ranges {
      transition:
        grid-template-rows 300ms var(--ease-brand),
        opacity 200ms;
    }
    .range-toggle {
      transition:
        color 180ms,
        background-color 200ms var(--ease-brand);
    }
    .range-toggle :global(.arrow) {
      transition: transform 300ms var(--ease-brand);
    }
  }

  .stock-states .more-stock {
    gap: 4px;
    position: relative;
  }
  .more-stock:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
    border-radius: 8px;
  }
  .more-stock select {
    position: absolute;
    inset: 0;
    cursor: pointer;
    width: 100%;
    min-width: 0;
    opacity: 0;
  }
  .stock-states option {
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  @media (max-width: 1150px) {
    .stock-states {
      gap: 16px;
    }
  }
  @media (max-width: 767px) {
    .stock-states {
      gap: 5px;
      flex-wrap: wrap;
      justify-content: space-between;
      width: 100%;
    }
  }
  @media (max-width: 354px) {
    .stock-states {
      gap: 2px;
    }
    .stock-states .more-stock.active :global(svg) {
      display: none;
    }
  }
</style>
