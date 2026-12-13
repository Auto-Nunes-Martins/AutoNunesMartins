<script lang="ts">
  import '$lib/styles/vehicleStateTags.css';
  import { ArrowUpRight, Globe, Facebook } from 'lucide-svelte';
  import type { FacebookHistory } from '@anm/types';
  import { websiteVisibility, type WebsiteVehicle } from '$lib/vehicles/websiteVisibility';

  let {
    vehicle,
    embedded = false,
    history,
    publicHref,
  }: { embedded?: boolean; vehicle: WebsiteVehicle; history?: FacebookHistory | null | Promise<FacebookHistory | null>; publicHref?: string } =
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
    <div class="published-channels" class:vehicle-publication-frame={!embedded} class:linked={website && publicHref}
      role="group" aria-label="Publicado em">
      {#if website && publicHref}
        <a class="site-link" href={publicHref} target="_blank" rel="noopener noreferrer"
          aria-label="Ver ficha pública no Website (abre num novo separador)">
          <span class="caption" aria-hidden="true">
            <span class="publication-label vehicle-publication-label">Publicado em</span>
            <span class="action-label">Ver ficha <ArrowUpRight size={13} /></span>
          </span>
          <span class="publication-icons">
            <span class="vehicle-publication-glyph tag" role="img" aria-label="Website">
              <Globe size={18} aria-hidden="true" />
              <span class="touch-arrow" aria-hidden="true"><ArrowUpRight /></span>
            </span>
          </span>
        </a>
        {#if facebook}{@render facebookGlyph()}{/if}
      {:else}
        <span class="publication-label vehicle-publication-label">Publicado em</span>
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
    padding-inline: 10px;
  }
  .published-channels.vehicle-publication-frame { min-height: 46px; }
  .publication-icons {
    display: flex;
    gap: 5px;
  }
  @container vehicle-save-layout (max-width: 540px) {
    .published-channels { margin-left: 0; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-publication-frame .tag { animation: channel-in 260ms var(--ease-brand); }
    @keyframes channel-in {
      from { opacity: 0; transform: translateX(4px); }
    }
  }
  .published-channels.linked { gap: 5px; }
  .site-link {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    text-decoration: none;
  }
  .caption {
    display: grid;
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
  }
  .caption > span {
    grid-area: 1 / 1;
    padding-block: 2px;
  }
  .action-label {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--color-text);
    font: 600 12px/1.4 var(--font-sans);
    justify-self: center;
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
  @media (prefers-reduced-motion: no-preference) {
    /* Both labels share the same grid cell and reverse from their current position. */
    .caption > span {
      transition: transform 290ms var(--ease-brand), opacity 210ms ease;
    }
    .caption .publication-label {
      transform: translateY(calc(-100% * var(--show-action, 0)));
    }
    .action-label {
      transform: translateY(calc(100% * (1 - var(--show-action, 0))));
    }
    .action-label :global(svg) {
      --offset: calc(1 - var(--show-action, 0));
      transform: translate(calc(-4px * var(--offset)), calc(4px * var(--offset)));
      transition: transform 340ms var(--ease-brand);
    }
  }
  @media (hover: none) {
    .site-link .tag { position: relative; }
    .touch-arrow { display: grid; position: absolute; top: 1px; right: 1px; }
    .touch-arrow :global(svg) { width: 9px; height: 9px; }
  }
</style>
