<script lang="ts">
  import { ArrowUpRight, LocateFixed, Minus, Plus } from 'lucide-svelte';
  import type { mountMap, Place } from './visitMap';
  import view from './visitMapView.json';

  let { place, street, url, active }: {
    place: Place;
    street: string | undefined;
    url: string;
    active: boolean;
  } = $props();

  let controls: ReturnType<typeof mountMap> | undefined;
  let near = $state(false);
  let ready = $state(false);
  let fallback = $state(false);

  function proximity(node: HTMLDivElement) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      near = true;
    }, { rootMargin: Math.ceil(window.innerHeight * 2) + 'px 0px' });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  function localMap(node: HTMLDivElement, place: Place) {
    let mounted = true;
    const request = new AbortController();
    function fail() {
      if (!mounted || fallback) return;
      fallback = true;
      ready = false;
      controls?.destroy();
      controls = undefined;
    }
    async function start() {
      try {
        const [{ mountMap }, data] = await Promise.all([
          import('./visitMap'),
          fetch('/maps/' + place + '.geojson', { signal: request.signal }).then(response => {
            if (!response.ok) throw new Error('Map unavailable');
            return response.json();
          }),
        ]);
        if (mounted) controls = mountMap(node, place, data, node.getAttribute('aria-label')!,
          () => { ready = true; }, fail);
      } catch {
        fail();
      }
    }
    void start();
    return {
      destroy() {
        mounted = false;
        request.abort();
        controls?.destroy();
        controls = undefined;
        ready = false;
        fallback = false;
      },
    };
  }
</script>

