<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { backgroundCycle, type Selection } from '../sceneCombinations';
  import MobileCatalog from './MobileCatalog.svelte';
  import { MapPin, ArrowUpRight, ArrowDown, CalendarDays, Gauge, Fuel } from 'lucide-svelte';
  import { photoSwipe } from '$lib/photoSwipe';
  import { highlightPhotoDimensions, type PublicHighlights } from '$lib/homepageHighlights';
  import {
    type PublicCatalog,
    publicPhoto,
    publicHref,
    publicMileage,
    formatVehiclePrice,
    fuelLabels,
    type PublicVehicle,
  } from '$lib/publicVehicles';
  import HeroSearch from './HeroSearch.svelte';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import FeaturedPhoto from './FeaturedPhoto.svelte';
  import { cardPhoto, cardPhotoSet } from '$lib/vehiclePhotoSources';
  import { usePublicTheme } from '$lib/publicTheme';
  import { roadScenes } from '../roadScenes';
  import './homeHero.css';
  import './homeHeroLayout.css';
  import './featuredCard.css';
  import './mobileShowcase.css';
  import FeaturedPriceWave from './FeaturedPriceWave.svelte';
  import { featuredAutoplay } from './featuredAutoplay';
  import { scrollCue } from '../../motion/scrollCue';
  import { featuredPhotoSizesForRatio } from '../../catalog/responsiveImages';
  import { scrollFrame, setScrollStyle } from '../../motion/scrollFrame';
  import { mobileCanvasFrame } from './mobileCanvasFrame';
  import { portraitHeroSizes } from './mobileHero';

  let {
    scene = backgroundCycle[0]!.hero,
    onrotate,
    homeHighlights,
    stockVehicles = [],
    brands = [],
    models = [],
  }: {
    scene?: number;
    onrotate?: (next: Selection) => void;
    homeHighlights?: PublicHighlights | Promise<PublicHighlights>;
    brands?: PublicBrandDirectory['brands'];
    models?: PublicCatalog['facets']['models'];
    stockVehicles?: readonly PublicVehicle[];
  } = $props();
  const { dark } = usePublicTheme();
  let settled = $state<{ request: Promise<PublicHighlights>; result?: PublicHighlights }>();
  const highlightsPending = $derived(
    homeHighlights instanceof Promise && settled?.request !== homeHighlights,
  );
  const highlights = $derived(
    homeHighlights instanceof Promise
      ? settled?.request === homeHighlights
        ? settled.result
        : undefined
      : homeHighlights,
  );
  const items = $derived(highlights?.items ?? []);
  const prices = $derived(
    items
      .filter((item) => item.vehicle.price !== null)
      .map((item) => formatVehiclePrice(item.vehicle.price)),
  );
  $effect(() => {
    const request = homeHighlights;
    if (!(request instanceof Promise)) return;
    let current = true;
    const settle = (result?: PublicHighlights) => {
      if (current) settled = { request, result };
    };
    void request.then(settle, () => settle());
    return () => {
      current = false;
    };
  });
  let reducedMotion = $state(false);
  $effect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { reducedMotion = preference.matches; };
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  });
  let index = $state(0);
  let displayedIndex = $state(0);
  let selection = $state(0);
  let automaticChange = $state(false);
  let failed = $state(false);
  const active = $derived(items[displayedIndex] ?? items[0]);
  const requested = $derived(items[index] ?? items[0]);
  const car = $derived(active?.vehicle);
  const image = $derived(requested ? publicPhoto(requested.vehicle, requested.photoIndex) : '');
  const firstImage = $derived(items[0] ? publicPhoto(items[0].vehicle, items[0].photoIndex) : '');
  const firstDimensions = $derived(highlightPhotoDimensions(items[0], stockVehicles));
  const requestedDimensions = $derived(highlightPhotoDimensions(requested, stockVehicles));
  const background = $derived(roadScenes.hero[scene] ?? roadScenes.hero[0]!);
  let landscape: HTMLDivElement;
  let visible = $state(false);
  let incoming = $state<number>();
  let started = $state(false);

  onMount(() => {
    let inView = false;
    const sync = () => { visible = inView && !document.hidden; };
    const observer = new IntersectionObserver(([entry]) => {
      inView = !!entry?.isIntersecting;
      sync();
    });
    observer.observe(landscape);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  });

  // Preserve the server-rendered picture until its successor has decoded.
  // Vehicle selection, filters and autoplay have separate lifetimes.
  $effect(() => {
    const rotate = onrotate;
    if (!rotate || !visible || reducedMotion) return;
    let position = backgroundCycle.findIndex(item => item.hero === scene);
    const current = scene;
    let cancelled = false;
    let fade: Animation | undefined;
    const interval = 12_000;
    let timer = setTimeout(advance, interval);
    async function advance() {
      position = (position + 1) % backgroundCycle.length;
      const next = backgroundCycle[position]!;
      if (next.hero === current) {
        timer = setTimeout(advance, interval);
        return;
      }
      started = true;
      incoming = next.hero;
      await tick();
      if (cancelled) return;
      const picture = landscape.querySelector<HTMLPictureElement>('picture.incoming');
      const img = picture?.querySelector('img');
      if (!picture || !img) return;
      try {
        await img.decode();
        if (cancelled) return;
        fade = picture.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 1200, easing: 'ease-in-out', fill: 'forwards',
        });
        await fade.finished;
      } catch {
        if (cancelled) return;
        // A missing file must not erase the current scene or stop the loop.
        incoming = undefined;
        timer = setTimeout(advance, interval);
        return;
      }
      if (!cancelled) {
        incoming = undefined;
        rotate!(next);
      }
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
      fade?.cancel();
      incoming = undefined;
    };
  });

  function anchorStart(node: HTMLElement, _pending: boolean) {
    // Client navigation can mount the loading frame before its first image exists.
    document.documentElement.setAttribute('data-featured-photo-loading', '');
    // The parser sets the reserve before first paint. Client-side navigation
    // starts with a new hero and needs the same reserve before measuring the canvas.
    const hasInitialLayout = !!node.style.getPropertyValue('--hero-feature-height');
    if (!hasInitialLayout) {
      const feature = node.querySelector<HTMLElement>('.hd-feature');
      if (feature) setScrollStyle(node, '--hero-feature-height', `${feature.offsetHeight}px`);
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 700px), (pointer: coarse)');
    const canvas = node.querySelector<HTMLElement>('.hd-landscape');
    const frame = canvas ? mobileCanvasFrame(canvas) : undefined;
    const task = scrollFrame(() => {
      // Read canvas and photograph geometry before updating the background.
      const bounds = node.getBoundingClientRect();
      const feature = node.querySelector<HTMLElement>('.hd-feature');
      const writes: [HTMLElement, string, string][] = [
        [node, '--v1-anchor-start', `${bounds.top + scrollY}px`],
        [node, '--v1-canvas-left', `${bounds.left}px`],
        [node, '--v1-canvas-width', `${bounds.width}px`],
        [node, '--v1-canvas-height', `${bounds.height}px`],
        [node, '--hero-feature-height', `${feature?.offsetHeight ?? 0}px`],
      ];
      const pinned = String(!reduced.matches && CSS.supports('clip-path', 'inset(0)'));
      return () => {
        const capture = frame?.prepare(
          mobile.matches && pinned === 'true',
          window.innerWidth,
          bounds.width,
          screen.orientation?.angle ?? 0,
        );
        for (const [target, name, value] of writes) setScrollStyle(target, name, value);
        if (node.dataset.canvasPinned !== pinned) node.dataset.canvasPinned = pinned;
        // Capture after the normal CSS frame is updated, only at initial mount
        // or a real width/orientation change. The child's entry zoom is untouched.
        // Only a viewport-fixed canvas needs initial measurements.
        if (capture && canvas && getComputedStyle(canvas).position === 'fixed') frame?.capture();
      };
    });
    const measure = () => task.schedule();
    const resize = new ResizeObserver(measure);
    function observe() {
      resize.observe(node);
      const photo = node.querySelector<HTMLElement>('.hd-photo-stage');
      if (photo) resize.observe(photo);
    }
    observe();
    window.addEventListener('resize', measure);
    reduced.addEventListener('change', measure);
    mobile.addEventListener('change', measure);
    screen.orientation?.addEventListener('change', measure);
    if (hasInitialLayout) measure();
    else task.runNow(performance.now());
    return {
      update() {
        resize.disconnect();
        observe();
        measure();
      },
      destroy() {
        task.cancel();
        resize.disconnect();
        window.removeEventListener('resize', measure);
        reduced.removeEventListener('change', measure);
        mobile.removeEventListener('change', measure);
        screen.orientation?.removeEventListener('change', measure);
        frame?.destroy();
      },
    };
  }
  $effect(() => {
    if (index >= items.length) index = 0;
    if (displayedIndex >= items.length) displayedIndex = 0;
  });
  $effect(() => {
    image;
    failed = false;
  });
  function select(next: number, automatic = false) {
    if (items.length) {
      index = (next + items.length) % items.length;
      automaticChange = automatic;
      selection += 1;
    }
  }
  function keyboard(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') select(0);
    else if (event.key === 'End') select(items.length - 1);
    else select(index + (event.key === 'ArrowRight' ? 1 : -1));
  }
