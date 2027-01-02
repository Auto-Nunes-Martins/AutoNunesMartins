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
  }: {
    embedded?: boolean;
    vehicle: WebsiteVehicle;
    history?: FacebookHistory | null | Promise<FacebookHistory | null>;
    publicHref?: string;
  } = $props();
  const website = $derived(websiteVisibility(vehicle).visible);
</script>

{#snippet facebookGlyph()}
  <span class="vehicle-publication-glyph tag facebook" role="img" aria-label="Facebook">
    <Facebook size={18} aria-hidden="true" />
  </span>
{/snippet}

{#snippet channels(facebook: boolean)}
  {#if website || facebook}
    <div
      class="published-channels"
      class:vehicle-publication-frame={!embedded}
      class:linked={website && publicHref}
      role="group"
      aria-label="Publicado em"
    >
      {#if website && publicHref}
        <a
          class="site-link"
          href={publicHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ver no site · ficha pública (abre num novo separador)"
          title="Ver ficha no site num novo separador"
        >
          <span class="caption">Ver no site <ArrowUpRight size={14} aria-hidden="true" /></span>
          <span class="publication-icons">
            <span class="vehicle-publication-glyph tag" role="img" aria-label="Website">
              <Globe size={18} aria-hidden="true" />
            </span>
          </span>
        </a>
        {#if facebook}{@render facebookGlyph()}{/if}
      {:else}
        <span class="publication-label vehicle-publication-label"
          >{website && facebook
            ? 'Site e Facebook'
            : website
              ? 'Publicado no site'
              : 'Publicado no Facebook'}</span
        >
        <div class="publication-icons">
          {#if website}<span class="vehicle-publication-glyph tag" role="img" aria-label="Website"
              ><Globe size={18} aria-hidden="true" /></span
            >{/if}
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
  .published-channels.vehicle-publication-frame {
    min-height: 46px;
  }
  .publication-icons {
    display: flex;
    gap: 5px;
  }
  @container vehicle-save-layout (max-width: 540px) {
    .published-channels {
      margin-left: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-publication-frame .tag {
      animation: channel-in 260ms var(--ease-brand);
    }
    @keyframes channel-in {
      from {
        opacity: 0;
        transform: translateX(4px);
      }
    }
  }
  .published-channels.linked {
    gap: 5px;
  }
  .site-link {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    text-decoration: none;
  }
  .site-link {
    flex-direction: row-reverse;
    gap: 6px;
    border-radius: 22px;
    padding-inline: 12px;
    background: var(--color-bg-1);
  }
  .site-link :global(.tag) {
    width: 17px;
  }
  .caption {
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
    font: 655 13px/1.35 var(--font-sans);
  }
  .site-link:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .site-link:is(:hover, :focus-visible) {
    color: var(--color-website);
    background: var(--color-bg-3);
  }
  .site-link:is(:hover, :focus-visible) .caption :global(svg) {
    transform: translate(1px, -1px);
  }
  .site-link:global([data-crm-press]) .caption :global(svg) {
    transform: translate(-1px, 1px);
  }
  @media (prefers-reduced-motion: no-preference) {
    .caption :global(svg) {
      transition: transform 0.19s var(--ease-brand);
    }
  }
</style>