<div class="map-frame" use:proximity class:near class:ready
  style:--pin-x={`${view.pinX * 100}%`}
  style:--paper={view.light.paper}
  style:--preview={`url("/maps/${place}.svg")`}>
  <div class="preview" aria-hidden="true">
    <div class="drawing"></div>
    {#if place === 'hermano'}
      <span class="name hermano">R. Dr. Hermano</span>
      <span class="name costa">R. Dr. Jorge da Costa</span>
    {:else}
      <span class="name highway">EN 18</span>
    {/if}
    <span class="pin"></span>
  </div>
  {#if active && near}
    <div class="map" class:ready>
      <div class="canvas" role="region" aria-label={'Mapa de ' + street} use:localMap={place}></div>
      {#if fallback}
        <a class="fallback" href={url} target="_blank" rel="noopener noreferrer">
          <span>Abrir no Google Maps <ArrowUpRight size={14} aria-hidden="true" /></span>
        </a>
      {:else if ready}
        <div class="tools" role="group" aria-label={'Controlos do mapa de ' + street}>
          <button type="button" aria-label="Aproximar" onclick={() => controls?.zoom(1)}><Plus size={16} /></button>
          <button type="button" aria-label="Afastar" onclick={() => controls?.zoom(-1)}><Minus size={16} /></button>
          <button type="button" aria-label="Recentrar" onclick={() => controls?.reset()}><LocateFixed size={15} /></button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .map-frame {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: var(--visit-radius);
    container-type: inline-size;
    --pivot: min(var(--pin-x), 100% - 54px);
    background-color: var(--paper);
    min-height: 0;
    mask-image: linear-gradient(90deg, transparent, black 24%);
  }
  /* Keep the static map inside the card's hairline. Ease the join with the
     address, leaving the pin and street labels on the opaque part. */
  @media (max-width: 800px), (max-width: 1023px) and (pointer: coarse), (max-width: 1023px) and (pointer: none) {
    .map-frame {
      --pivot: min(var(--pin-x), 100% - 40px);
      --blend: clamp(51px, 46%, 100px);
      margin: 1px 1px 1px -12px;
      border-radius: 0 calc(var(--visit-radius) - 1px) calc(var(--visit-radius) - 1px) 0;
      mask-image: linear-gradient(to right, transparent 6px,
        #0000000a calc(var(--blend) * .24), #00000044 calc(var(--blend) * .42),
        #000000a6 calc(var(--blend) * .62), #000000ed calc(var(--blend) * .84), black var(--blend));
    }
  }
  .name, .canvas :global(.street-names span) {
    position: absolute;
    pointer-events: none;
    white-space: nowrap;
    color: #454545;
    font: 12px/14px Arial, sans-serif;
    letter-spacing: normal;
    text-shadow: -1px -1px 1px #f4f4f4, 1px -1px 1px #f4f4f4, -1px 1px 1px #f4f4f4, 1px 1px 1px #f4f4f4;
  }
  .map-frame::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px #ffffff12;
    pointer-events: none;
  }
  .map, .canvas, .fallback, .preview { position: absolute; inset: 0; width: 100%; height: 100%; }
  .canvas { opacity: 0; }
  .ready .canvas { opacity: 1; }
  .preview { overflow: hidden; pointer-events: none; }
  /* Defer both SVGs with the interactive maps. Deep links and no-JS still paint immediately. */
  @media (scripting: enabled) {
    .map-frame:not(.near) .preview { display: none; }
    :global(:target) .map-frame:not(.near) .preview { display: block; }
  }
  .drawing, .preview .pin {
    position: absolute; left: var(--pivot); top: 50%; transform: translate(-50%, -100%);
  }
  .drawing {
    transform: translate(-50%, -50%);
    width: 720px;
    height: 240px;
    background: var(--paper) var(--preview) center no-repeat;
  }
  /* Offsets from the pin at the initial Mercator scale, matching the interactive labels. */
  .name { transform: translate(-50%, -50%); }
  .hermano { left: calc(var(--pivot) - 64px); top: 17px; }
  .costa { left: calc(var(--pivot) - 8px); top: 84px; }
  .highway { left: calc(var(--pivot) - 22px); top: 74px; transform: translate(-50%, -50%) rotate(-.828rad); }
  @container (width < 340px) { .costa { display: none; } }
  @container (width < 260px) { .hermano { display: none; } }
  .ready .preview { visibility: hidden; }
  .pin, .canvas :global(.stand-pin) {
    display: block;
    width: 26px;
    height: 34px;
    pointer-events: none;
    filter: drop-shadow(0 2px 2px #1a000043);
  }
  .pin::after, .canvas :global(.stand-pin)::after {
    content: '';
    display: block;
    width: 100%;
    height: 100%;
    scale: .85;
    transform-origin: center bottom;
    background: radial-gradient(circle at 50% 13px, white 4px, #e30613 4.7px, #db0613 14px, #b4040e 100%);
    clip-path: path('M13 34 C11 30 0 21 0 13 A13 13 0 1 1 26 13 C26 21 15 30 13 34Z');
  }
  .fallback { display: grid; align-items: end; justify-items: center; padding-bottom: 12px; }
  .fallback span, .tools {
    position: absolute;
    color: #fafafa;
    background: #17181be8;
    font: 480 11px/1.4 var(--site-font);
    letter-spacing: -.01em;
  }
  .fallback span { display: flex; gap: 6px; align-items: center; padding: 8px; border-radius: 5px; }
  .tools {
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    display: grid;
    border-radius: 7px;
    border: 1px solid #fff2;
    box-shadow: 0 2px 6px #0002;
  }
  button { display: grid; place-items: center; width: 28px; height: 28px; color: inherit; cursor: pointer; }
  button + button { border-top: 1px solid #fff2; }
  :is(a, button):focus-visible { outline: 2px solid white; outline-offset: -2px; border-radius: 5px; }
  @media (hover: hover) {
    .map:not(:hover, :has(:focus-visible)) .tools {
      opacity: 0;
      pointer-events: none;
      translate: 4px 0;
    }
    button:hover { background: #ffffff19; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .canvas { transition: opacity 260ms ease; }
    .ready .preview { transition: visibility 0s linear 260ms; }
    .tools { transition: opacity 180ms ease, translate 240ms ease; }
  }
</style>
