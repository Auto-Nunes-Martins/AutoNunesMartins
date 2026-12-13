<script lang="ts">
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import FilterChoice from '$lib/components/common/FilterChoice.svelte';
  import FilterChoiceGroup from '$lib/components/common/FilterChoiceGroup.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import { page } from '$app/stores';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import type { Fuel, VehicleStatus } from '@anm/types';

  interface Props {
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

  let { filters }: Props = $props();
  const activeRanges = $derived([
    { label: 'Ano mín.', value: filters.yearMin },
    { label: 'Ano máx.', value: filters.yearMax },
    { label: 'Km mín.', value: filters.mileageMin },
    { label: 'Km máx.', value: filters.mileageMax },
  ].filter((range) => range.value != null));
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
    { value: 'DRAFT', label: 'Rascunho' },
    { value: 'AVAILABLE', label: 'Disponível' },
    { value: 'RESERVED', label: 'Reservado' },
    { value: 'SOLD', label: 'Vendido' },
    { value: 'DELIVERED', label: 'Entregue' },
    { value: 'DOCS_PENDING', label: 'Docs Pendentes' },
    { value: 'RETURNED', label: 'Devolvidas (histórico)' },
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
</script>

<ListFilterBar
  label="Pesquisar viaturas por marca, modelo, matrícula ou VIN"
  placeholder="Pesquisar por marca, modelo, matrícula ou VIN…"
  value={filters.q ?? ''}
  onSearch={(value) => navigation.set('q', value, true)}
  onCommit={navigation.flush}
  active={[
    STATUSES.find((status) => status.value === filters.status)?.label,
    FUELS.find((fuel) => fuel.value === filters.fuel)?.label,
    filters.brand, filters.model, filters.agedStock && 'Stock antigo',
    ...activeRanges.map((range) => range.label + ' ' + range.value),
  ]}
  onClear={hasFilters ? clearAll : undefined}
>
  {#if filters.agedStock}<div
      class="flex flex-wrap items-center gap-2 text-[12px] text-[var(--color-text-muted)]"
    >
      <span>Filtro do dashboard: stock disponível acima do limite de antiguidade definido.</span
      ><button
        type="button"
        class="text-[var(--color-red)] underline"
        onclick={() => setFilter('agedStock', undefined)}>Retirar filtro</button
      >
    </div>{/if}
  <div class="flex flex-col gap-2">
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
    <FilterChoiceGroup label="Estado">
      {#each STATUSES as s (s.value)}
        <FilterChoice
          selected={filters.status === s.value}
          onclick={() => toggleChip('status', s.value, filters.status)}>{s.label}</FilterChoice
        >
      {/each}
    </FilterChoiceGroup>
    <FilterChoiceGroup label="Combustível">
      {#each FUELS as f (f.value)}
        <FilterChoice
          selected={filters.fuel === f.value}
          onclick={() => toggleChip('fuel', f.value, filters.fuel)}>{f.label}</FilterChoice
        >
      {/each}
    </FilterChoiceGroup>
  </div>
  <div class="list-filter-fields">
    <label class:applied={filters.yearMin != null}>
      <span class="crm-field-caption">Ano mínimo</span>
      <NumericInput
        group={false}
        min={1950}
        placeholder="2000"
        value={filters.yearMin ?? ''}
        onvalue={(value, input) => setNumberFilter('yearMin', value, input)}
        class="list-filter-control"
      />
    </label>
    <label class:applied={filters.yearMax != null}>
      <span class="crm-field-caption">Ano máximo</span>
      <NumericInput
        group={false}
        min={1950}
        placeholder="2026"
        value={filters.yearMax ?? ''}
        onvalue={(value, input) => setNumberFilter('yearMax', value, input)}
        class="list-filter-control"
      />
    </label>
    <label class:applied={filters.mileageMin != null}>
      <span class="crm-field-caption">Quilometragem mín.</span>
      <NumericInput
        unit="km"
        min={0}
        placeholder="0"
        value={filters.mileageMin ?? ''}
        onvalue={(value, input) => setNumberFilter('mileageMin', value, input)}
        class="list-filter-control"
      />
    </label>
    <label class:applied={filters.mileageMax != null}>
      <span class="crm-field-caption">Quilometragem máx.</span>
      <NumericInput
        unit="km"
        min={0}
        placeholder="200 000"
        value={filters.mileageMax ?? ''}
        onvalue={(value, input) => setNumberFilter('mileageMax', value, input)}
        class="list-filter-control"
      />
    </label>
  </div>
</ListFilterBar>
