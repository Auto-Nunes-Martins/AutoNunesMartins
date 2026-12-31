<script lang="ts">
  import MobileCatalog from './MobileCatalog.svelte';
  import { MapPin, ArrowUpRight, ArrowDown, CalendarDays, Gauge, Fuel } from 'lucide-svelte';
  import { photoSwipe } from '$lib/photoSwipe';
  import StandSelection from '../StandSelection.svelte';
  import { featuredItems, highlightPhotoDimensions, type PublicHighlights } from '$lib/homepageHighlights';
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
  import { heroBackdrop as background, desktopHeroSizes } from './heroBackdrops';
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
    homeHighlights,
    standSelection = [],
    stockVehicles = [],
    brands = [],
    models = [],
  }: {
    homeHighlights?: PublicHighlights | Promise<PublicHighlights>;
    standSelection?: readonly PublicVehicle[];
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
  const items = $derived(highlightsPending ? [] : featuredItems(highlights?.items ?? [], standSelection));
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
  let swiping = $state(false);
  const active = $derived(items[displayedIndex] ?? items[0]);
  const requested = $derived(items[index] ?? items[0]);
  const car = $derived(active?.vehicle);
  const image = $derived(requested ? publicPhoto(requested.vehicle, requested.photoIndex) : '');
  const firstImage = $derived(items[0] ? publicPhoto(items[0].vehicle, items[0].photoIndex) : '');
  const firstDimensions = $derived(highlightPhotoDimensions(items[0], stockVehicles));
  const requestedDimensions = $derived(highlightPhotoDimensions(requested, stockVehicles));
  // On touch, start fetching in the direction of the drag before release.
  // Never speculate on metered/slow networks, but honour deliberate input.
  let dragOffset = $state(0);
  let forward = $state(true);
  let touchBuffer = $state(false);
  let preparedFor = $state<number>();
  function neighbour(distance: number) {
    if (items.length <= distance) return;
    const step = swiping ? dragOffset < 0 : forward;
    const item = items[(index + (step ? distance : -distance) + items.length) % items.length];
    if (!item) return;
    return {
      source: publicPhoto(item.vehicle, item.photoIndex),
      dimensions: highlightPhotoDimensions(item, stockVehicles),
      framing: item.framing,
    };
  }
  const ahead = $derived(swiping || preparedFor === displayedIndex ? neighbour(1) : undefined);
  const further = $derived(!swiping && touchBuffer && preparedFor === displayedIndex
    ? neighbour(2) : undefined);
  function prepareNext() {
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return;
    touchBuffer = matchMedia('(pointer: coarse)').matches;
    preparedFor = displayedIndex;
  }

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
  function select(next: number, automatic = false) {
    if (items.length) {
      forward = automatic || next > index;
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
  <!-- Match the picture's responsive sources so the browser only fetches one size. -->
  <link
    rel="preload"
    as="image"
    type="image/avif"
    media="(max-width: 700px)"
    imagesrcset={background.avifSrcset}
    imagesizes={portraitHeroSizes}
    fetchpriority="high"
  />
  <link
    rel="preload"
    as="image"
    type="image/avif"
    media="(min-width: 701px)"
    imagesrcset={background.avifSrcset}
    imagesizes={desktopHeroSizes}
    fetchpriority="high"
  />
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
    {#if vehicle.priceValidUntil && vehicle.price && !vehicle.promotion}
      <StandSelection until={vehicle.priceValidUntil} />
    {/if}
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
      {#snippet photograph()}
        <a
          class="hd-photo"
          data-swipe-surface
          class:hd-photo-failed={failed}
          href={publicHref(car.slug)}
          data-photo-count={car.photos.length}
          aria-label={`Conhecer ${car.brand} ${car.model}${failed ? ', sem fotografia' : ''}`}
        >
          <FeaturedPhoto
            {ahead}
            {further}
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
        class:swiping
        style:--swipe-scale={swiping ? 1 + Math.abs(dragOffset) / 120 : undefined}
        style:--swipe-offset={swiping ? `${dragOffset}px` : undefined}
        aria-busy={index !== displayedIndex}
        use:photoSwipe={{
          enabled: items.length > 1,
          drag: (distance) => {
            swiping = distance !== undefined;
            dragOffset = Math.min(7, Math.max(-7, (distance ?? 0) * .075));
          },
          previous: () => select(index - 1),
          next: () => select(index + 1),
        }}
      >
        {@render photograph()}
        <span class="hd-photo-badge">Em destaque</span>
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
                  class:requested={position === index && index !== displayedIndex}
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
        ready: index === displayedIndex && !swiping,
        prepareNext,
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
  <div class="hd-landscape curves" data-backdrop={background.slug} aria-hidden="true">
    <picture
      style:--view={background.focus}
      style:--portrait={background.mobileFocus}
      data-landscape={background.name}
      data-photo={background.slug}
    >
      <source type="image/avif" media="(max-width: 700px)" srcset={background.avifSrcset} sizes={portraitHeroSizes} />
      <source media="(max-width: 700px)" srcset={background.srcset} sizes={portraitHeroSizes} />
      <source type="image/avif" srcset={background.avifSrcset} sizes={desktopHeroSizes} />
      <img
        src={background.src}
        srcset={background.srcset}
        sizes={desktopHeroSizes}
        width={background.width}
        height={background.height}
        alt=""
        fetchpriority="high"
        decoding="async"
      />
    </picture>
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
    /* Match the fixed photograph's overscan before hydration. In short windows
       its upper edge stops at the viewport rather than below the navigation. */
    @media (scripting: enabled) and (min-width: 701px) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
      @supports (clip-path: inset(0)) {
        --photo-bleed: max(var(--v1-scroll-travel) + 2px, var(--v1-anchor-start));
        inset: calc(-1 * var(--photo-bleed)) 0 auto;
        height: calc(100% + var(--photo-bleed) + 2px);
      }
    }
  }
  .hd-root.hd-featured .hd-landscape.curves picture {
    position: absolute;
    inset: 0;
  }
  .hd-root[data-home-hero] .hd-landscape.curves img {
    object-position: var(--view);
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
  }
  /* Keep the contrast treatment on the photograph, behind the foreground content. */
  .hd-root.hd-featured[data-home-hero] .curves::after {
    content: none;
  }
  .curves picture::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .hd-root[data-home-hero] .curves picture[data-photo="esquina"] img {
    filter: saturate(.54) contrast(1.08) brightness(.85);
  }
  .hd-root.hd-featured[data-home-hero] .curves picture[data-photo="esquina"]::after {
    background: linear-gradient(90deg, #080a0ee8, #0b1016cd 29%, #14182150 52%, #10131880),
      radial-gradient(ellipse 40% 24% at 29% 42%, #06070b88, transparent),
      linear-gradient(0deg,#090a0df7, #0c0d10ab 35%, transparent 76%);
  }
  @media (max-width: 700px) {
    .hd-root.hd-featured[data-home-hero] .curves picture[data-photo="esquina"]::after {
      background: linear-gradient(92deg, #090b10c4, #090b109c 55%, #090a0d38 82%),
        linear-gradient(0deg, #090a0de6 22%, transparent 72%);
    }
    .hd-root.hd-featured .curves picture {
      background: #0c0c0e;
    }
    /* Anchor the corner sign (42% down the facade) beside the title.
       Base the crop on the stable viewport, independent of the address bar. */
    .hd-root.hd-featured[data-home-hero] .curves picture[data-photo="esquina"] img {
      --facade-height: clamp(98vw, 109svh, 150vw);
      position: absolute;
      height: var(--facade-height);
      top: calc(var(--sign-line, 8%) - var(--facade-height) * .42);
      mask-image: linear-gradient(black 74%, transparent 98%);
      filter: saturate(.7) contrast(1.02) brightness(.98);
    }
    @media (min-height: 720px) and (max-aspect-ratio: 11/20) {
      .hd-root .curves picture { --sign-line: 12%; }
    }
  }
  /* The tablet scroll cue sits above the copy when no list is open. */
  .hd-root.hd-featured[data-home-hero] .hd-copy:has(:global(.select-list)) { z-index: 4; }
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
