<script lang="ts">
  import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-svelte';
  import { magneticRail } from '../motion/magneticRail';
  import { services, servicePath } from '../services/services';
  import { serviceImages } from '../services/serviceImages';

  const sizes = '(max-width: 700px) 85vw, 520px';
  let rail: ReturnType<typeof magneticRail>;
  let position = $state({ progress: 0, steps: 0, previous: false, next: false });
  // Measure the untransformed links only on resize. The last stop is shorter
  // than the others, so use the real scroll range rather than the card index.
  let geometry = $state<{ range: number; view: number; left: number; width: number }[]>([]);
  function serviceRail(row: HTMLDivElement) {
    rail = magneticRail(row, next => { position = next; }, 'firm');
    const cards = Array.from(row.querySelectorAll('a'));
    const layout = new ResizeObserver(() => {
      const view = row.clientWidth;
      const range = row.scrollWidth - view;
      geometry = cards.map(card => ({ range, view, left: card.offsetLeft, width: card.offsetWidth }));
    });
    layout.observe(row);
    if (cards[0]) layout.observe(cards[0]);
    return {
      destroy() {
        layout.disconnect();
        rail.destroy();
      },
    };
  }

  function depth(index: number) {
    const box = geometry[index];
    if (!box?.width) return 0;
    const left = box.left - position.progress * box.range;
    const clipped = left < 0 ? left : Math.max(0, left + box.width - box.view);
    // Signed so that the facing edges stay together during a reversal.
    return Math.max(-1, Math.min(1, clipped / box.width));
  }
</script>

