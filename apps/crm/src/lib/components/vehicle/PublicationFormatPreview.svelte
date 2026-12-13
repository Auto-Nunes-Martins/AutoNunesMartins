<script lang="ts">
  import { publicationFormats, type PublicationFormat } from './publicationFormats';
  import { ChevronLeft, ChevronRight, Images } from 'lucide-svelte';
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';

  let {
    channel,
    photos,
    title,
    facts,
    price,
    description,
  }: {
    channel: PublicationFormat;
    photos: SignedVariantPhoto[];
    title: string;
    facts: string[];
    price: string;
    description: string;
  } = $props();
  let index = $state(0);
  const current = $derived(Math.min(index, Math.max(0, photos.length - 1)));
  const photo = $derived(photos[current]);
  const instagram = $derived(channel === 'instagram');
</script>

<section
  class="format"
  class:listing={!instagram}
  aria-label={'Pré-visualização de ' + publicationFormats[channel]}
>
  <div class="media">
    {#if photo?.url}<img
        use:reusablePhoto={{ photo }}
        alt={'Fotografia ' + (current + 1) + ' de ' + photos.length}
      />
    {:else}<Images size={24} aria-label="Sem fotografia" />{/if}
    {#if photos.length > 1}
      <span class="count" aria-live="polite">{current + 1} / {photos.length}</span>
      <div class="navigation">
        <button
          type="button"
          aria-label="Fotografia anterior"
          disabled={current === 0}
          onclick={() => (index = current - 1)}><ChevronLeft size={18} /></button
        >
        <button
          type="button"
          aria-label="Fotografia seguinte"
          disabled={current === photos.length - 1}
          onclick={() => (index = current + 1)}><ChevronRight size={18} /></button
        >
      </div>
    {/if}
  </div>
  <div class="copy">
    <span>{instagram ? 'Carrossel' : 'Anúncio'} · {publicationFormats[channel]}</span>
    <strong>{title}</strong>
    {#if !instagram}<b>{price}</b>
      <p>{facts.filter(Boolean).join(' · ')}</p>{/if}
    {#if description}<p class="description">{description}</p>{/if}
  </div>
</section>

<style>
  .format {
    display: grid;
    max-width: 350px;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .format.listing {
    max-width: 580px;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .media {
    position: relative;
    display: grid;
    place-items: center;
    min-width: 0;
    aspect-ratio: 1;
    background: var(--color-bg-2);
  }
  .listing .media {
    aspect-ratio: 4/3;
    align-self: start;
  }
  img {
    position: absolute;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .count,
  button {
    color: white;
    background: #10131dc9;
    border-radius: 24px;
  }
  .count {
    position: absolute;
    top: 9px;
    right: 9px;
    font: 600 11px var(--font-sans);
    padding: 4px 9px;
  }
  .navigation {
    position: absolute;
    inset-inline: 6px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    justify-content: space-between;
  }
  button {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    cursor: pointer;
  }
  button:disabled {
    visibility: hidden;
  }
  button:hover {
    background: #080b11;
  }
  button:focus-visible {
    outline: 2px solid white;
    outline-offset: 2px;
  }
  .copy {
    display: grid;
    align-content: start;
    gap: 5px;
    padding: 12px 15px;
    overflow-wrap: anywhere;
  }
  .copy > span,
  p {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  strong {
    font: 650 17px/1.2 var(--font-display);
  }
  .description {
    white-space: pre-line;
    max-height: 7em;
    overflow: auto;
  }
  @container publication (max-width:500px) {
    .format.listing {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
