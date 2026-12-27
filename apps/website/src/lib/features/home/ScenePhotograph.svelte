<script lang="ts">
  import type { SceneBackground } from './homeScenes';
  import { coverImageSizes } from '$lib/coverImageSizes';
  let { background, bounded = false }: { background: SceneBackground; bounded?: boolean } =
    $props();
  // A bounded phone header can use another wide shot with the same geometry.
  // Reserve the desktop source only when the alternative is a tall crop.
  const keepWide = $derived(bounded && background.portraitAspectRatio !== background.width / background.height);
  function density(node: HTMLPictureElement, enabled: boolean) {
    if (!enabled) return;
    const update = () =>
      node.style.setProperty('--scene-density', String(window.devicePixelRatio || 1));
    update();
    window.addEventListener('resize', update);
    return {
      destroy() {
        window.removeEventListener('resize', update);
      },
    };
  }
</script>

<picture
  class:bounded
  class:keep-right={bounded && background.rightEdgeSubject}
  use:density={bounded}
  use:coverImageSizes={{
    desktop: background.width / background.height,
    portrait: bounded
      ? background.width / background.height
      : (background.portraitAspectRatio ?? 0.75),
  }}
  style:--scene-focus={background.focus}
  style:--scene-mobile-focus={background.mobileFocus}
  style:--scene-native-height={`${background.height}px`}
>
  {#if background.avifPortrait}<source
      type="image/avif"
      media="(max-width: 700px)"
      srcset={keepWide ? background.avifDesktop : background.avifPortrait}
      sizes="max(100vw, 90vh)"
    />{/if}
  <source
    media="(max-width: 700px)"
    srcset={keepWide ? background.desktop : background.portrait}
    sizes="max(100vw, 90vh)"
  />
  {#if background.avifDesktop}<source
      type="image/avif"
      srcset={background.avifDesktop}
      sizes="max(100vw, 150vh)"
    />{/if}
  <img
    src={background.src}
    srcset={background.desktop}
    sizes="max(100vw, 150vh)"
    width={background.width}
    height={background.height}
    style:filter={`saturate(${background.saturation ?? .45}) brightness(${background.exposure ?? 1})`}
    alt=""
    loading="lazy"
    decoding="async"
  />
</picture>

<style>
  picture {
    position: absolute;
    inset: 0;
    z-index: -2;
    display: block;
  }
  img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: cover;
    object-position: var(--scene-focus);
    filter: saturate(0.45);
  }
  /* Move the car into the margin beside the form, without resizing the section.
     The subject stays at its optical centre within the image on wide screens. */
  picture.keep-right {
    right: auto;
    width: clamp(100%, 65% + var(--site-frame-max, 1320px) * .53, 113%);
  }
  @media (700px < width <= 900px) {
    /* In the single-column tablet layout the car sits beside the heading. */
    picture.keep-right {
      width: 100%;
      height: 245px;
      mask-image: linear-gradient(#000 50%, transparent);
    }
    picture.keep-right img { object-position: 86.4% 58%; }
  }
  @media (max-width: 700px) {
    picture.keep-right { width: 108%; }
    picture.bounded {
      /* The master cannot fill the full stacked form at native density.
         Keep the photo at the top and blend into the existing dark surface. */
      bottom: auto;
      height: min(100%, 100svh, calc(var(--scene-native-height) / var(--scene-density, 1)));
      mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
    }
    img {
      object-position: var(--scene-mobile-focus);
    }
  }
</style>
