<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';
  import water from '$lib/assets/optimized/visita-v2/marginal.webp';
  import { servicePath } from '../services/services';
  import ServiceBanner from './ServiceBanner.svelte';
  import StandStats from './StandStats.svelte';
</script>

<section id="why-us" class="streamlined" aria-labelledby="why-heading">
  <div class="opening">
    <div class="landscape" aria-hidden="true">
      <img class="shore" src={water} alt="" width="1672" height="941" loading="lazy" decoding="async" />
    </div>
    <div class="introduction">
      <h2 id="why-heading">Auto Nunes Martins<span>.</span></h2>
      <p class="support">
        Nos nossos dois stands em Castelo Branco, pode comparar viaturas e
        esclarecer dúvidas sobre <a href={servicePath('financiamento')}>financiamento</a>.
      </p>
      <div class="about-links">
        <a href="/quem-somos#a-nossa-historia">A nossa história <ArrowUpRight size={17} aria-hidden="true" /></a>
        <a href="/quem-somos#a-nossa-equipa">Conhecer a equipa <ArrowUpRight size={17} aria-hidden="true" /></a>
      </div>
    </div>
    <StandStats />
  </div>
  <ServiceBanner />
</section>

<style>
  .streamlined {
    --frame: min(var(--site-frame), var(--site-frame-max));
    --service-gap: clamp(12px, 1.35vw, 22px);
    position: relative;
    isolation: isolate;
    margin-top: clamp(24px, 2.45vw, 42px);
    color: var(--text);
    scroll-margin-top: 100px;
  }
  .opening {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) min(37%, 485px);
    align-items: center;
    gap: 5%;
    padding: clamp(58px, 5.2vw, 88px) calc((100% - var(--frame)) / 2);
  }
  /* The bend in the road extends underneath the heading of the service rail. */
  .landscape {
    position: absolute;
    z-index: -1;
    inset: 0 0 -115px;
    pointer-events: none;
    overflow: hidden;
    mask-image: linear-gradient(transparent, black 30% 61%, transparent),
      linear-gradient(90deg, #0001, #0002 26%, #0004 40%, #000b 51%, #0003 69%, #0001);
    mask-composite: intersect;
  }
  .shore {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 54%;
    filter: saturate(.62);
  }
  :global(html[data-theme='light']) .landscape { opacity: .58; }
  .introduction { max-width: 39em; }
  h2 {
    margin: 0;
    text-align: left;
    font: var(--site-heading-weight) clamp(32px, 3.55vw, 60px)/1.08 var(--site-font);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
  }
  h2 span, .about-links :global(svg) { color: var(--red); }
  .support {
    margin: clamp(12px, 1.12vw, 20px) 0 0;
    max-width: min(47ch, 42vw);
    color: color-mix(in srgb, var(--text) 83%, var(--bg));
    font: 400 clamp(16px, 1.2vw, 19px)/1.5 var(--site-font);
    letter-spacing: -.014em;
    text-wrap: pretty;
  }
  a { color: inherit; text-decoration: none; }
  .support a {
    text-decoration: underline;
    text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
    text-underline-offset: .21em;
  }
  .support a:is(:hover, :focus-visible) { color: var(--text); text-decoration-color: var(--red); }
  .about-links {
    display: flex;
    flex-wrap: wrap;
    margin-top: 8px;
    gap: 0 clamp(16px, 2vw, 32px);
  }
  .about-links a {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 6px;
    font: var(--site-heading-weight) 15px/1.3 var(--site-font);
    letter-spacing: -.025em;
  }
  a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  .streamlined > :global(.home-services) {
    width: var(--frame);
    margin-inline: auto;
  }
  @media (max-width: 950px) {
    .opening { grid-template-columns: 1fr 40%; }
    .support { max-width: min(37ch, 41vw); }
    .landscape { opacity: .72; }
    :global(html[data-theme='light']) .landscape { opacity: .38; }
  }
  @media (max-width: 770px) {
    .streamlined { scroll-margin-top: 88px; }
    .opening { grid-template-columns: minmax(0, 1fr); gap: 28px; padding-block: 48px var(--phone-gap, 64px); }
    h2 { font-size: clamp(26px, 7.6vw, 37px); }
    .support { font-size: 15px; max-width: 37ch; }
    .about-links { margin-top: 6px; gap: 0 5vw; }
    .about-links a { font-size: 14px; gap: 4px; }
    .landscape {
      bottom: -96px;
      mask-image: linear-gradient(transparent, black 34% 72%, transparent),
        linear-gradient(104deg, #0001 21%, #0004 61%, #000b);
    }
    .shore { object-position: 31% 50%; }
  }
  @media (max-width: 359px) {
    .about-links { gap: 0 12px; }
    .about-links a { font-size: 13px; gap: 3px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .about-links :global(svg) { transition: transform 280ms ease; }
    .about-links a:is(:hover, :focus-visible) :global(svg) { transform: translate(2px,-2px); }
    @supports (animation-timeline: view()) {
      .opening { view-timeline-name: --company; }
      .shore {
        height: 128%;
        position: relative;
        top: -14%;
        animation: along-road linear both;
        animation-timeline: --company;
      }
    }
  }
  @keyframes along-road {
    from { transform: translateY(-10%); }
    to { transform: translateY(10%); }
  }
</style>
