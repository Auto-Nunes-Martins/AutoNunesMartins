<script lang="ts">
  import { ArrowUpRight, ArrowDown } from 'lucide-svelte';
  import { photoSwipe } from '$lib/photoSwipe';
  import { highlightPhotoDimensions, type PublicHighlights } from '$lib/homepageHighlights';
  import {
    publicPhoto,
    publicHref,
    publicMileage,
    formatVehiclePrice,
    fuelLabels,
    type PublicVehicle,
  } from '$lib/publicVehicles';
  import FeaturedPhoto from './FeaturedPhoto.svelte';
  import { cardPhoto, cardPhotoSet } from '$lib/vehiclePhotoSources';
  import { usePublicTheme } from '$lib/publicTheme';
  import { heroBackground } from './heroBackground';
  import './homeHero.css';
  import './homeHeroLayout.css';
  import './featuredHover.css';
  import './featuredCard.css';
  import { hoveringCard } from './hoveringCard';
  import FeaturedPriceWave from './FeaturedPriceWave.svelte';
  import FeaturedBacklight from './FeaturedBacklight.svelte';
  import { featuredAutoplay } from './featuredAutoplay';
  import { scrollCue } from '../../motion/scrollCue';
  import { featuredPhotoSizesForRatio } from '../../catalog/responsiveImages';
  import { scrollFrame, setScrollStyle } from '../../motion/scrollFrame';
  import { mobileCanvasFrame } from './mobileCanvasFrame';
  import { mobileHeroImages } from '$lib/mobileHeroImages';
  import {
    narrowHeroMedia,
    compactHeroMedia,
    fullHeroMedia,
    narrowHeroSizes,
    compactHeroSizes,
    portraitHeroSizes,
  } from './mobileHero';

  let {
    homeHighlights,
    stockVehicles = [],
  }: {
    homeHighlights?: PublicHighlights | Promise<PublicHighlights>;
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
  let index = $state(0);
  let displayedIndex = $state(0);
  let hasChangedVehicle = $state(false);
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
  const copy = [
    'Há mais caminho',
    'pela frente.',
    'Encontre o carro que acompanha os seus planos. Sem pressas.',
  ] as const;
  const background = heroBackground;
  function anchorStart(node: HTMLElement & { _stopCanvasStart?: () => void }, _pending: boolean) {
    node._stopCanvasStart?.();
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
    const canvas = node.querySelector<HTMLElement>('.hd-landscape')!;
    const frame = mobileCanvasFrame(canvas);
    const task = scrollFrame(() => {
      // Complete geometry reads before changing canvas styles or any label pivot.
      const bounds = node.getBoundingClientRect();
      const feature = node.querySelector<HTMLElement>('.hd-feature');
      const writes: [HTMLElement, string, string][] = [
        [canvas, '--v1-anchor-start', `${bounds.top + scrollY}px`],
        [canvas, '--v1-canvas-left', `${bounds.left}px`],
        [canvas, '--v1-canvas-width', `${bounds.width}px`],
        [canvas, '--v1-canvas-height', `${bounds.height}px`],
        [node, '--hero-feature-height', `${feature?.offsetHeight ?? 0}px`],
      ];
      const offset = (plane: HTMLElement) => {
        let left = 0;
        let top = 0;
        let element: HTMLElement | null = plane;
        while (element && element !== node) {
          left += element.offsetLeft;
          top += element.offsetTop;
          element = element.offsetParent as HTMLElement | null;
        }
        return { left, top };
      };
      const progressLine = node.querySelector<HTMLElement>('.hd-progress button > span');
      const scrollHint = node.querySelector<HTMLElement>('.hd-scroll');
      let nextContentDrop: string | undefined;
      if (
        node.dataset.featuredPresence === 'expanded' &&
        window.innerWidth > 700 &&
        feature &&
        progressLine &&
        scrollHint
      ) {
        const featureStyle = getComputedStyle(feature);
        const scale = featureStyle.scale.split(' ').map(Number);
        const scaleY = scale[1] || scale[0] || 1;
        const lineBounds = progressLine.getBoundingClientRect();
        const hintBounds = scrollHint.getBoundingClientRect();
        const entryY = parseFloat(featureStyle.translate.split(' ')[1] ?? '0') || 0;
        const hintTransform = new DOMMatrixReadOnly(getComputedStyle(scrollHint).transform);
        const lineCentre = lineBounds.top + lineBounds.height / 2 - entryY;
        // Remove only the breathing transform, retaining the cue's resting position.
        const hintCentre = hintBounds.top + hintBounds.height / 2 - hintTransform.m42;
        const currentDrop =
          parseFloat(featureStyle.getPropertyValue('--featured-content-drop')) || 16;
        const drop = Math.max(0, Math.round(currentDrop + (hintCentre - lineCentre) / scaleY));
        nextContentDrop = `${drop}px`;
      }
      // Only the desktop backlight and tilt use the photo's position and pivot.
      const photo = window.innerWidth > 700 && node.querySelector<HTMLElement>('.hd-photo-stage');
      if (photo) {
        const { left, top } = offset(photo);
        const width = photo.offsetWidth;
        const height = photo.offsetHeight;
        writes.push(
          [node, '--hero-photo-left', `${left}px`],
          [node, '--hero-photo-top', `${top}px`],
          [node, '--hero-photo-width', `${width}px`],
          [node, '--hero-photo-height', `${height}px`],
        );
        for (const plane of node.querySelectorAll<HTMLElement>(
          '.hd-price-motion, .hd-label-motion',
        )) {
          const position = offset(plane);
          writes.push([
            plane,
            '--featured-pivot',
            `${left + width / 2 - position.left}px ${top + height / 2 - position.top}px`,
          ]);
        }
      }
      const pinned = String(!reduced.matches && CSS.supports('clip-path', 'inset(0)'));
      return () => {
        const capture = frame.prepare(
          mobile.matches && pinned === 'true',
          window.innerWidth,
          bounds.width,
          screen.orientation?.angle ?? 0,
        );
        for (const [target, name, value] of writes) setScrollStyle(target, name, value);
        if (
          nextContentDrop &&
          node.style.getPropertyValue('--featured-content-drop') !== nextContentDrop
        ) {
          setScrollStyle(node, '--featured-content-drop', nextContentDrop);
          // Reconcile the backlight's position after moving the content, without resizing the hero.
          task.schedule();
        }
        if (node.dataset.canvasPinned !== pinned) {
          node.dataset.canvasPinned = pinned;
          canvas.removeAttribute('data-canvas-start');
        }
        // Capture after the normal CSS frame is updated, only at initial mount
        // or a real width/orientation change. The child's entry zoom is untouched.
        if (capture) frame.capture();
      };
    });
    const measure = () => task.schedule();
    const resize = new ResizeObserver(measure);
    function observe() {
      resize.observe(node);
      const photo = node.querySelector<HTMLElement>('.hd-photo-stage');
      if (photo) resize.observe(photo);
      for (const plane of node.querySelectorAll<HTMLElement>('.hd-price-motion, .hd-label-motion'))
        resize.observe(plane);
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
        frame.destroy();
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
  <!-- Match each picture source exactly so preload discovery cannot download two variants. -->
  {#if car || highlightsPending}
    <link
      rel="preload"
      as="image"
      type="image/avif"
      media={narrowHeroMedia}
      imagesrcset={mobileHeroImages[1200].avif}
      imagesizes={narrowHeroSizes}
      fetchpriority="high"
    />
    <link
      rel="preload"
      as="image"
      type="image/avif"
      media={compactHeroMedia}
      imagesrcset={mobileHeroImages[1440].avif}
      imagesizes={compactHeroSizes}
      fetchpriority="high"
    />
  {/if}
  <link
    rel="preload"
    as="image"
    type="image/avif"
    media={car || highlightsPending ? fullHeroMedia : '(max-width: 700px)'}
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
      <span class="hd-title-line"><span>{copy[0]}</span></span>
      <span class="hd-title-line"
        ><em>{copy[1].slice(0, -1)}<span class="hero-final-dot">.</span></em></span
      >
    </h1>
    <p>{copy[2]}</p>
    <a class="hd-explore" href="/viaturas"
      ><span class="hd-explore-content"
        ><span>Explorar viaturas</span><ArrowUpRight size={19} aria-hidden="true" /></span
      ></a
    >
  </div>
{/snippet}

{#snippet emptyHighlights()}
  <div class="hd-empty">
    <span class="hd-eyebrow">A sua próxima escolha</span>
    <h2>Vamos descobrir?</h2>
    <p>Consulte o catálogo para conhecer as viaturas disponíveis.</p>
    <a class="hd-explore" href="/viaturas"
      >Ver viaturas <ArrowUpRight size={19} aria-hidden="true" /></a
    >
  </div>
{/snippet}

{#snippet featureLabel()}
  <div class="hd-label-motion">
    <div class="hd-idle-plane">
      <span class="hd-eyebrow">
        <svg class="hd-label-star" viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
          <path d="m7 1 1.8 3.9 4.3.5L10 8.5l.8 4.5L7 10.8 3.2 13 4 8.5.9 5.4l4.3-.5Z" />
        </svg>
        <span class="hd-label-text">Em destaque</span>
      </span>
    </div>
  </div>
{/snippet}

{#snippet caption(vehicle: PublicVehicle, sizing = false)}
  <div class="hd-caption" class:hd-caption-sizing={sizing} inert={sizing}>
    <div class="hd-identity">
      <span class="hd-brand">{vehicle.brand}</span>
      <h2>
        <a href={publicHref(vehicle.slug)} data-photo-count={vehicle.photos.length}
          >{vehicle.model}</a
        >
      </h2>
      <p>
        {vehicle.year} <span>·</span>
        {publicMileage(vehicle.mileage)} <span>·</span>
        {fuelLabels[vehicle.fuel]}
      </p>
    </div>
    <div class="hd-price">
      <div class:hd-price-motion={!sizing}>
        <div class="hd-idle-plane">
          <strong
            ><FeaturedPriceWave
              value={formatVehiclePrice(vehicle.price)}
              {prices}
              vehicle={sizing ? undefined : vehicle.slug}
            /></strong
          >
        </div>
      </div>
      {#if vehicle.availability === 'RESERVED'}<span>Reservada</span>{/if}<a
        href={publicHref(vehicle.slug)}
        data-photo-count={vehicle.photos.length}
        >Conhecer viatura <ArrowUpRight size={15} aria-hidden="true" /></a
      >
    </div>
  </div>
{/snippet}

{#snippet vehicle()}
  {#if highlightsPending}
    <div class="hd-feature hd-skeleton" role="status" aria-label="A carregar viaturas em destaque">
      <div class="hd-feature-top" aria-hidden="true">
        {@render featureLabel()}
      </div>
      <div class="hd-photo-stage" aria-hidden="true">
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
      <div class="hd-controls" aria-hidden="true" data-hero-layout-ready>
        <div class="hd-progress"><span></span><span></span></div>
      </div>
    </div>
    <noscript>{@render emptyHighlights()}</noscript>
  {:else if car}
    {#snippet featuredContent()}
      <div class="hd-feature-top">
        {@render featureLabel()}
        <span class="hd-edition" aria-hidden="true"
          >{String(displayedIndex + 1).padStart(2, '0')} / {String(items.length).padStart(
            2,
            '0',
          )}</span
        >
      </div>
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
                hasChangedVehicle = true;
              }
            }}
          />
          <span class="hd-photo-badge">
            <svg viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
              <path d="m7 1 1.8 3.9 4.3.5L10 8.5l.8 4.5L7 10.8 3.2 13 4 8.5.9 5.4l4.3-.5Z" />
            </svg>
            <span>Em destaque</span>
          </span>
          <span class="hd-gallery-counter" aria-hidden="true"
            >{displayedIndex + 1} / {items.length}</span
          >
        </a>
      {/snippet}
      <div
        class="hd-photo-stage"
        use:photoSwipe={{
          enabled: items.length > 1 && index === displayedIndex,
          previous: () => select(displayedIndex - 1),
          next: () => select(displayedIndex + 1),
        }}
      >
        <div class="hd-photo-motion"><div class="hd-idle-plane">{@render photograph()}</div></div>
        <div class="hd-photo-ui">
          {@render photoDetails()}
          <span class="hd-photo-counter" aria-hidden="true"
            >{String(displayedIndex + 1).padStart(2, '0')} / {String(items.length).padStart(
              2,
              '0',
            )}</span
          >
        </div>
        {#if items.length > 1}
          <button
            class="hd-photo-prev"
            type="button"
            aria-label="Ver viatura em destaque anterior"
            aria-controls="hd-vehicle-caption"
            disabled={index !== displayedIndex}
            onclick={() => select(displayedIndex - 1)}
            onkeydown={keyboard}
          >
            <svg
              class="featured-chevron"
              viewBox="0 0 24 32"
              width="36"
              height="48"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                d="M16 5 8 16 16 27"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          </button>
          <button
            class="hd-photo-next"
            type="button"
            aria-label="Ver próxima viatura em destaque"
            aria-controls="hd-vehicle-caption"
            disabled={index !== displayedIndex}
            onclick={() => select(displayedIndex + 1)}
            onkeydown={keyboard}
          >
            <svg
              class="featured-chevron"
              viewBox="0 0 24 32"
              width="36"
              height="48"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                d="m8 5 8 11-8 11"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          </button>
        {/if}
      </div>
      <!-- Let the tallest caption reserve the space above the progress controls. -->
      <div class="hd-caption-stack" id="hd-vehicle-caption">
        {@render caption(car)}
        {#each items as item, position (item.vehicle.slug)}
          {#if position !== displayedIndex}
            {@render caption(item.vehicle, true)}
          {/if}
        {/each}
      </div>
      {#if items.length > 1}
        <div class="hd-controls" role="group" aria-label="Navegar pelos destaques">
          <div class="hd-progress" data-changed={hasChangedVehicle}>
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
      use:hoveringCard={true}
      use:featuredAutoplay={{
        count: items.length,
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
  data-featured-presence="expanded"
  class:hd-dark={$dark}
  aria-labelledby="hd-title"
  use:anchorStart={highlightsPending}
>
  <div class="hd-landscape" aria-hidden="true">
    <!-- Resolve the responsive source in the initial HTML. Include the entry's
         maximum 1.055 scale, without measuring its changing transformed bounds.
         The portrait also covers the stacked content on short phone screens. -->
    <picture>
      {#if car || highlightsPending}
        <source
          type="image/avif"
          media={narrowHeroMedia}
          srcset={mobileHeroImages[1200].avif}
          sizes={narrowHeroSizes}
        />
        <source
          type="image/webp"
          media={narrowHeroMedia}
          srcset={mobileHeroImages[1200].webp}
          sizes={narrowHeroSizes}
        />
        <source
          type="image/avif"
          media={compactHeroMedia}
          srcset={mobileHeroImages[1440].avif}
          sizes={compactHeroSizes}
        />
        <source
          type="image/webp"
          media={compactHeroMedia}
          srcset={mobileHeroImages[1440].webp}
          sizes={compactHeroSizes}
        />
      {/if}
      <source
        type="image/avif"
        media="(max-width: 700px)"
        srcset={background.avifPortrait}
        sizes={portraitHeroSizes}
      />
      <source media="(max-width: 700px)" srcset={background.portrait} sizes={portraitHeroSizes} />
      <source
        type="image/avif"
        srcset={background.avifDesktop}
        sizes="(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)"
      />
      <img
        src={background.src}
        srcset={background.desktop}
        sizes="(max-width: 1050px) max(105.5vw, 158.25vh), max(105.5vw, 131.875vh)"
        width={background?.width ?? 1860}
        height={background?.height ?? 846}
        alt=""
        fetchpriority="high"
        decoding="async"
      />
    </picture>
  </div>
  {#if car}<div class="hd-feature-light" aria-hidden="true"><FeaturedBacklight /></div>{/if}
  <div class="hd-composition">
    {@render introduction()}
    {@render vehicle()}
  </div>
  <a class="hd-scroll" href="#selecao" data-cue-paused="true" use:scrollCue
    ><span>Continue a descobrir</span><ArrowDown
      size={16}
      strokeWidth={1.5}
      aria-hidden="true"
    /></a
  >
</section>

<style>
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

  .hd-skeleton .hd-progress {
    min-height: 44px;
    align-items: center;
  }

  @media (scripting: none) {
    .hd-root .hd-skeleton {
      display: none;
    }
  }
</style>
