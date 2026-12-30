<script lang="ts">
  import type { Snippet } from 'svelte';
  import ScenePhotograph from './ScenePhotograph.svelte';
  import { roadScenes } from './roadScenes';
  let { children, plain }: { children: Snippet; plain: boolean } = $props();
</script>

{#if plain}
  <div id="proximo-passo" class="stand-overview">{@render children()}</div>
{:else}
  <div id="proximo-passo" class="stand-landscape">
    <div class="pause-landscape" aria-hidden="true">
      <ScenePhotograph background={roadScenes.pause[0]!} />
    </div>
    {@render children()}
  </div>
{/if}

<style>
  .stand-overview {
    scroll-margin-top: var(--nav-visible-height, 80px);
    background: color-mix(in srgb, var(--text) 3%, var(--bg));
  }
  .pause-landscape {
    position: absolute;
    inset: 0;
    z-index: -1;
    isolation: isolate;
  }

  .stand-landscape {
    --text: #f5f5f1;
    --muted: #ececef;
    --line: #ffffff30;
    position: relative;
    isolation: isolate;
    width: 100%;
    scroll-margin-top: var(--nav-visible-height, 80px);
    padding-block: clamp(36px, 3.8vw, 66px);
    overflow: hidden;
    background: #111214;
    color: var(--text);
  }
  .pause-landscape::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(90deg, #090a0dba, #0c0d1045 55%, #0c0d1078),
      linear-gradient(0deg,#07080ab8,transparent 65%);
  }
  @media (min-width: 701px) and (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) and (clip-path: inset(0)) {
      .stand-landscape {
        clip-path: inset(0);
        view-timeline-name: --editorial-window;
        view-timeline-axis: block;
      }
      .pause-landscape {
        inset: calc(-8vh - 2px) 0 auto;
        height: calc(100% + 16vh + 4px);
        animation: editorial-window-travel 1s linear both;
        animation-timeline: --editorial-window;
        animation-range: cover 0% cover 100%;
      }
    }
  }
  @keyframes editorial-window-travel {
    from {
      transform: translate3d(0, -8vh, 0);
    }
    to {
      transform: translate3d(0, 8vh, 0);
    }
  }
  @media (max-width: 700px) {
    .stand-landscape { padding-block: 34px 30px; }
    .stand-landscape .pause-landscape::before {
      background: linear-gradient(90deg,#090a0da6,#0c0d1052),linear-gradient(0deg,#08090bc4,transparent 75%);
    }
  }
</style>
