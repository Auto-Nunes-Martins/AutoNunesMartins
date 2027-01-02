<script lang="ts">
  import type { LayoutId } from './layouts';
  let { layout }: { layout: LayoutId } = $props();
</script>

<svg viewBox="0 0 74 46" width="74" height="46" aria-hidden="true" data-preview={layout}>
  {#snippet car(x: number, y: number, scale: number)}
    <g transform={'translate(' + x + ' ' + y + ') scale(' + scale + ')'} fill="currentColor">
      <path d="M1 12 3 8 9 7 15 3 Q18 1.5 26 2 L32 3 40 7 48 9 50 12 49 15H2Z" />
      <path d="m12 7 5-3 6-.6 1 4Zm14-3.6L31 4l6 3.6H27Z" fill="var(--sheet)" />
      {#each [11, 40] as cx}<circle {cx} cy="14" r="4.3" fill="var(--sheet)" /><circle
          {cx}
          cy="14"
          r="2"
        />{/each}
    </g>
  {/snippet}
  <rect width="74" height="46" rx="8" fill="var(--sheet)" />
  <path d="M6 6h13" stroke="currentColor" stroke-width="2.5" />
  <circle cx="66" cy="6" r="2.5" fill="var(--action-edge)" />
  {#if layout === 'original'}
    <rect x="5" y="12" width="38" height="21" rx="4" fill="var(--color-text)" />
    <path d="M9 17h17m-17 4h11" stroke="var(--sheet)" stroke-width="1.8" />
    <rect x="9" y="25" width="10" height="4" rx="2" fill="var(--action-edge)" />
    {#each [14, 22, 30] as y}<circle cx="50" cy={y} r="2" fill="currentColor" /><path
        d={'M55 ' + y + 'h13'}
        stroke="currentColor"
        opacity=".65"
        stroke-width="2"
      />{/each}
    {#each [5, 22, 39, 56] as x}<rect
        {x}
        y="37"
        width="11"
        height="3"
        rx="1"
        fill="currentColor"
        opacity=".65"
      />{/each}
  {:else if layout === 'agenda'}
    {#each Array(7) as _, i}
      <rect
        x={6 + i * 9.2}
        y="12"
        width="6"
        height="7"
        rx="2"
        fill={i ? 'currentColor' : 'var(--action-edge)'}
        opacity={i ? 0.3 : 1}
      />
    {/each}
    {#each [24, 31, 38] as y}
      <circle cx="8" cy={y} r="2" fill="none" stroke="currentColor" />
      <path d={'M14 ' + y + 'h35m6 0h12'} stroke="currentColor" opacity=".74" stroke-width="2" />
    {/each}
  {:else if layout === 'panorama'}
    {@render car(11, 10, 1)}
    <path d="M6 36h27" stroke="currentColor" stroke-width="3" /><rect
      x="52"
      y="32"
      width="16"
      height="7"
      rx="3.5"
      fill="var(--action-edge)"
    />
  {:else if layout === 'galeria'}
    {@render car(6, 13, 0.56)}
    {@render car(40, 13, 0.56)}
    <path d="M7 29h20m15 0h20M7 35h13m22 0h13" stroke="currentColor" stroke-width="2" />
    <path d="M37 13v25" stroke="var(--action-edge)" stroke-width="2" />
  {:else if layout === 'cockpit'}
    <circle
      cx="17"
      cy="25"
      r="10"
      fill="none"
      stroke="currentColor"
      stroke-width="4"
      opacity=".22"
    />
    <path d="M17 15a10 10 0 0 1 10 10" stroke="var(--action-edge)" stroke-width="4" fill="none" />
    <path d="M37 16h29M37 23h21m-21 7h28m-28 7h17" stroke="currentColor" stroke-width="2.5" />
  {:else}
    <path d="M6 38h61" stroke="currentColor" opacity=".35" />
    {#each [9, 16, 12, 23, 20, 25] as h, i}
      <rect
        x={7 + i * 10.4}
        y={38 - h}
        width="6"
        height={h}
        rx="1"
        fill="currentColor"
        opacity=".25"
      />
    {/each}
    <path
      d="M10 29l10-7 11 4 10-11 11 3 10-5"
      fill="none"
      stroke="var(--action-edge)"
      stroke-width="2.4"
      stroke-linejoin="round"
      stroke-linecap="round"
    />
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    color: var(--color-text);
    --sheet: var(--color-bg-0);
  }
</style>
