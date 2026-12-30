<script lang="ts">
  import { page } from '$app/stores';
  import { replaceState } from '$app/navigation';
  import { Camera, ChevronDown } from 'lucide-svelte';
  import river from '$lib/assets/optimized/paisagens-v2/catalogo-ponte-rev.webp';
  import bridge from '$lib/assets/optimized/visita-v2/arcos.webp';
  import cabin from '$lib/assets/optimized/cabin/interior-crop-1280.webp';
  import DiscoverVehicles from './DiscoverVehicles.svelte';
  import { roadScenes } from './roadScenes';

  const choices = [
    { id: 'serra', name: 'Serra', scene: roadScenes.catalog },
    { id: 'rio', name: 'Rio', scene: photo(river, 1024, 1536, '50% 49%', 1.12) },
    { id: 'ponte', name: 'Ponte', scene: photo(bridge, 1672, 941, '54% 46%', 1.15) },
    { id: 'interior', name: 'Interior', scene: photo(cabin, 1280, 1418, '62% 48%', .85) },
  ];

  function photo(src: string, width: number, height: number, focus: string, exposure: number) {
    return {
      src, width, height, portrait: src, desktop: src, portraitAspectRatio: width / height,
      focus, mobileFocus: focus, saturation: .63, exposure,
    };
  }

  const selected = $derived(($page.state as { discoverPhoto?: string })?.discoverPhoto
    ?? $page.url.searchParams.get('descobrir'));
  const current = $derived(choices.find(item => item.id === selected) ?? choices[0]!);
  let request = 0;

  async function choose(control: HTMLSelectElement) {
    const next = choices.find(item => item.id === control.value);
    const id = ++request;
    if (!next || next === current) return;
    const image = new Image();
    image.src = next.scene.src;
    try {
      await image.decode();
    } catch {
      if (id === request) control.value = current.id;
      return;
    }
    if (!control.isConnected || id !== request) return;
    const url = new URL(location.href);
    url.searchParams.set('descobrir', next.id);
    replaceState(url, { ...$page.state, discoverPhoto: next.id });
  }
</script>

<div class="catalog-preview" id="descobrir">
  <DiscoverVehicles background={current.scene} />
  <label>
    <Camera size={15} aria-hidden="true" />
    <select aria-label="Fotografia de Ver todas as viaturas" value={current.id} onchange={event => choose(event.currentTarget)}>
      {#each choices as item}
        <option value={item.id}>{item.name}</option>
      {/each}
    </select>
    <ChevronDown size={14} aria-hidden="true" />
  </label>
</div>

<style>
  .catalog-preview { scroll-margin-block-start: 120px; }
  label {
    position: absolute;
    top: 12px;
    right: 12px;
    display: flex;
    align-items: center;
    color: #fff;
    background: rgb(16 17 20 / 88%);
    border: 1px solid #ffffff47;
    border-radius: 6px;
    color-scheme: dark;
  }
  label :global(svg) { position: absolute; pointer-events: none; }
  label :global(svg:first-child) { left: 10px; }
  label :global(svg:last-child) { right: 8px; }
  select {
    appearance: none;
    cursor: pointer;
    background: none;
    border: 0;
    padding: 0 29px 0 33px;
    min-height: 34px;
    color: inherit;
    font: 500 13px/1.3 var(--site-font);
    letter-spacing: -.012em;
  }
  option { color: white; background: #191a1c; }
  label:focus-within { outline: 2px solid white; outline-offset: 3px; }
  select:focus { outline: none; }
  @media (pointer: coarse) { select { min-height: 42px; font-size: 16px; } }
  @media (hover: hover) { label:hover { background: #191a1c; border-color: #ffffff9e; } }
</style>
