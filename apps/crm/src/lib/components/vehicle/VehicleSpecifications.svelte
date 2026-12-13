<script lang="ts">
  import { Calendar, ChevronDown, Fuel, Gauge, Zap } from 'lucide-svelte';
  import { slide } from 'svelte/transition';
  import { disclosureMotion } from '$lib/photos/reorderMotion';
  import { formatKm } from '$lib/utils/format';
  import type { VehicleDetailResponse } from '$lib/server/vehicles';
  import SpecRow from '$lib/components/brand/SpecRow.svelte';

  let { vehicle }: { vehicle: VehicleDetailResponse } = $props();
  const fuelLabels: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido Plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };
  const id = $props.id();
  let open = $state(false);
  const specs = $derived(vehicle.publicSpecifications);
  const equipment = $derived(specs?.equipment?.filter(item => item.trim()) ?? []);
  const details = $derived([
    ['Versão', specs?.version],
    ['Caixa', vehicle.publicTransmission && (vehicle.publicTransmission === 'MANUAL' ? 'Manual' : 'Automática')],
    ['Cilindrada', specs?.engineCc && `${specs.engineCc} cm³`],
    ['Categoria', specs?.category],
    ['Cor', specs?.color],
    ['Portas', specs?.doors],
    ['Lugares', specs?.seats],
  ].filter(([, value]) => value));
</script>

<div class="vehicle-specs">
  <SpecRow icon={Zap} label="Potência" value={specs?.powerHp ? `${specs.powerHp} cv` : '—'} />
  <SpecRow icon={Gauge} label="Quilometragem" value={formatKm(vehicle.mileage)} />
  <SpecRow icon={Calendar} label="Ano" value={String(vehicle.year)} />
  <SpecRow icon={Fuel} label="Combustível" value={fuelLabels[vehicle.fuel] ?? vehicle.fuel} />
</div>
{#if details.length || equipment.length}
  <button type="button" aria-controls={id} aria-expanded={open} onclick={() => open = !open}>
    {equipment.length ? 'Características e equipamento' : 'Características técnicas'}
    <ChevronDown size={16} aria-hidden="true" />
  </button>
  <div {id}>
    {#if open}
      <div transition:slide={disclosureMotion(240)} class="details">
        {#if details.length}
          <dl>
            {#each details as [label, value]}
              <div><dt>{label}</dt><dd>{value}</dd></div>
            {/each}
          </dl>
        {/if}
        {#if equipment.length}
          <h4>Equipamento</h4>
          <ul>{#each equipment as item}<li>{item}</li>{/each}</ul>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .vehicle-specs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding-inline: var(--record-pad);
    column-gap: var(--record-pad);
  }
  .vehicle-specs :global(.spec-row) { padding-block: 15px; }
  .vehicle-specs :global(.spec-row:nth-child(n + 3)) { border-top: 1px solid var(--color-border); }
  .vehicle-specs :global(.spec-icon) { background: transparent; flex-basis: 18px; }
  .vehicle-specs :global(.spec-value) { font-size: 15px; }
  button {
    display: flex;
    width: 100%;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 8px var(--record-pad);
    border-top: 1px solid var(--color-border);
    font: 550 13px/1.45 var(--font-sans);
    text-align: left;
    color: var(--color-text-muted);
  }
  button:is(:hover, :focus-visible, [aria-expanded='true']) {
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  button:focus-visible { outline-offset: -3px; }
  button :global(svg) { flex-shrink: 0; }
  button[aria-expanded='true'] :global(svg) { transform: rotate(180deg); }
  .details {
    padding: 8px var(--record-pad) 14px;
    background: var(--color-control, var(--color-bg-0));
    overflow-wrap: anywhere;
    font-size: 13px;
  }
  dl > div { display: flex; justify-content: space-between; gap: 16px; padding-block: 6px; }
  dt, li::marker { color: var(--color-text-muted); }
  dd { text-align: right; font-weight: 600; }
  h4 { padding: 8px 0; font-weight: 650; }
  dl + h4 { border-top: 1px solid var(--color-border); margin-top: 8px; padding-top: 14px; }
  ul { list-style: disc; padding-left: 16px; line-height: 1.8; }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 160ms ease, background-color 160ms ease; }
    button :global(svg) { transition: transform 240ms var(--ease-brand); }
  }
  @container vehicle-sheet (width < 340px) {
    .vehicle-specs :global(.spec-icon) { display: none; }
    .vehicle-specs :global(.spec-value) { font-size: 14px; }
  }
</style>
