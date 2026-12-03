<script lang="ts">
  import '$lib/styles/vehicleStateTags.css';
  import { Globe, Facebook } from 'lucide-svelte';
  import type { FacebookHistory } from '@anm/types';
  import { websiteVisibility, type WebsiteVehicle } from '$lib/vehicles/websiteVisibility';

  let {
    vehicle,
    history,
  }: { vehicle: WebsiteVehicle; history?: FacebookHistory | null | Promise<FacebookHistory | null> } =
    $props();
  const website = $derived(websiteVisibility(vehicle).visible);
</script>

{#snippet channels(facebook: boolean)}
  {#if website || facebook}
    <div class="published-channels vehicle-publication-frame">
      <span class="publication-label">Publicado em</span>
      <div class="publication-icons">
        {#if website}<span class="vehicle-publication-glyph tag" role="img" aria-label="Website"
            ><Globe size={15} aria-hidden="true" /></span
          >{/if}
        {#if facebook}<span
            class="vehicle-publication-glyph tag facebook"
            role="img"
            aria-label="Facebook"><Facebook size={15} aria-hidden="true" /></span
          >{/if}
      </div>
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
</style>
