<script lang="ts">
  import { licensePlatePtSchema } from '@anm/types';
  let { plate, large = false }: { plate: string; large?: boolean } = $props();
  // Existing registrations can also use the historical series AA-00-00.
  const historicalSeries = /^[A-Z]{2}([ -]?)\d{2}\1\d{2}$/i;
  const portuguese = $derived(licensePlatePtSchema.safeParse(plate).success || historicalSeries.test(plate.trim()));
  const stars = Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    return 'translate(' + (6 + 4.65 * Math.sin(angle)) + ' ' + (6 - 4.65 * Math.cos(angle)) + ')';
  });
</script>

<span class="vehicle-plate" class:large title="Matrícula">
  <span class="sr-only">Matrícula </span>
  <span class="plate-band" class:portuguese aria-hidden="true">
    {#if portuguese}
      <svg viewBox="0 0 12 12" focusable="false">
        {#each stars as transform}
          <path {transform} d="M0-1.1 .26-.35 1.05-.34 .42.14 .65.89 0 .45 -.65.89 -.42.14 -1.05-.34 -.26-.35Z" />
        {/each}
      </svg>
      <span>P</span>
    {/if}
  </span>
  <span class="registration">{plate}</span>
</span>

<style>
  .vehicle-plate {
    --plate-height: 24px;
    display: inline-flex;
    align-items: stretch;
    vertical-align: middle;
    justify-self: start;
    box-sizing: border-box;
    min-width: calc(var(--plate-height) * 4.72);
    min-height: var(--plate-height);
    padding: 1px;
    border: 1px solid #787f80;
    border-radius: 4px;
    background: #202728;
    color: #141819;
    font: 700 16px/1 var(--font-display);
    font-variant-numeric: tabular-nums;
    letter-spacing: .065em;
    white-space: pre;
  }
  .vehicle-plate.large {
    --plate-height: 29px;
    font-size: 20px;
  }
  .plate-band {
    display: flex;
    flex: 0 0 calc(var(--plate-height) * .54);
    flex-direction: column;
    align-items: center;
    justify-content: space-evenly;
    border-radius: 2px 0 0 2px;
    background: #455668;
    color: white;
    font: 700 calc(var(--plate-height) * .34)/1 var(--font-sans);
    letter-spacing: 0;
  }
  .plate-band.portuguese { background: #183e91; }
  .plate-band svg { width: calc(var(--plate-height) * .38); height: auto; fill: #ffda51; }
  .registration {
    display: grid;
    flex: 1;
    place-items: center;
    border-radius: 0 2px 2px 0;
    padding-inline: .44em;
    background: #edf0ea;
  }
</style>
