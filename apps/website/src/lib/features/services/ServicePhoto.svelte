<script lang="ts">
  import { roadScenes } from '../home/roadScenes';
  import type { ServiceSlug } from './services';

  // Stay on the same road as the cover, with a second view for the service index.
  const scenery = {
    'consultoria-automovel': roadScenes.pause[0]!,
    retoma: roadScenes.hero[2]!,
    'revisao-e-preparacao': roadScenes.pause[1]!,
    garantia: roadScenes.hero[1]!,
    financiamento: roadScenes.hero[0]!,
    'assistencia-pos-venda': roadScenes.pause[2]!,
  };
  let { slug }: { slug: ServiceSlug } = $props();
  const scene = $derived(scenery[slug]);
</script>

<picture style:--focal={scene.focus} style:--mobile={scene.mobileFocus}>
  {#if scene.avifDesktop}<source
      type="image/avif"
      srcset={scene.avifDesktop}
      sizes="(max-width:760px) 100vw, 75vw"
    />{/if}
  <img
    alt=""
    src={scene.src}
    srcset={scene.desktop}
    width={scene.width}
    height={scene.height}
    sizes="(max-width:760px) 100vw, 75vw"
    loading="lazy"
    decoding="async"
  />
</picture>

<style>
  picture {
    position: absolute;
    inset: 0 16% 0 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    mask-image: linear-gradient(90deg, black 28%, transparent 93%);
  }
  img {
    width: 100%;
    height: 100%;
    object-position: var(--focal);
    object-fit: cover;
    display: block;
    filter: saturate(0.72);
  }
  picture::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(155deg, #050708be 0%, #08090ac2 17%, #0a0b0c19 72%),
      linear-gradient(to top, #0a0b0c6b, transparent 37%);
  }
  @media (max-width: 760px) {
    picture {
      inset: 0;
      mask-image: linear-gradient(to bottom, #000 3%, #0007 38%, transparent 98%);
    }
    picture::after {
      background: linear-gradient(110deg, #050607bf, #06070938 76%);
    }
    img {
      object-position: var(--mobile);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      picture {
        view-timeline-name: --index;
      }
      img {
        animation: pan linear both;
        animation-timeline: --index;
        animation-range: entry 0% exit 100%;
      }
      @keyframes pan {
        from {
          transform: translateY(-3.9%) scale(1.083);
        }
        to {
          transform: translateY(3.9%) scale(1.083);
        }
      }
    }
  }
</style>