</script>

<svelte:head>
  {#if background.avifDesktop}
  <!-- Match each picture source exactly so preload discovery cannot download two variants. -->
  <link
    rel="preload"
    as="image"
    type="image/avif"
    media="(max-width: 700px)"
    imagesrcset={background.avifPortrait}
    imagesizes={portraitHeroSizes}
    fetchpriority="high"
  />
  <link
    rel="preload"
    as="image"
    type="image/avif"
    media="(min-width: 701px)"
    imagesrcset={background.avifDesktop}
    imagesizes="(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)"
    fetchpriority="high"
  />
  {/if}
  {#if firstImage}
    <link
      rel="preload"
      as="image"
      href={cardPhoto(firstImage)}
      imagesrcset={cardPhotoSet(firstImage)}
      imagesizes={featuredPhotoSizesForRatio(
        firstDimensions ? firstDimensions.width / firstDimensions.height : 0,
      )}
      fetchpriority="high"
    />
  {/if}
</svelte:head>

{#snippet introduction()}
  <div class="hd-copy">
    <span class="hd-eyebrow"><i aria-hidden="true"></i> Auto Nunes Martins</span>
    <h1 id="hd-title">
      <span class="hd-town"><MapPin size={14} strokeWidth={2} aria-hidden="true" /> Castelo Branco</span>
      <span class="hd-title-line"><span>Viaturas disponíveis<span class="hd-mobile-period">.</span></span></span>
      <span class="hd-title-line"
        ><em>em Castelo Branco<span class="hero-final-dot">.</span></em></span
      >
    </h1>
    <HeroSearch {brands} {models} />
  </div>
{/snippet}

{#snippet emptyHighlights()}
  <div class="hd-empty">
    <h2>Catálogo de viaturas</h2>
    <p>Consulte o catálogo para conhecer as viaturas disponíveis.</p>
    <a class="hd-explore" href="/viaturas"
      >Ver viaturas <ArrowUpRight size={19} aria-hidden="true" /></a
    >
  </div>
{/snippet}

{#snippet caption(vehicle: PublicVehicle, sizing = false)}
  <div class="hd-caption" class:hd-caption-sizing={sizing} inert={sizing}>
    <h2>
      <a href={publicHref(vehicle.slug)} data-photo-count={vehicle.photos.length}>
        {vehicle.brand} <span>{vehicle.model}</span>
      </a>
    </h2>
    <div class="hd-price" class:on-request={vehicle.price === null}>
      <strong class:hd-price-motion={!sizing}>
        <FeaturedPriceWave
          value={formatVehiclePrice(vehicle.price)}
          {prices}
          vehicle={sizing ? undefined : vehicle.slug}
        />
      </strong>
    </div>
    <p class="hd-specs">
      <span><CalendarDays size={15} aria-hidden="true" />{vehicle.year}</span>
      <span>
        <Gauge size={16} aria-hidden="true" />
        {#if vehicle.mileage === null}
          <span class="mobile-mileage">Km sob consulta</span>
          <span class="desktop-mileage">{publicMileage(vehicle.mileage)}</span>
        {:else}
          {publicMileage(vehicle.mileage)}
        {/if}
      </span>
      <span><Fuel size={15} aria-hidden="true" />{fuelLabels[vehicle.fuel]}</span>
      {#if vehicle.availability === 'RESERVED'}<b>Reservada</b>{/if}
    </p>
    <a class="hd-details" href={publicHref(vehicle.slug)} data-photo-count={vehicle.photos.length}>
      <span class="hd-detail-label">Ver ficha</span> <ArrowUpRight size={17} aria-hidden="true" />
    </a>
  </div>
{/snippet}

{#snippet vehicle()}
  {#if highlightsPending}
    <div class="hd-feature hd-skeleton" role="status" aria-label="A carregar viaturas em destaque">
      <div class="hd-photo-stage" aria-hidden="true">
        <span class="hd-photo-badge">Em destaque</span>
        <div class="hd-photo"></div>
      </div>
      <div class="hd-caption" aria-hidden="true">
        <div class="hd-identity">
          <span class="hd-skeleton-line hd-skeleton-brand"></span>
          <span class="hd-skeleton-line hd-skeleton-model"></span>
          <span class="hd-skeleton-line hd-skeleton-details"></span>
        </div>
        <div class="hd-price">
          <span class="hd-skeleton-line hd-skeleton-model"></span>
          <span class="hd-skeleton-line hd-skeleton-details"></span>
        </div>
      </div>
      <span hidden data-hero-layout-ready></span>
    </div>
    <noscript>{@render emptyHighlights()}</noscript>
  {:else if car}
    {#snippet featuredContent()}
      {#snippet photoDetails()}
        {#if failed}<span class="hd-photo-note">Fotografia temporariamente indisponível</span>{/if}
      {/snippet}
      {#snippet photograph()}
        <a
          class="hd-photo"
          data-swipe-surface
          class:hd-photo-failed={failed}
          href={publicHref(car.slug)}
          data-photo-count={car.photos.length}
          aria-label={`Conhecer ${car.brand} ${car.model}`}
        >
          <FeaturedPhoto
            source={image}
            dimensions={requestedDimensions}
            framing={requested?.framing}
            alt={requested ? `${requested.vehicle.brand} ${requested.vehicle.model}` : ''}
            onfailure={(value) => (failed = value)}
            ondisplay={(source) => {
              if (source === image && displayedIndex !== index) {
                displayedIndex = index;
              }
            }}
          />
        </a>
      {/snippet}
      <div
        class="hd-photo-stage"
        use:photoSwipe={{
          enabled: items.length > 1 && index === displayedIndex,
          previous: () => select(index - 1),
          next: () => select(index + 1),
        }}
      >
        {@render photograph()}
        <span class="hd-photo-badge">Em destaque</span>
        {@render photoDetails()}
        {#if items.length > 1}
          <button
            class="hd-photo-prev"
            type="button"
            aria-label="Ver viatura em destaque anterior"
            aria-controls="hd-vehicle-caption"
            onclick={() => select(index - 1)}
            onkeydown={keyboard}
          >
            <svg viewBox="0 0 24 32" width="25" height="38" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="M16 5 8 16 16 27" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <button
            class="hd-photo-next"
            type="button"
            aria-label="Ver próxima viatura em destaque"
            aria-controls="hd-vehicle-caption"
            onclick={() => select(index + 1)}
            onkeydown={keyboard}
          >
            <svg viewBox="0 0 24 32" width="25" height="38" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="m8 5 8 11-8 11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <div class="hd-controls" role="group" aria-label="Navegar pelos destaques">
            <div class="hd-progress">
              {#each items as item, position}
                <button
                  type="button"
                  aria-label={`Ver destaque ${position + 1}: ${item.vehicle.brand} ${item.vehicle.model}`}
                  aria-pressed={position === displayedIndex}
                  aria-controls="hd-vehicle-caption"
                  onclick={() => select(position)}
                  onkeydown={keyboard}
                >
                  <span aria-hidden="true"></span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <!-- Reserve the tallest caption to keep the photograph fixed when slides change. -->
      <div class="hd-caption-stack" id="hd-vehicle-caption">
        {@render caption(car)}
        {#each items as item, position (item.vehicle.slug)}
          {#if position !== displayedIndex}
            {@render caption(item.vehicle, true)}
          {/if}
        {/each}
      </div>
      <span
        class="hd-sr"
        role="status"
        aria-live={automaticChange ? 'off' : 'polite'}
        aria-atomic="true"
        data-hero-layout-ready
        >Destaque {displayedIndex + 1} de {items.length}: {car.brand}
        {car.model}. {formatVehiclePrice(car.price)}{car.availability === 'RESERVED'
          ? '. Reservada'
          : ''}.</span
      >
    {/snippet}
    <div
      class="hd-feature"
      use:featuredAutoplay={{
        count: reducedMotion ? 0 : items.length,
        revision: selection,
        ready: index === displayedIndex,
        next: () => select(displayedIndex + 1, true),
      }}
      role="region"
      aria-label="Viaturas em destaque"
      aria-roledescription="carrossel"
    >
      {@render featuredContent()}
    </div>
  {:else}
    {@render emptyHighlights()}
  {/if}
{/snippet}

<section
  class="home-hero hd-root hd-featured"
  data-home-hero
  data-featured-card
  data-featured-presence="showcase"
  class:hd-dark={$dark}
  aria-labelledby="hd-title"
  use:anchorStart={highlightsPending}
>
  <div class="hd-landscape curves" bind:this={landscape} class:cycling={started} aria-hidden="true">
    <!-- Resolve the responsive source in the initial HTML. Include the entry's
         maximum 1.055 scale, without measuring its changing transformed bounds.
         The portrait also covers the stacked content on short phone screens. -->
    {#each incoming === undefined ? [scene] : [scene, incoming] as frame (frame)}
      {@const option = roadScenes.hero[frame] ?? roadScenes.hero[0]!}
      <picture
        style:--view={option.focus}
        style:--portrait={option.mobileFocus}
        class:incoming={frame !== scene}
        data-landscape={option.name}
      >
        <source
          type="image/avif"
          media="(max-width: 700px)"
          srcset={option.avifPortrait}
          sizes={portraitHeroSizes}
        />
        <source media="(max-width: 700px)" srcset={option.portrait} sizes={portraitHeroSizes} />
        <source
          type="image/avif"
          srcset={option.avifDesktop}
          sizes="(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)"
        />
        <img
          src={option.src}
          srcset={option.desktop}
          sizes="(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)"
          width={option.width ?? 1860}
          height={option.height ?? 846}
          alt=""
          fetchpriority={frame === scene ? "high" : "low"}
          decoding="async"
        />
      </picture>
    {/each}
  </div>
  <div class="hd-composition">
    {@render introduction()}
    {@render vehicle()}
    <MobileCatalog {brands} {models} />
    <a class="hd-scroll" href="#selecao" data-cue-paused="true" use:scrollCue
      ><span>Novidades no stand</span><ArrowDown
        size={16}
        strokeWidth={1.5}
        aria-hidden="true"
      /></a
    >
  </div>
</section>

<style>
  .hd-root.hd-featured[data-home-hero]:not([data-canvas-pinned='true']) .hd-landscape.curves {
    position: absolute;
    inset: 0;
    height: 100%;
  }
  .hd-root.hd-featured .hd-landscape.curves picture {
    position: absolute;
    inset: 0;
  }
  .hd-root.hd-featured .hd-landscape.curves.cycling picture { animation: none; }
  .hd-landscape.curves picture.incoming { opacity: 0; }
  .hd-root[data-home-hero] .hd-landscape.curves img {
    object-position: var(--view);
    filter: saturate(.63) contrast(1.035) brightness(1.02);
  }
  .hd-root[data-home-hero] .hd-landscape.curves picture[data-landscape="Ponte"] img {
    filter: saturate(.7) contrast(1.065) brightness(1.045);
  }
  .hd-root.hd-featured[data-home-hero] .hd-landscape.curves::after {
    background: linear-gradient(90deg, #090a0dce, #0c0d1060 70%), linear-gradient(0deg,#07080ae8,transparent 58%);
  }
  @media (max-width: 700px), (pointer: coarse) {
    .hd-root.hd-featured[data-home-hero] .hd-landscape.curves {
      position: absolute;
      inset: 0;
      height: 100%;
    }
  }
  @media (max-width: 700px) {
    .hd-root[data-home-hero] .hd-landscape.curves img { object-position: var(--portrait); }
    /* Paint a full frame behind translucent crops so the old photo fades out everywhere. */
    .hd-root.hd-featured .hd-landscape.curves picture { background-color: var(--bg); }
    /* Expose the arches above the vehicle, then fade into the price area. */
    .hd-root.hd-featured .hd-landscape.curves picture[data-landscape="Ponte"] img {
      position: absolute;
      top: -44%;
      mask-image: linear-gradient(#000 74%, transparent);
    }
    .hd-root.hd-featured[data-home-hero] .hd-landscape.curves::after {
      background: linear-gradient(180deg, #0c0c0edb, #0c0c0e80 36%, #0c0c0ea6 58%, #0c0c0ef5 85%, #0c0c0e 98%);
    }
  }
  .hero-final-dot {
    color: #e30613;
  }
  .hd-skeleton .hd-photo {
    background: #313631;
  }

  .hd-skeleton-line {
    display: block;
    width: 100%;
    height: 10px;
    border-radius: 3px;
    background: rgb(255 255 255 / 18%);
  }

  .hd-skeleton-brand {
    width: min(60px, 100%);
  }

  .hd-skeleton-model {
    width: min(165px, 100%);
    height: clamp(18px, 2.2vw, 32px);
  }

  .hd-skeleton-details {
    width: min(125px, 100%);
  }

  .hd-skeleton .hd-identity {
    display: grid;
    gap: 8px;
  }

  .hd-skeleton .hd-price {
    width: clamp(70px, 16vw, 125px);
  }

  .hd-skeleton .hd-caption {
    min-height: clamp(88px, 19cqi, 132px);
  }

  @media (scripting: none) {
    .hd-root .hd-skeleton {
      display: none;
    }
  }
</style>
