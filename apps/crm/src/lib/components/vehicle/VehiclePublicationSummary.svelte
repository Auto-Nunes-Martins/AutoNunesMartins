<script lang="ts">
  import '$lib/styles/vehicleStateTags.css';
  import { ArrowUpRight, Globe, Facebook } from 'lucide-svelte';
  import type { FacebookHistory } from '@anm/types';
  import { websiteVisibility, type WebsiteVehicle } from '$lib/vehicles/websiteVisibility';

  let {
    vehicle,
    editor = false,
    history,
    publicHref,
  }: { editor?: boolean; vehicle: WebsiteVehicle; history?: FacebookHistory | null | Promise<FacebookHistory | null>; publicHref?: string } =
    $props();
  const website = $derived(websiteVisibility(vehicle).visible);
</script>

{#snippet facebookGlyph()}
  <span class="vehicle-publication-glyph tag facebook" role="img" aria-label="Facebook">
    <Facebook size={18} aria-hidden="true" />
  </span>
{/snippet}

{#snippet channels(facebook: boolean)}
  {#if website || facebook}
    <div class="published-channels vehicle-publication-frame" class:editor class:linked={website && publicHref}
      role="group" aria-label="Publicado em">
      {#if website && publicHref}
        <a class="site-link" href={publicHref} target="_blank" rel="noopener noreferrer"
          aria-label="Ver ficha pública no Website (abre num novo separador)">
          <span class="caption" aria-hidden="true">
            <span class="publication-label">Publicado em</span>
            <span class="action-label">Ver ficha <ArrowUpRight size={13} /></span>
          </span>
          <span class="publication-icons">
            <span class="vehicle-publication-glyph tag">
              <Globe size={18} aria-hidden="true" />
              <span class="touch-arrow" aria-hidden="true"><ArrowUpRight /></span>
            </span>
          </span>
        </a>
        {#if facebook}{@render facebookGlyph()}{/if}
      {:else}
        <span class="publication-label">Publicado em</span>
        <div class="publication-icons">
          {#if website}<span class="vehicle-publication-glyph tag" role="img" aria-label="Website"><Globe size={18} aria-hidden="true" /></span>{/if}
          {#if facebook}{@render facebookGlyph()}{/if}
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#await history}{@render channels(false)}{:then data}
  {@render channels(
    !!data?.posts?.some((post) => post.kind !== 'link' && post.state === 'published'),
  )}
{:catch}{@render channels(false)}{/await}

<style>
  .published-channels {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 6px 5px 13px;
  }
  .publication-label {
    color: var(--color-text);
    font: 600 12px/1.4 var(--font-sans);
  }
  .publication-icons {
    display: flex;
    gap: 5px;
    padding-left: 9px;
    border-left: 1px solid var(--color-border);
  }
  .tag {
    width: 36px;
    min-height: 34px;
    color: var(--color-website);
  }
  .tag :global(svg) {
    width: 18px;
    height: 18px;
  }
  .facebook {
    color: var(--color-info);
  }

  .published-channels.editor { gap: 12px; }
  .editor .publication-icons { gap: 6px; padding-left: 11px; }
  @media (prefers-reduced-motion: no-preference) {
    .editor .tag { animation: channel-in 260ms var(--ease-brand); }
    @keyframes channel-in {
      from { opacity: 0; transform: translateX(4px); }
    }
  }
  .published-channels.linked { gap: 5px; }
  .site-link { display: flex; align-items: center; gap: 10px; text-decoration: none; }
  .caption { display: grid; align-items: center; }
  .caption > span { grid-area: 1 / 1; }
  .action-label {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--color-text);
    font: 600 12px/1.4 var(--font-sans);
    white-space: nowrap;
    opacity: var(--show-action, 0);
  }
  .action-label :global(svg) { color: var(--color-website); }
  .site-link:focus-visible { outline: none; }
  .site-link:focus-visible .tag { outline: 2px solid currentColor; outline-offset: 2px; }
  .site-link:is(:focus-visible, :active) { --show-action: 1; }
  @media (hover: hover) {
    .site-link:hover { --show-action: 1; }
  }
  .caption .publication-label { opacity: calc(1 - var(--show-action, 0)); }
  .touch-arrow { display: none; }
  .site-link .tag {
    border-color: color-mix(in srgb, currentColor calc(55% + var(--show-action, 0) * 35%), transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .caption .publication-label {
      transition: opacity 80ms ease-out;
      transition-delay: calc((1 - var(--show-action, 0)) * 80ms);
    }
    .action-label {
      transform: translateX(calc((1 - var(--show-action, 0)) * 5px));
      transition: opacity 100ms ease-out, transform 180ms ease-out;
      transition-delay: calc(var(--show-action, 0) * 80ms), 0s;
    }
    .site-link .tag { transition: border-color 180ms ease-out; }
  }
  @media (pointer: coarse) {
    .site-link { min-height: 44px; }
  }
  @media (hover: none) {
    .site-link .tag { position: relative; }
    .touch-arrow { display: grid; position: absolute; top: 1px; right: 1px; }
    .touch-arrow :global(svg) { width: 9px; height: 9px; }
  }
</style>
