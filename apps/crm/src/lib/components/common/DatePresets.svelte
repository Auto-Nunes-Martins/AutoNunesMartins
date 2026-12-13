<script lang="ts">
  import FilterChoice from './FilterChoice.svelte';
  import FilterChoiceGroup from './FilterChoiceGroup.svelte';
  let {
    from,
    to,
    onChange,
  }: {
    from?: string;
    to?: string;
    onChange: (from: string, to: string) => void;
  } = $props();

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  const anchor = new Date(today + 'T00:00:00Z');
  function iso(monthOffset: number, day = 1) {
    return new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + monthOffset, day))
      .toISOString()
      .slice(0, 10);
  }
  const presets = [
    { label: 'Hoje', start: today, end: today },
    { label: 'Últimos 7 dias', start: iso(0, anchor.getUTCDate() - 6), end: today },
    { label: 'Este mês', start: iso(0), end: iso(1, 0) },
    { label: 'Mês passado', start: iso(-1), end: iso(0, 0) },
  ];
</script>

<FilterChoiceGroup label="Período">
  {#each presets as preset}
    {@const selected = from === preset.start && to === preset.end}
    <FilterChoice
      {selected}
      onclick={() => (selected ? onChange('', '') : onChange(preset.start, preset.end))}
    >
      {preset.label}
    </FilterChoice>
  {/each}
</FilterChoiceGroup>
