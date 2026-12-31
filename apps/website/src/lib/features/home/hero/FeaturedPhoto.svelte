<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { photoFraming, type PhotoFraming } from '@anm/types';
  import { featuredPhotoSizesForRatio } from '../../catalog/responsiveImages';
  import { cardPhoto, cardPhotoSet, type PhotoDimensions } from '$lib/vehiclePhotoSources';
  import { coverSourceWidth } from '$lib/coverImageSizes';
  import { coverPhotoSizes } from '$lib/coverPhotoSizes';
  import { transientPhotoError } from '$lib/vehiclePhoto';
  import { catalogPlaceholder } from '$lib/localAssets';

  let {
    ahead,
    further,
    source,
    dimensions,
    framing,
    alt,
    onfailure,
    ondisplay,
  }: {
    ahead?: Neighbour;
    further?: Neighbour;
    source: string;
    dimensions?: PhotoDimensions;
    framing?: PhotoFraming;
    alt: string;
    onfailure: (failed: boolean) => void;
    ondisplay: (source: string) => void;
  } = $props();
  type Neighbour = { source: string; dimensions?: PhotoDimensions; framing?: PhotoFraming };
  type Frame = {
    source: string;
    alt: string;
    fallback: boolean;
    node?: HTMLImageElement;
    primed?: boolean;
    retry?: boolean;
    slot?: string;
    framing?: PhotoFraming;
    dimensions?: PhotoDimensions;
  };
  // The cover, zoom and focus must already be represented in the server HTML.
  // The active device can change before hydration or while a slide is downloading.
  function cropStyle(device: 'desktop' | 'mobile', position?: PhotoFraming['desktop']) {
    if (!position) return '';
    const { x, y, fit = 'cover', zoom = 1 } = position;
    const focus =
      fit === 'contain' ? `var(--contain-x, ${x}%) var(--contain-y, ${y}%)` : `${x}% ${y}%`;
    return `--focus-${device}:${focus};--fit-${device}:${fit === 'auto' ? 'var(--auto-fit, cover)' : fit};--zoom-${device}:${zoom};`;
  }

  // A loaded image may select a new responsive candidate on resize. Only
  // skip decoding when the same element still holds the decoded candidate.
  const decoded = new WeakMap<HTMLImageElement, string>();
  async function decodePhoto(image: HTMLImageElement) {
    const candidate = image.currentSrc;
    try {
      await image.decode();
    } catch {
      if (!image.complete || !image.naturalWidth) return false;
    }
    if (!candidate || candidate !== image.currentSrc || !image.naturalWidth) return false;
    decoded.set(image, candidate);
    return true;
  }

  function hydratePhoto(node: HTMLImageElement, options: Parameters<typeof photoFraming>[1]) {
    const framing = photoFraming(node, options);
    node.dataset.framingLive = '';
    // A cached image can finish before this node is connected on client navigation.
    if (node.complete && node.naturalWidth && !node.hasAttribute('aria-hidden')) {
      void decodePhoto(node).then((ready) => {
        if (ready && node.isConnected && !node.hasAttribute('aria-hidden')) {
          node.closest('.hd-feature')?.setAttribute('data-featured-photo-ready', '');
        }
      });
    }
    return framing;
  }
  let displayed = $state<Frame>(
    untrack(() => ({ source, alt, framing, dimensions, fallback: false })),
  );
  let outgoing = $state<Frame | undefined>();
  // A bounded set of keyed <img>s. Reversing, or cancelling an in-flight
  // swipe, must not discard a transfer or revalidate a decoded neighbour.
  let pool = $state<Frame[]>([]);
  const pending = $derived(pool.find(frame => frame.source === source));
  // After first paint the actual slot is known. Select the same candidate as
  // coverPhotoSizes before assigning srcset, even on a very slow connection.
  function slot(size?: PhotoDimensions, crop?: PhotoFraming) {
    const box = displayed.node?.parentElement?.getBoundingClientRect();
    const fit = crop?.[matchMedia('(max-width: 700px)').matches ? 'mobile' : 'desktop'].fit;
    if (!box?.width || !size || (fit && fit !== 'cover')) return;
    return `${coverSourceWidth(box.width, box.height, size.width / size.height)}px`;
  }

  function stage(item: Neighbour) {
    if (outgoing?.source === item.source) return outgoing;
    const found = pool.find(frame => frame.source === item.source);
    if (found) return found;
    pool = [{ ...item, slot: slot(item.dimensions, item.framing), alt: '', fallback: false }, ...pool].slice(0, 3);
    return pool[0]!;
  }
  // Start the neighbour during the blend. The second buffer is touch-only,
  // sequential, and never competes with a selected photo still in flight.
  $effect(() => {
    if (!ahead?.source || source !== displayed.source || ahead.source === source) return;
    const item = ahead;
    const first = untrack(() => stage(item));
    if (first.primed && !first.fallback && further?.source &&
        further.source !== source && further.source !== first.source) {
      const second = further;
      untrack(() => {
        if (first !== outgoing && !pool.some(frame => frame.source === second.source)) {
          pool = [first, ...pool.filter(frame => frame !== first)];
          stage(second);
        }
      });
    }
  });
  let crossfade: Animation | undefined;
  onDestroy(() => crossfade?.cancel());
  $effect(() => {
    const next = { source, framing, dimensions };
    const label = alt;
    untrack(() => {
      if (source === displayed.source) {
        displayed.framing = framing;
        displayed.dimensions = dimensions;
        onfailure(displayed.fallback);
        ondisplay(source);
        return;
      }
      const frame = stage(next);
      frame.alt = label;
      frame.framing = framing;
      frame.dimensions = dimensions;
      const image = frame.node;
      if (image && frame === outgoing) {
        void show(frame, image, 1 - Number(getComputedStyle(image).opacity));
      } else if (image?.complete) {
        if (image.naturalWidth) void ready(frame, image);
        else failed(frame, image);
      }
    });
  });
  async function ready(frame: Frame, image: HTMLImageElement) {
    if (decoded.get(image) !== image.currentSrc && !(await decodePhoto(image))) return;
    frame.primed = true;
    if (displayed === frame)
      image.closest('.hd-feature')?.setAttribute('data-featured-photo-ready', '');
    if (pending !== frame || source !== frame.source) return;
    await show(frame, image);
  }
  async function show(frame: Frame, image: HTMLImageElement, opacity = 1) {
    crossfade?.cancel();
    crossfade = undefined;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    pool = [displayed, ...pool.filter(item => item !== frame)].slice(0, 3);
    outgoing = reduced ? undefined : displayed;
    // Confirm the decoded entry once: photo, metadata, link and progress all
    // change in the same render. Only the old decorative layer fades away.
    displayed = frame;
    image.closest('.hd-feature')?.setAttribute('data-featured-photo-ready', '');
    onfailure(frame.fallback);
    ondisplay(frame.source);
    await tick();
    const layer = outgoing?.node;
    if (displayed !== frame || !layer || reduced) return;
    const fade = layer.animate([{ opacity }, { opacity: 0 }], {
      duration: 240 * opacity,
      easing: 'cubic-bezier(.22,.62,.28,1)',
      fill: 'forwards',
    });
    crossfade = fade;
    try {
      await fade.finished;
    } catch {
      return;
    }
    if (crossfade !== fade) return;
    fade.cancel();
    outgoing = undefined;
    crossfade = undefined;
  }
  function failed(frame: Frame, image: HTMLImageElement) {
    if (frame.source !== source) return;
    if (frame.fallback) {
      if (frame === displayed)
        image.closest('.hd-feature')?.setAttribute('data-featured-photo-ready', '');
      return;
    }
    if (!frame.retry && frame.source.startsWith('/viaturas/') && transientPhotoError(image)) {
      frame.retry = true;
      return;
    }
    frame.fallback = true;
    if (frame === displayed) onfailure(true);
  }