<section class="home-services" id="propostas-servicos" aria-labelledby="home-services-title">
  <div class="heading">
    <h3 id="home-services-title">Os nossos serviços</h3>
    <div class="controls" class:enabled={position.previous || position.next}>
      <button type="button" aria-controls="service-photos" aria-label="Serviço anterior"
        aria-disabled={!position.previous} onclick={() => rail.browse(-1)}>
        <ArrowLeft size={20} aria-hidden="true" />
      </button>
      <button type="button" aria-controls="service-photos" aria-label="Serviço seguinte"
        aria-disabled={!position.next} onclick={() => rail.browse(1)}>
        <ArrowRight size={20} aria-hidden="true" />
      </button>
    </div>
  </div>
  <div class="photos" id="service-photos" use:serviceRail
    role="group" aria-labelledby="home-services-title">
    {#each services as service, index}
      {@const offset = depth(index)}
      {@const scene = serviceImages[service.slug]}
      <a href={servicePath(service.slug)} aria-label={service.title} draggable="false"
        data-peek={Math.abs(offset) > .35 ? '' : undefined}
        style:--depth={Math.abs(offset)}
        style:--near-edge={offset < 0 ? 'right' : 'left'}>
        <span class="image">
          <picture style:--focus={scene.focus} style:--phone-focus={scene.mobile}>
            <source type="image/avif" srcset={scene.image.avifDesktop} {sizes} />
            <img
              class:banner-background={service.slug === 'revisao-e-preparacao'}
              src={scene.image.src}
              srcset={scene.image.desktop}
              {sizes}
              width={scene.image.width}
              height={scene.image.height}
              loading="lazy"
              draggable="false"
              decoding="async"
              alt=""
            />
          </picture>
        </span>
        <span class="caption">
          <span>{service.title}</span>
          <ArrowUpRight size={20} aria-hidden="true" />
        </span>
        <span class="line">{service.copy}</span>
      </a>
    {/each}
  </div>
  <div class="rule" aria-hidden="true"
    style:--length={100 / (position.steps + 1) + '%'}
    style:--offset={position.progress * position.steps * 100 + '%'}></div>
</section>

<style>
  .home-services {
    --lift: 12px;
    scroll-margin-top: 100px;
  }
  .heading {
    display: flex;
    align-items: center;
    gap: clamp(14px, 1.8vw, 28px);
    margin-bottom: clamp(15px, 1.4vw, 24px);
  }
  h3 {
    margin: 0;
    font: var(--site-heading-weight) clamp(22px, 2vw, 32px)/1.16 var(--site-font);
    letter-spacing: -.04em;
  }
  .heading::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--line);
    transform-origin: left center;
  }
  .controls { display: flex; order: 1; visibility: hidden; }
  .controls.enabled { visibility: visible; }
  button {
    display: grid;
    place-items: center;
    background: transparent;
    border: 0;
    padding: 0;
    width: 44px;
    height: 44px;
    color: inherit;
    border-radius: 50%;
    cursor: pointer;
  }
  button[aria-disabled='true'] { color: var(--muted); opacity: .48; cursor: default; }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  /* Leave room for the top edge of the focused photo. Neither the link bounds
     nor the measured snap positions change while dragging between cards. */
  .photos {
    position: relative;
    display: grid;
    gap: var(--service-gap);
    grid-auto-flow: column;
    --count: 4;
    grid-auto-columns: calc((100% + var(--service-gap)) / var(--count) - var(--service-gap));
    margin-top: calc(-1 * var(--lift));
    padding-top: var(--lift);
    overflow-x: auto;
    user-select: none;
    overscroll-behavior-x: contain;
  }
  a {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    text-decoration: none;
    color: #fff;
    min-width: 0;
    min-height: clamp(300px, 26vw, 460px);
    position: relative;
    isolation: isolate;
    border-radius: 6px;
    padding: clamp(16px, 1.65vw, 30px);
    scroll-snap-align: start;
  }
  a:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
  .image {
    position: absolute;
    inset: calc(-1 * var(--lift)) 0 0;
    overflow: clip;
    z-index: -1;
    background: #141518;
    clip-path: inset(var(--lift) 0 0 round 7px);
  }
  picture { position: absolute; inset: 0; overflow: hidden; }
  img {
    display: block;
    object-fit: cover;
    width: 100%;
    height: 100%;
    object-position: var(--focus);
    filter: saturate(.72);
  }
  .image::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(0deg,#050609f5,#08090bc9 25%,#10111430 70%,transparent);
  }
  .caption {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    font: 520 clamp(19px, 1.65vw, 29px)/1.16 var(--site-font);
    letter-spacing: -.04em;
    text-wrap: balance;
  }
  .caption :global(svg) { flex-shrink: 0; }
  .line {
    display: block;
    min-height: 3em;
    max-width: 35ch;
    margin-top: 10px;
    color: #c3c4c7;
    font: 400 clamp(14px, 1vw, 16px)/1.5 var(--site-font);
    letter-spacing: -.01em;
    text-wrap: pretty;
  }
  .rule { margin-top: clamp(20px, 2vw, 32px); background: var(--line); }
  .rule::before {
    content: '';
    display: block;
    height: 2px;
    width: var(--length);
    transform: translateX(var(--offset));
    background: var(--red);
  }
  .photos { scroll-snap-type: x mandatory; }
  .rule { visibility: hidden; }
  :global(.design[data-interactive]) .photos {
    scroll-snap-type: none;
    scrollbar-width: none;
    touch-action: pan-y pinch-zoom;
  }
  :global(.design[data-interactive]) .rule { visibility: visible; }
  @media (scripting: none) {
    .controls, .rule { display: none; }
  }
  a:focus-visible .caption :global(svg) { color: #ff4350; }
  @media (hover: hover) {
    .photos { cursor: grab; }
    .photos:global(.dragging), .photos:global(.dragging) a { cursor: grabbing; }
    button[aria-disabled='false']:hover { background: color-mix(in srgb, currentColor 8%, transparent); }
    .photos:not(:global(.dragging)) a:hover .caption :global(svg) { color: #ff4350; }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    button { transition: background 280ms, color 280ms, opacity 280ms; }
    .photos:not(:global(.dragging)) a:is(:hover, :focus-visible) .image { clip-path: inset(0 round 7px); }
    .photos:not(:global(.dragging)) a:is(:hover, :focus-visible) img { transform: scale(1.055); filter: saturate(1); }
    .photos:not(:global(.dragging)) a:is(:hover, :focus-visible) :is(.caption, .line) { transform: translateY(-5px); }
    .photos:not(:global(.dragging)) a:is(:hover, :focus-visible) .caption :global(svg) { transform: translate(3px,-3px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .image { transition: clip-path 400ms cubic-bezier(.22,.1,.25,1); }
    img { transition: transform 540ms cubic-bezier(.22,.1,.25,1), filter 320ms ease; }
    .caption, .line { transition: transform 390ms cubic-bezier(.22,.1,.25,1), opacity 200ms ease; }
    .caption :global(svg) { transition: transform 280ms ease, color 90ms ease-out; }
    @supports (animation-timeline: view()) {
      .home-services { view-timeline-name: --services; }
      .heading::after {
        animation: join-heading linear both;
        animation-timeline: --services;
        animation-range: entry 0% entry 55%;
      }
      picture {
        animation: arrive linear both;
        animation-timeline: --services;
        animation-range: entry 0% entry 95%;
      }
      a:nth-child(even) picture { animation-range: entry 14% entry 100%; }
    }
  }
  @keyframes arrive {
    from { transform: translateY(-4%) scale(1.1); }
    to { transform: none; }
  }
  @keyframes join-heading {
    from { transform: scaleX(.24); }
    to { transform: none; }
  }
  @media (max-width: 1209px) { .photos { --count: 3; } }
  @media (max-width: 779px) { .photos { --count: 2; } }
  @media (max-width: 700px) {
    .home-services { --lift: 0px; scroll-margin-top: 88px; }
    .heading { gap: 10px; margin-bottom: 18px; }
    h3 { font-size: clamp(19px, 5.3vw, 23px); }
    .photos { --service-gap: 10px; }
    a { min-height: clamp(294px, 89vw, 402px); padding: clamp(18px, 5vw, 26px); }
    img { object-position: var(--phone-focus); }
    .caption { font-size: clamp(18px, 5vw, 21px); }
  }
  @media (max-width: 700px) and (prefers-reduced-motion: no-preference) {
    /* Only the artwork changes scale. The full link, snap stops and
       vertical scrolling stay fixed. No timed easing behind the finger. */
    .image {
      transform-origin: var(--near-edge) center;
      scale: calc(1 - .115 * var(--depth));
    }
    img { scale: calc(1 + .085 * var(--depth)); }
    a:not(:focus-visible) :is(.caption, .line) {
      transition: none;
      translate: 0 calc(-16px * var(--depth));
      opacity: clamp(0, 2.22 - 4 * var(--depth), 1);
    }
  }
  @media (max-width: 599px) {
    .photos { grid-auto-columns: min(calc(89% - 10px), 382px); }
    @media (prefers-reduced-motion: reduce) {
      a[data-peek]:not(:focus-visible) :is(.caption, .line) { opacity: 0; }
    }
  }
  @media (max-width: 359px) {
    .heading::after { background: transparent; }
  }
</style>
