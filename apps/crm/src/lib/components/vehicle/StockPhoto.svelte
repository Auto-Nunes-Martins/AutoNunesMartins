<script lang="ts">
  import { CarFront } from 'lucide-svelte';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { useMedia } from '$lib/media/presentation';
  import type { CommercialVehicle } from './stock';
  const { vehicleImage } = useMedia();
  let {
    vehicle,
    priority = false,
  }: {
    vehicle: Pick<CommercialVehicle, 'thumbnailUrl' | 'thumbnailOriginalUrl'>;
    priority?: boolean;
  } = $props();
  const photo = $derived(vehicleImage(vehicle.thumbnailUrl));
  let failed = $state<string | null>();
</script>

{#if photo.src && failed !== photo.src}
  <img
    src={photo.src}
    use:photoFallback={vehicle.thumbnailOriginalUrl ?? photo.src}
    width="600"
    height="400"
    style:object-position={photo.focus ?? undefined}
    loading={priority ? 'eager' : 'lazy'}
    onerror={() => (failed = photo.src)}
    alt=""
  />
{:else}
  <span class="placeholder"
    ><CarFront strokeWidth={1.4} size={36} /><span>Sem fotografia</span></span
  >
{/if}

<style>
  img,
  .placeholder {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .placeholder {
    display: grid;
    place-items: center;
    place-content: center;
    gap: 6px;
    color: var(--color-text-muted);
    font: 615 12px/1.35 var(--font-sans);
    background: linear-gradient(120deg, var(--color-bg-1), var(--color-bg-3));
    container-type: inline-size;
  }
  @container (width < 155px) {
    .placeholder span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    img {
      transition: scale 0.32s var(--ease-brand);
    }
  }
</style>
