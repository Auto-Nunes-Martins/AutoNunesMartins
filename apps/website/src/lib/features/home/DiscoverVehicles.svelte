<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { scrollAccent } from '../motion/scrollAccent';
  import { scrollFrame as createScrollFrame } from '../motion/scrollFrame';
  import forestSmall from '$lib/assets/images/hero-directions/catalog-forest-640.webp?url&no-inline';
  import forest from '$lib/assets/images/hero-directions/catalog-forest-1280.webp?url&no-inline';
  import type { SceneBackground } from './homeScenes';
  import { coverImageSizes } from '$lib/coverImageSizes';
  import sceneCrops from '$lib/sceneCrops.json';
  const crop = sceneCrops.catalog;
  const photoZoom = crop.originalZoom * crop.fraction;
  const photoBlur = crop.originalBlur / crop.fraction;
  let { background }: { background?: SceneBackground } = $props();
  const CAR_ENTER_MS = 850;
  const LINE_ENTER_MS = 300;
  const EXIT_MS = 300;
  let phase = $state<'idle' | 'entering' | 'parked' | 'exiting'>('idle');
  let reduced = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let element: HTMLAnchorElement;
  let sweep = $state(0);
  let scrollDriven = $state(false);
  let driftPaused = $state(true);
  let scrollLight = $state(scrollAccent(1, 1, 0));
  const textSweep = $derived(sweep);
  const lineSweep = $derived(scrollDriven && !reduced ? scrollLight.lineSweep : sweep);
  let sweepFrame = 0;
  function illuminate(target: number) {
    cancelAnimationFrame(sweepFrame);
    if (scrollDriven && !reduced) return;
    if (reduced) {
      sweep = target;
      return;
    }
    if (target === 1 && sweep > 1) sweep = 0;
    const from = sweep;
    const started = performance.now();
    const duration = target === 1 ? LINE_ENTER_MS : EXIT_MS;
    const draw = (now: number) => {
      const p = Math.min(1, (now - started) / duration);
      sweep = from + (target - from) * (p * p * (3 - 2 * p));
      if (p < 1) sweepFrame = requestAnimationFrame(draw);
    };
    sweepFrame = requestAnimationFrame(draw);
  }
  function enter() {
    clearTimeout(timer);
    illuminate(1);
    phase = reduced ? 'parked' : 'entering';
    if (!reduced) timer = setTimeout(() => (phase = 'parked'), CAR_ENTER_MS);
  }
  function leave() {
    clearTimeout(timer);
    illuminate(2);
    phase = reduced ? 'idle' : 'exiting';
    if (!reduced) timer = setTimeout(() => (phase = 'idle'), EXIT_MS);
  }
  onMount(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const scrollInput = matchMedia('(hover: none), (pointer: coarse)');
    const heading = element.querySelector('strong')!;
    const lineWindow = element.querySelector<HTMLElement>('.title-line')!;
    let inView = false;
    const updateDrift = () => {
      driftPaused = !inView || document.hidden;
    };
    const scrollTask = createScrollFrame(() => {
      if (!scrollDriven || reduced || !inView || document.hidden) return;
      // Same viewport journey and 25px text-light lag as “fazer sentido”.
      const nextLight = scrollAccent(
        heading.getBoundingClientRect().top,
        innerHeight,
        lineWindow.getBoundingClientRect().width,
      );
      return () => {
        scrollLight = nextLight;
      };
    });
    const schedule = () => {
      if (scrollDriven && !reduced && inView && !document.hidden) scrollTask.schedule();
      else scrollTask.cancel();
    };
    const update = () => {
      reduced = media.matches;
      scrollDriven = scrollInput.matches;
      cancelAnimationFrame(sweepFrame);
      sweep = phase === 'entering' || phase === 'parked' ? 1 : 0;
      if (reduced && phase === 'entering') {
        clearTimeout(timer);
        phase = 'parked';
      }
      scrollTask.runNow(performance.now());
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? false;
      updateDrift();
      schedule();
    });
    observer.observe(element);
    const resize = new ResizeObserver(schedule);
    resize.observe(heading);
    update();
    media.addEventListener('change', update);
    scrollInput.addEventListener('change', update);
    const visibility = () => {
      updateDrift();
      schedule();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(sweepFrame);
      scrollTask.cancel();
      observer.disconnect();
      resize.disconnect();
      media.removeEventListener('change', update);
      scrollInput.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  });
</script>

