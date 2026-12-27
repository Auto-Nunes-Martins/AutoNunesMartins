<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ArrowUpRight, SlidersHorizontal, X } from 'lucide-svelte';
  import type { PublicCatalog } from '$lib/publicVehicles';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import HeroSearch from './HeroSearch.svelte';

  let { brands, models }: {
    brands: PublicBrandDirectory['brands'];
    models: PublicCatalog['facets']['models'];
  } = $props();

  let panel: HTMLDialogElement;
  let mounted = $state(false);
  async function filters() {
    mounted = true;
    await tick();
    panel.showModal();
  }
  onMount(() => {
    const mobile = matchMedia('(max-width: 700px)');
    const desktop = () => { if (!mobile.matches && panel.open) panel.close(); };
    mobile.addEventListener('change', desktop);
    return () => mobile.removeEventListener('change', desktop);
  });
</script>

<div class="mobile-catalog">
  <a href="/viaturas">Ver viaturas <ArrowUpRight size={20} aria-hidden="true" /></a>
  <button type="button" class="filter-toggle" aria-haspopup="dialog" onclick={filters}>
    <SlidersHorizontal size={17} aria-hidden="true" /> Filtrar
  </button>
</div>
<dialog bind:this={panel} aria-labelledby="mobile-vehicle-filters" closedby="any">
  <div class="sheet-heading">
    <h2 id="mobile-vehicle-filters">Filtrar viaturas</h2>
    <button type="button" aria-label="Fechar filtros" onclick={() => panel.close()}><X size={21} /></button>
  </div>
  {#if mounted}
    <HeroSearch {brands} {models} sheet onclose={() => panel.close()} />
  {/if}
</dialog>

<style>
  .mobile-catalog { display: none; }
  @media (max-width: 700px) {
    .mobile-catalog {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: stretch;
      font-size: 15px;
    }
  }
  .mobile-catalog a, .filter-toggle, .sheet-heading button {
    display: flex;
    align-items: center;
    font: inherit;
    border-radius: 6px;
    cursor: pointer;
    min-height: 52px;
    color: #fff;
  }
  .mobile-catalog a {
    padding: 0 20px;
    font-weight: 600;
    background: var(--red, #e30613);
    justify-content: space-between;
  }
  .filter-toggle {
    font-weight: 500;
    padding: 0 19px;
    gap: 10px;
    border: 1px solid #ffffff59;
    background: #10111388;
  }
  .mobile-catalog :is(a,button):active { scale: .98; }
  @media (max-width: 359px) {
    .filter-toggle, .mobile-catalog a { padding-inline: 14px; }
    .mobile-catalog { font-size: 14px; gap: 9px; }
  }
  @media (scripting: none) {
    .filter-toggle { display: none; }
    .mobile-catalog { grid-template-columns: 1fr; }
  }
  :global(html:has(dialog[open] > .sheet-heading > #mobile-vehicle-filters)) { overflow: hidden; }
  dialog {
    position: fixed;
    inset: auto 0 0;
    width: 100%;
    max-width: 700px;
    max-height: 94dvh;
    margin: 0 auto;
    border: 0;
    border-top: 1px solid #ffffff24;
    border-radius: 16px 16px 0 0;
    padding: 18px 20px max(24px, env(safe-area-inset-bottom));
    background: #18191c;
    color: #fff;
    overscroll-behavior: contain;
    overflow-y: auto;
  }
  dialog::backdrop { background: #000a; }
  .sheet-heading { display: flex; align-items: center; justify-content: space-between; }
  .sheet-heading h2 { font-size: 25px; line-height: 1.15; font-weight: 550; letter-spacing: -.04em; }
  .sheet-heading button {
    width: 44px;
    min-height: 44px;
    justify-content: center;
    background: transparent;
    border: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .mobile-catalog :is(button,a) { transition: scale 130ms ease; }
    dialog[open] { animation: rise 240ms cubic-bezier(.22,.75,.22,1); }
    @keyframes rise { from { translate: 0 28px; opacity: 0; } }
  }
</style>
