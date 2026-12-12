<script lang="ts">
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import FilterChoice from '$lib/components/common/FilterChoice.svelte';
  import FilterChoiceGroup from '$lib/components/common/FilterChoiceGroup.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import { page } from '$app/stores';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { ChevronDown } from 'lucide-svelte';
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
  let rangesOpen = $state(false);
  const rangesId = $props.id();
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
  <!-- Range filters -->
  <button
    type="button"
    class="range-toggle crm-secondary"
    aria-expanded={rangesOpen}
    aria-controls={rangesId}
    onclick={() => (rangesOpen = !rangesOpen)}
  >
    <span>Mais filtros{#if activeRanges.length}<span class="range-count">{activeRanges.length} {activeRanges.length === 1 ? 'aplicado' : 'aplicados'}</span>{/if}</span>
    <ChevronDown size={16} class={rangesOpen ? 'range-chevron is-open' : 'range-chevron'} aria-hidden="true" />
  </button>
  {#if activeRanges.length}
    <p class="range-summary" aria-live="polite">
      {activeRanges.map((range) => `${range.label}: ${range.value}`).join(' · ')}
    </p>
  {/if}
  <div id={rangesId} class="range-fields grid grid-cols-2 md:grid-cols-4 gap-3" class:range-open={rangesOpen} onfocusin={() => (rangesOpen = true)}>
    <label class="flex flex-col gap-1">
      <span
        class="crm-field-caption"
      >
        Ano · Mín.
      </span>
      <NumericInput
        group={false}
        min={1950}
        placeholder="2000"
        value={filters.yearMin ?? ''}
        onvalue={(value, input) => setNumberFilter('yearMin', value, input)}
        class="h-10 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
        style="border-radius: var(--radius-btn);"
      />
    </label>
    <label class="flex flex-col gap-1">
      <span
        class="crm-field-caption"
      >
        Ano · Máx.
      </span>
      <NumericInput
        group={false}
        min={1950}
        placeholder="2026"
        value={filters.yearMax ?? ''}
        onvalue={(value, input) => setNumberFilter('yearMax', value, input)}
        class="h-10 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
        style="border-radius: var(--radius-btn);"
      />
    </label>
    <label class="flex flex-col gap-1">
      <span
        class="crm-field-caption"
      >
        Quilometragem mín.
      </span>
      <NumericInput
        unit="km"
        min={0}
        placeholder="0"
        value={filters.mileageMin ?? ''}
        onvalue={(value, input) => setNumberFilter('mileageMin', value, input)}
        class="h-10 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
        style="border-radius: var(--radius-btn);"
      />
    </label>
    <label class="flex flex-col gap-1">
      <span
        class="crm-field-caption"
      >
        Quilometragem máx.
      </span>
      <NumericInput
        unit="km"
        min={0}
        placeholder="200 000"
        value={filters.mileageMax ?? ''}
        onvalue={(value, input) => setNumberFilter('mileageMax', value, input)}
        class="h-10 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)] transition-colors"
        style="border-radius: var(--radius-btn);"
      />
    </label>
  </div>
</ListFilterBar>

<style>
  .range-toggle,
  .range-summary { display: none; }
  @media (max-width: 767px) {
    .range-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      min-height: 44px;
      padding: 8px 12px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-btn);
      color: var(--color-text);
      font: 500 12px/1.4 var(--font-sans);
      text-align: left;
      transition: background-color 140ms;
    }
    .range-count {
      margin-left: 8px;
      color: var(--color-red);
      font-weight: 600;
    }
    .range-summary {
      display: block;
      color: var(--color-text-muted);
      font: 400 12px/1.5 var(--font-sans);
    }
    .range-fields:not(.range-open) { display: none; }
    .range-toggle :global(.range-chevron) { transition: transform 140ms; }
    .range-toggle :global(.range-chevron.is-open) { transform: rotate(180deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .range-toggle,
    .range-toggle :global(.range-chevron) { transition: none; }
  }
</style>