<a
  bind:this={element}
  class="discover"
  class:drift-paused={driftPaused}
  class:active={phase === 'entering' || phase === 'parked'}
  data-phase={phase}
  href="/viaturas"
  style={`--enter-duration:${CAR_ENTER_MS}ms;--line-enter-duration:${LINE_ENTER_MS}ms;--exit-duration:${EXIT_MS}ms;--wheel-enter-duration:${CAR_ENTER_MS / 2}ms`}
  onpointerenter={(event) => {
    if (event.pointerType === 'mouse') enter();
  }}
  onpointerleave={(event) => {
    if (event.pointerType === 'mouse') leave();
  }}
  onfocus={enter}
  onblur={leave}
>
  <span class="discover-landscape" aria-hidden="true">
    {#key background?.src}
      <picture transition:fade={{ duration: reduced ? 0 : 280 }}
        use:coverImageSizes={{
          desktop: background?.portraitAspectRatio ?? 0.75,
          portrait: background?.portraitAspectRatio ?? 0.75,
        }}
      >
        {#if background?.avifPortrait}<source
            type="image/avif"
            srcset={background.avifPortrait}
            sizes="(max-width: 700px) calc(116.25vw - 46.5px), max(25.5vw, 450px)"
          />{/if}
        <img
          src={background?.src ?? forest}
          srcset={background?.portrait ?? `${forestSmall} 640w, ${forest} 1280w`}
          style:object-position={background ? background.mobileFocus : undefined}
          style:filter={background?.saturation !== undefined ? `saturate(${background.saturation}) brightness(${background.exposure ?? 1})` : background
            ? `saturate(.45) blur(${photoBlur}px)${background.exposure === undefined ? '' : ` brightness(${background.exposure})`}`
            : undefined}
          style:transform={background && background.saturation === undefined ? `scale(${photoZoom})` : undefined}
          sizes={background
            ? '(max-width: 700px) calc(116.25vw - 46.5px), max(25.5vw, 450px)'
            : '(max-width: 700px) calc(100vw - 40px), 34vw'}
          width={background?.saturation !== undefined ? background.width : background ? crop.width : 1280}
          height={background?.saturation !== undefined ? background.height : background ? crop.height : 1707}
          alt=""
          loading="lazy"
          decoding="async"
        />
      </picture>
    {/key}
  </span>
  <span class="eyebrow">Continue a descobrir</span>
  <strong
    ><span>Ver todas</span><span
      class="title-accent"
      class:scroll-light={scrollDriven && !reduced}
      style={`--sweep:${lineSweep};--start:${Math.max(0, textSweep - 1) * 120 - 10}%;--end:${Math.min(1, textSweep) * 120 - 10}%;--light:${Math.min(1, Math.max(0, Math.min(textSweep, 2 - textSweep) * 8))};--segment-start:${scrollLight.segmentStart}px;--segment-end:${scrollLight.segmentEnd}px;--light-inset:${scrollLight.lightInset}px;--accent-light:${scrollLight.accentLight}`}
      >as viaturas<span
        class="title-line"
        class:line-hidden={lineSweep <= 0 ||
          lineSweep >= 2 ||
          (scrollDriven && !reduced && !scrollLight.lineVisible)}
        aria-hidden="true"><i></i></span
      ></span
    ></strong
  >
  <div class="road" aria-hidden="true">
    <div class="car">
      <svg viewBox="0 0 240 100" fill="none" focusable="false">
        <g class="smoke" stroke="currentColor" stroke-width="2"
          ><circle class="puff one" cx="42" cy="81" r="7" /><circle
            class="puff two"
            cx="42"
            cy="81"
            r="6"
          /><circle class="puff three" cx="42" cy="81" r="8" /></g
        >
        <g
          class="body"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            d="M27 55 55 48 78 26Q83 21 96 21H134Q144 21 154 34L170 49 207 55Q218 57 220 67L222 78H23L20 65Z"
            fill="var(--bg)"
          />
          <path d="m65 48 22-20h43l25 22Z" fill="var(--surface)" />
          <path d="m112 28 3 21M82 55v18h70M124 57h9M25 62h13M207 62h12M22 80h199" />
        </g>
        {#each [{ x: 57, rear: true }, { x: 182, rear: false }] as wheel}
          <g transform={`translate(${wheel.x} 78)`}>
            <circle r="17" fill="var(--bg)" stroke="currentColor" stroke-width="3" />
            <g
              class="wheel"
              class:rear={wheel.rear}
              class:front={!wheel.rear}
              stroke="currentColor"
              stroke-width="2.5"
            >
              <circle r="10" /><path d="M0-10V10M-9-5 9 5M-9 5 9-5" /><circle
                r="2"
                fill="currentColor"
              />
            </g>
          </g>
        {/each}
      </svg>
    </div>
  </div>
  <span class="arrow" aria-hidden="true"
    ><svg viewBox="0 0 32 32" fill="none"><path d="M7 25 25 7M8 7h17v17" /></svg></span
  >
</a>

<style>
  .discover.discover {
    --text: #fffdf5;
    --muted: #e2e7db;
    --bg: #111913;
    --surface: #23352b;
    --line: #ffffff40;
    border-color: transparent;
    background: #17251b;
  }
  .discover-landscape {
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
  }
  .discover-landscape img {
    position: absolute;
    inset: -4px;
    display: block;
    width: calc(100% + 8px);
    max-width: none;
    height: calc(100% + 8px);
    max-height: none;
    object-fit: cover;
    object-position: 50% 50%;
    filter: saturate(0.45) blur(1.2px);
  }
  .discover-landscape::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(90deg, #101114b8, #10111459),
      linear-gradient(0deg, #0c0c0eb3, transparent 75%);
  }
  .discover.discover .arrow {
    width: 44px;
    height: 44px;
    padding: 10px;
    border-radius: 50%;
    background: #fffdf5;
    color: #d50816;
  }
  :global(html[data-theme='light']) .discover-landscape::after {
    background:
      linear-gradient(90deg, #10111485, #10111426),
      linear-gradient(0deg, #0c0c0e80, transparent 75%);
  }
  .discover {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    box-sizing: border-box;
    align-self: stretch;
    width: 100%;
    height: auto;
    min-height: 280px;
    padding: clamp(20px, 2.1vw, 32px);
    padding-bottom: 90px;
    overflow: hidden;
    isolation: isolate;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--text);
    text-decoration: none;
    background: linear-gradient(
      145deg,
      color-mix(in srgb, var(--text) 2%, transparent),
      transparent 65%
    );
  }
  .eyebrow {
    display: block;
    color: var(--muted);
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  strong {
    display: block;
    margin-top: 12px;
    font-size: clamp(24px, 2.2vw, 34px);
    font-weight: 500;
    line-height: 1.08;
    letter-spacing: -0.045em;
  }
  strong > span {
    display: table;
    position: relative;
  }
  .title-accent {
    color: transparent;
    background:
      linear-gradient(
        90deg,
        transparent var(--start),
        color-mix(in srgb, var(--red) calc(var(--light) * 70%), transparent)
          calc(var(--start) + 10%),
        color-mix(in srgb, var(--red) calc(var(--light) * 70%), transparent) calc(var(--end) - 10%),
        transparent var(--end)
      ),
      linear-gradient(var(--text), var(--text));
    background-clip: text;
    -webkit-background-clip: text;
  }
  .title-line {
    position: absolute;
    left: 0;
    right: -10px;
    bottom: -0.18em;
    height: 2px;
    overflow: hidden;
    filter: var(--site-line-glow);
    opacity: 0.95;
  }
  .title-line i {
    display: block;
    width: 100%;
    height: 100%;
    background: var(--red);
    transform: translateX(calc((var(--sweep) - 1) * 100%));
  }
  .title-line.line-hidden {
    visibility: hidden;
  }
  .scroll-light {
    background-image:
      linear-gradient(
        90deg,
        transparent calc(var(--segment-start) - 1.8em),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 12%), transparent)
          calc(var(--segment-start) - 1.2em),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 42%), transparent)
          calc(var(--segment-start) - 0.6em),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 70%), transparent)
          calc(var(--segment-start) + var(--light-inset)),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 70%), transparent)
          calc(var(--segment-end) - var(--light-inset) + 35px),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 42%), transparent)
          calc(var(--segment-end) - var(--light-inset) / 2 + 17.5px + 0.525em),
        color-mix(in srgb, var(--red) calc(var(--accent-light) * 12%), transparent)
          calc(var(--segment-end) - var(--light-inset) / 2 + 17.5px + 1.05em),
        transparent calc(var(--segment-end) - var(--light-inset) / 2 + 17.5px + 1.575em)
      ),
      linear-gradient(var(--text), var(--text));
  }
  .scroll-light .title-line {
    bottom: -0.08em;
  }
  @media (prefers-reduced-motion: no-preference) {
    strong > span {
      transition: transform var(--exit-duration) cubic-bezier(0.16, 1, 0.3, 1);
    }
    .active strong > span {
      transition-duration: var(--line-enter-duration);
    }
    .active strong > span {
      transform: translateX(3px);
    }
  }
  .arrow {
    position: absolute;
    right: 24px;
    bottom: 24px;
    width: 28px;
    height: 28px;
    color: var(--red);
  }
  .arrow svg {
    width: 100%;
    height: 100%;
    stroke: currentColor;
    stroke-width: 1.4;
  }
  .road {
    position: absolute;
    bottom: 10px;
    right: 68px;
    width: min(180px, 58%);
    height: 65px;
    pointer-events: none;
  }
  .car {
    opacity: 0;
    transform: translateX(-200px);
  }
  .car svg {
    width: 100%;
    height: 65px;
    overflow: visible;
  }
  .puff {
    opacity: 0;
    transform-box: fill-box;
    transform-origin: center;
    fill: var(--bg);
  }
  .active .car {
    opacity: 1;
    transform: none;
  }
  .active .arrow {
    color: var(--red);
    transform: rotate(45deg);
    filter: var(--site-line-glow);
    opacity: 0.95;
  }
  :global(html[data-theme='light']) .discover:focus-visible {
    outline-color: #354238;
  }
  .discover:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 5px;
  }
  .active {
    --edge-light: color-mix(in srgb, var(--line) 55%, var(--text));
    border-color: var(--edge-light);
    box-shadow:
      0 0 12px 1px color-mix(in srgb, var(--edge-light) 24%, transparent),
      0 0 36px 3px color-mix(in srgb, var(--edge-light) 12%, transparent);
  }
  @media (min-width: 701px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .discover {
      transition:
        border-color 300ms,
        box-shadow 300ms;
    }
    .arrow {
      transition:
        transform 300ms,
        filter 300ms,
        opacity 300ms;
    }
    [data-phase='entering'] .car {
      animation: arrive var(--enter-duration) both;
    }
    [data-phase='entering'] .wheel {
      animation: roll var(--wheel-enter-duration) linear 2;
    }
    [data-phase='parked'] .rear {
      animation: roll 360ms linear infinite;
    }
    [data-phase='parked'] .body {
      animation: eager 140ms infinite alternate;
    }
    [data-phase='parked'] .puff {
      animation: smoke 1050ms linear infinite;
    }
    [data-phase='parked'] .two {
      animation-delay: 350ms;
    }
    [data-phase='parked'] .three {
      animation-delay: 700ms;
    }
    [data-phase='exiting'] .car {
      animation: depart var(--exit-duration) ease-in both;
    }
    [data-phase='exiting'] .wheel {
      animation: roll var(--exit-duration) linear infinite;
    }
  }
  @keyframes arrive {
    0% {
      opacity: 0;
      transform: translateX(-200px);
    }
    12% {
      opacity: 1;
    }
    75% {
      transform: translateX(6px) rotate(-2deg);
    }
    100% {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes depart {
    from {
      opacity: 1;
      transform: none;
    }
    to {
      opacity: 0;
      transform: translateX(160px);
    }
  }
  @keyframes roll {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes eager {
    from {
      transform: translateY(0);
    }
    to {
      transform: translate(0.5px, -0.7px) rotate(-0.2deg);
    }
  }
  @keyframes smoke {
    0% {
      opacity: 0;
      transform: translate(0, 0) scale(0.4);
    }
    15% {
      opacity: 0.4;
    }
    100% {
      opacity: 0;
      transform: translate(-65px, -8px) scale(2);
    }
  }
  @media (hover: none) {
    .car {
      opacity: 1;
      transform: none;
    }
  }
  @media (max-width: 700px) {
    .car {
      opacity: 1;
      transform: none;
    }
    .arrow {
      transform: rotate(45deg);
      filter: var(--site-line-glow);
      opacity: 0.95;
    }
  }
  @media (max-width: 700px) and (prefers-reduced-motion: no-preference) {
    .rear {
      animation: roll 360ms linear infinite;
    }
    .body {
      animation: eager 140ms infinite alternate;
    }
    .puff {
      animation: smoke 1050ms linear infinite;
    }
    .two {
      animation-delay: 350ms;
    }
    .three {
      animation-delay: 700ms;
    }
    .drift-paused .rear,
    .drift-paused .body,
    .drift-paused .puff {
      animation-play-state: paused;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .car {
      opacity: 1;
      transform: none;
    }
  }
  .discover.discover .discover-landscape::after {
    background: linear-gradient(90deg, #090a0dbe, #0c0d1038 86%), linear-gradient(0deg,#07080aba,transparent 58%);
  }
</style>
