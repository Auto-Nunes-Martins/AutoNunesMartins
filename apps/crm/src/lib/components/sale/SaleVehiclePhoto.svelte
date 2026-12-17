<script lang="ts">
  import type { GalleryPhotoFraming } from '@anm/types';
  import { CarFront, Maximize2 } from 'lucide-svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import ProgressivePhoto from '$lib/components/common/ProgressivePhoto.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import { selectPhoto } from '$lib/photos/reusablePhoto';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';

  let { cover, framing, brand, model, year, targetWidth = 320 }: {
    cover: Promise<SignedVariantPhoto | null>;
    targetWidth?: number;
    framing?: Record<string, GalleryPhotoFraming>;
    brand: string;
    model: string;
    year: number | string | null;
  } = $props();
  const name = $derived(brand + ' ' + model);
  let viewer = $state<HTMLDialogElement>(null!);
  let enlarged = $state(false);
</script>

{#snippet unavailable()}
  <span class="unavailable" role="img" aria-label="Fotografia indisponível"><CarFront size={24} strokeWidth={1.4} /></span>
{/snippet}

{#await cover}
  <Skeleton height="100%" />
{:then photo}
  {#if photo}
    <ProgressivePhoto identity={photo.path} src={selectPhoto(photo, targetWidth)?.url} fallback={photo.url}
      framing={framing?.[photo.path]?.card ?? undefined} alt={name}>
      {#snippet ready()}
        <button type="button" aria-haspopup="dialog" aria-label={'Ampliar fotografia de ' + name}
          onclick={() => { enlarged = true; viewer.showModal(); }}>
          <Maximize2 size={15} aria-hidden="true" />
        </button>
      {/snippet}
      {@render unavailable()}
    </ProgressivePhoto>
    <dialog class="sale-photo-viewer crm-dialog-motion" aria-label={'Fotografia de ' + name} bind:this={viewer}>
      <header>
        <h2>{brand} <span>{model}</span></h2>
        {#if year}<small>{year}</small>{/if}
        <DialogDismiss ondismiss={() => viewer.close()} />
      </header>
      <div class="full-photo" style:aspect-ratio={photo.width && photo.height ? photo.width / photo.height : 1.5}>
        {#if enlarged}
          <ProgressivePhoto identity={photo.path} src={selectPhoto(photo, 1440)?.url} fallback={photo.url} alt={name}>
            {@render unavailable()}
          </ProgressivePhoto>
        {/if}
      </div>
    </dialog>
  {:else}
    {@render unavailable()}
  {/if}
{/await}

<style>
  .unavailable, button { position: absolute; inset: 0; display: grid; }
  .unavailable { place-items: center; color: var(--color-text-muted); }
  button {
    place-items: end;
    padding: 10px;
    cursor: zoom-in;
    color: white;
    background: linear-gradient(140deg, transparent 56%, #000a);
    border-radius: inherit;
    box-shadow: none;
    opacity: 0;
  }
  button:is(:hover, :focus-visible) { opacity: 1; outline-offset: -3px; }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: opacity 180ms ease; }
  }
  .sale-photo-viewer {
    margin: auto;
    width: min(94vw, 960px);
    max-width: none;
    max-height: 92dvh;
    padding: 0;
    background: var(--color-bg-1);
    color: var(--color-text);
    border: 1px solid var(--color-border);
    border-radius: 10px;
    box-shadow: 0 24px 80px #0009;
    overscroll-behavior: contain;
  }
  .sale-photo-viewer::backdrop { background: #000b; backdrop-filter: blur(4px); }
  :global(html:has(.sale-photo-viewer:modal)) { overflow: hidden; }
  header {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 60px;
    padding: 14px 62px 14px clamp(16px, 3vw, 24px);
    border-bottom: 1px solid var(--color-border);
  }
  h2 { font: 600 clamp(16px, 2vw, 19px)/1.3 var(--font-sans); letter-spacing: -.02em; overflow-wrap: anywhere; }
  h2 span { color: var(--color-red-soft); }
  small { padding-left: 14px; border-left: 1px solid var(--color-border-strong); color: var(--color-text-muted); font: 500 14px/1.2 var(--font-sans); }
  header :global(.dialog-dismiss) { inset: calc(50% - 18px) 12px auto auto; }
  .full-photo { position: relative; width: 100%; max-height: calc(90dvh - 60px); background: var(--color-bg-0); }
  .full-photo :global(img) { object-fit: contain; }
</style>
