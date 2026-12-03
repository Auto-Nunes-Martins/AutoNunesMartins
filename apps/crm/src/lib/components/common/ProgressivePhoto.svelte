<script lang="ts">
  import { untrack } from 'svelte';
  import { photoFraming, type PhotoFraming } from '@anm/types';
  import Skeleton from './Skeleton.svelte';

  let { identity, src, fallback, framing, alt = '', draggable, loading = false, retry = 0, ready, children }:
    { identity: string; src?: string; fallback?: string | null; framing?: PhotoFraming;
      alt?: string; draggable?: boolean; loading?: boolean; retry?: number; ready?: import('svelte').Snippet;
      children?: import('svelte').Snippet } = $props();
  let shown = $state<{ src: string; framing?: PhotoFraming; reveal: boolean }>();
  let pending = $state(false);
  let currentIdentity = '';

  $effect(() => {
    const key = identity, url = src, original = fallback, crop = framing, metadataPending = loading;
    retry;
    let cancelled = false;
    if (key !== currentIdentity) {
      currentIdentity = key;
      shown = undefined;
    }
    if (!url) { pending = false; if (!metadataPending) shown = undefined; return; }
    const previous = untrack(() => shown);
    if (previous?.src === url) {
      pending = false;
      shown = { ...previous, framing: crop };
      return;
    }
    pending = true;
    async function prepare() {
      for (const candidate of [...new Set([url, original].filter(Boolean))] as string[]) {
        const image = new Image();
        image.decoding = 'async';
        const ready = new Promise<boolean>((resolve) => {
          image.onload = () => resolve(true);
          image.onerror = () => resolve(false);
        });
        image.src = candidate;
        const cached = image.complete && image.naturalWidth > 0;
        const loaded = cached || await ready;
        if (cancelled) return;
        if (!loaded) continue;
        try { await image.decode(); } catch { /* A loaded bitmap can still be displayed. */ }
        if (cancelled) return;
        shown = { src: candidate, framing: crop, reveal: !previous && !cached };
        pending = false;
        return;
      }
      if (!cancelled) pending = false;
    }
    void prepare();
    return () => { cancelled = true; };
  });
</script>

{#if shown}
  <img src={shown.src} use:photoFraming={{ framing: shown.framing }}
    class:reveal={shown.reveal} {alt} {draggable} decoding="async" onerror={() => { shown = undefined; }} />
  {@render ready?.()}
{:else if loading || pending}
  <span class="photo-loading" data-photo-loading aria-hidden="true"><Skeleton height="100%" /></span>
{:else}
  {@render children?.()}
{/if}

<style>
  img, .photo-loading { position: absolute; inset: 0; width: 100%; height: 100%; }
  img { object-fit: cover; object-position: var(--photo-desktop, 50% 50%); }
  @media (max-width: 700px) { img { object-position: var(--photo-mobile, 50% 50%); } }
  @media (prefers-reduced-motion: no-preference) { .reveal { animation: photo-reveal 220ms ease-out; } }
  @keyframes photo-reveal { from { opacity: 0; } to { opacity: 1; } }
</style>
