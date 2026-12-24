<script lang="ts">
  import { page } from '$app/stores';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import { publicErrorCopy } from '$lib/publicError';
  const vehicleDocument = $derived($page.error?.vehicleDocument);
  function restoreListing(container: HTMLElement, listing: HTMLElement) {
    container.append(listing);
  }
  const content = $derived(publicErrorCopy($page.status, $page.url.pathname));
  const unavailableVehicle = $derived(
    $page.status === 404 ? $page.error?.unavailableVehicle : undefined,
  );
</script>

<svelte:head>
  {#if !vehicleDocument}<title
      >{unavailableVehicle
        ? `${unavailableVehicle.brand} ${unavailableVehicle.model} ${unavailableVehicle.year} — Já não disponível`
        : content.title} — Auto Nunes Martins</title
    >
    <meta name="robots" content="noindex, follow" />{/if}
</svelte:head>
{#if vehicleDocument}
  <!-- Leave metadata from the successful document intact. Follow links with fresh HTTP requests. -->
  <div data-sveltekit-reload data-preserved-listing use:restoreListing={vehicleDocument}></div>
{:else}
  <SitePage id="unavailable" errorStatus={$page.status} {unavailableVehicle} />
{/if}