</script>

{#each [...(outgoing ? [outgoing] : []), displayed, ...pool.filter(item => item !== outgoing)] as frame (frame.source)}
  {@const buffer = frame.source === ahead?.source && frame !== displayed && frame !== outgoing && !pending}
  {@const retained = !buffer && frame !== displayed && frame !== outgoing && frame !== pending}
  {@const candidates = frame.fallback ? undefined : cardPhotoSet(frame.source)}
  {@const framing = frame.fallback ? undefined : frame.framing}
  <img
    bind:this={frame.node}
    data-featured-photo
    data-featured-letterbox={framing &&
    [framing.desktop.fit, framing.mobile.fit].some((fit) => fit === 'auto' || fit === 'contain')
      ? ''
      : undefined}
    data-photo-shape={frame.dimensions
      ? frame.dimensions.width > frame.dimensions.height
        ? 'landscape'
        : frame.dimensions.width < frame.dimensions.height
          ? 'portrait'
          : undefined
      : undefined}
    use:coverPhotoSizes={!frame.fallback && frame.dimensions
      ? { source: frame.source, dimensions: frame.dimensions }
      : undefined}
    style={cropStyle('desktop', framing?.desktop) + cropStyle('mobile', framing?.mobile)}
    use:hydratePhoto={{
      framing: frame.framing,
      defaultY: 53,
      active: frame === displayed,
      enabled: !frame.fallback,
    }}
    src={frame.fallback ? catalogPlaceholder : cardPhoto(frame.source)}
    srcset={frame.retry ? candidates?.replaceAll('?', '?retry=1&') : candidates}
    sizes={frame.slot ?? featuredPhotoSizesForRatio(
      !frame.fallback && frame.dimensions ? frame.dimensions.width / frame.dimensions.height : 0,
    )}
    width="1600"
    height="1067"
    alt={frame === displayed ? frame.alt : ''}
    aria-hidden={frame !== displayed ? true : undefined}
    class:featured-photo-pending={frame === pending && !buffer}
    class:featured-photo-buffer={buffer}
    class:featured-photo-retained={retained}
    class:featured-photo-outgoing={frame === outgoing}
    fetchpriority={retained ? 'low' : buffer ? 'auto' : 'high'}
    decoding="async"
    onload={(event) => ready(frame, event.currentTarget as HTMLImageElement)}
    onerror={(event) => failed(frame, event.currentTarget as HTMLImageElement)}
  />
{/each}

<style>
  img {
    object-fit: var(--fit-desktop, cover);
    object-position: var(--focus-desktop, 50% 53%);
    transform-origin: var(--focus-desktop, 50% 53%);
    transform: scale(var(--zoom-desktop, 1));
  }
  img[data-photo-shape='portrait'] {
    --auto-fit: contain;
    --contain-x: 50%;
  }
  img[data-photo-shape='landscape'] {
    --contain-y: 50%;
  }
  @media (max-width: 700px) {
    img {
      object-fit: var(--fit-mobile, cover);
      object-position: var(--focus-mobile, 50% 53%);
      transform-origin: var(--focus-mobile, 50% 53%);
      transform: scale(var(--zoom-mobile, 1));
    }
  }
  img.featured-photo-retained,
  img.featured-photo-buffer,
  img.featured-photo-pending {
    position: absolute;
    inset: 0;
    opacity: 0;
    pointer-events: none;
    z-index: 2;
  }
  img.featured-photo-outgoing {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
  }
</style>
