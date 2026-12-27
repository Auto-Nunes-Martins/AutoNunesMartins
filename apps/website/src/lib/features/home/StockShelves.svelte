<script lang="ts">
  import type { Snippet } from 'svelte';
  import { page } from '$app/stores';

  let { children, filters, closeFilters }: { children: Snippet; filters: Snippet; closeFilters: () => void } = $props();
  let deals = $state(false);

  function showDeals() {
    deals = true;
    closeFilters();
  }

  function follow(hash: string) {
    if (hash === '#campanhas') showDeals();
    if (hash === '#selecao') deals = false;
  }
  $effect(() => follow($page.url.hash));

  // Also handle a second tap on the same fragment, which needn't change the URL.
  function followLink(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest('a');
    if (link && link.pathname === location.pathname) follow(link.hash);
  }
</script>

<svelte:window onclick={followLink} onhashchange={() => follow(location.hash)} />
<div class="stock-shelves" class:deals>
  <div class="stock-heading">
    <h2>Novidades no stand<span>.</span></h2>
    <div role="group" aria-label="Viaturas do stand" class="stock-switch">
      <button type="button" aria-controls="selecao" aria-pressed={!deals} onclick={() => deals = false}>
        Novidades
      </button>
      <button type="button" aria-controls="campanhas" aria-pressed={deals} onclick={showDeals}>
        Campanhas
      </button>
    </div>
    {@render filters()}
  </div>
  {@render children()}
</div>

<style>
  .stock-shelves { display: contents; }
  .stock-heading, .stock-switch { display: none; }
  @media (max-width: 700px) and (scripting: enabled) {
    .stock-shelves {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'heading' 'cars' 'selection';
      align-items: start;
      row-gap: 0;
    }
    .stock-heading {
      grid-area: heading;
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: var(--site-frame);
      margin: 0 auto 22px;
      min-height: 48px;
    }
    .stock-heading h2 {
      margin: 0;
      font: 550 var(--site-title-section)/1.15 'ANM Inter', Arial, sans-serif;
      letter-spacing: -.05em;
    }
    .stock-heading h2 span { color: var(--red); }
    .stock-shelves:has(> :global(.campaign-strip)) .stock-heading {
      border-bottom: 1px solid var(--line);
    }
    .stock-shelves:has(> :global(.campaign-strip)) h2,
    .stock-shelves.deals:has(> :global(.campaign-strip)) :global(.news-filters) { display: none; }
    .stock-shelves:has(> :global(.campaign-strip)) .stock-switch {
      display: flex;
      align-self: stretch;
      gap: clamp(18px, 6vw, 36px);
    }
    .stock-switch button {
      position: relative;
      font: 550 clamp(19px, 5.7vw, 28px)/1.15 'ANM Inter', Arial, sans-serif;
      letter-spacing: -.044em;
      min-height: 56px;
      padding: 8px 0 16px;
      color: var(--muted);
      background: none;
      border: none;
      cursor: pointer;
    }
    .stock-switch button[aria-pressed='true'] { color: var(--text); }
    .stock-switch button::after {
      content: '';
      position: absolute;
      inset: auto 0 -1px;
      background: var(--red);
      height: 2px;
      transform-origin: right;
      transform: scaleX(0);
    }
    .stock-switch button + button::after { transform-origin: left; }
    .stock-switch button[aria-pressed='true']::after { transform: scaleX(1); }
    .stock-switch button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    .stock-shelves > :global(.stand-selection) { grid-area: selection; }
    .stock-shelves > :global(:is(.campaign-strip, .showroom)) {
      grid-area: cars;
      min-width: 0;
    }
    .stock-shelves:not(.deals) > :global(.campaign-strip),
    .stock-shelves.deals > :global(.campaign-strip) ~ :global(.showroom) {
      visibility: hidden;
      pointer-events: none;
      opacity: 0;
    }
    @media (prefers-reduced-motion: no-preference) {
      .stock-switch button { transition: color 180ms; }
      .stock-switch button::after { transition: transform 190ms ease; }
      .stock-shelves > :global(:is(.campaign-strip, .showroom)) { transition: opacity 190ms ease, visibility 190ms; }
    }
  }
</style>
