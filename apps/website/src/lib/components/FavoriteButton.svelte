<script lang="ts">
  import { selectionFeedback } from '$lib/features/ui/pressFeedback';
  import { Heart } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { useFavorites } from '$lib/favorites';
  let {
    id,
    name,
    text = false,
    onPhoto = false,
  }: { id: string; name: string; text?: boolean; onPhoto?: boolean } = $props();
  const favorites = useFavorites();
  const { ids, ready } = favorites;
  const selected = $derived($ids.includes(id));
</script>

<button
  class="selection-action"
  type="button"
  class:with-text={text}
  class:on-photo={onPhoto}
  class:selected
  disabled={!$ready}
  aria-pressed={selected}
  aria-label={text
    ? `${selected ? 'Guardada' : 'Guardar'}: ${name}${selected ? ' — remover dos favoritos' : ' nos favoritos'}`
    : `${selected ? 'Remover' : 'Guardar'} ${name}${selected ? ' dos favoritos' : ' nos favoritos'}`}
  onclick={async (event) => {
    event.stopPropagation();
    const button = event.currentTarget;
    const before = selected;
    favorites.toggle(id, name);
    await tick();
    if (before !== selected) selectionFeedback(button, selected);
    if (!button.isConnected)
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }}
>
  <Heart size={18} strokeWidth={1.5} fill={selected ? 'currentColor' : 'none'} aria-hidden="true" />
  {#if text}{selected ? 'Guardada' : 'Guardar'}{/if}
</button>

<style>
  button {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-width: 44px;
    min-height: 44px;
    padding: 10px;
    background: none;
    border: none;
    border-radius: 50%;
    color: var(--muted);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  button.with-text {
    border-radius: 30px;
  }
  button.selected {
    color: var(--red);
  }
  button.on-photo {
    background: transparent;
    color: #fff;
  }
  button.on-photo :global(svg) {
    filter: drop-shadow(0 1px 1px #000c) drop-shadow(0 0 1px #000c);
  }
  button.on-photo.selected {
    color: var(--red);
  }
  button.on-photo:focus-visible {
    outline: 2px solid #fff;
    box-shadow: 0 0 0 4px #0009;
  }
  button:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 3px;
  }
  button:disabled {
    opacity: 0.5;
    cursor: wait;
  }
  @media (hover: hover) {
    button:hover {
      color: var(--red);
      background: color-mix(in srgb, var(--text) 5%, transparent);
    }
  }
  @media (hover: hover) {
    button.on-photo:hover {
      background: transparent;
      color: #fff;
    }
    button.on-photo:hover :global(svg) {
      stroke-width: 2;
    }
    button.on-photo.selected:hover {
      color: var(--red);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 140ms, background-color 140ms; }
  }
</style>
