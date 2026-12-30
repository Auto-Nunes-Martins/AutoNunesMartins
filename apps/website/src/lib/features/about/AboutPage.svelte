<script lang="ts">
  import { dev } from '$app/environment';
  import { page } from '$app/stores';
  import StandPreview from './StandPreview.svelte';
  import { standSocialImage } from '$lib/socialImages';
  import PreferredBrandImage from '$lib/components/PreferredBrandImage.svelte';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import { ArrowUpRight, ArrowDown } from 'lucide-svelte';
  import { aboutContent as content } from './aboutContent';
  import { standTrust } from './standTrust';
  import { photo } from '../catalog/responsiveImages';
  import TeamContacts from '../contact/TeamContacts.svelte';
  import { entrance } from '../motion/designMotion';
  let { onContact }: { onContact: (event: MouseEvent) => void } = $props();
  const title = 'Quem somos — Auto Nunes Martins em Castelo Branco';
  const description =
    'Conheça a história da Auto Nunes Martins, os dois stands em Castelo Branco e a equipa que o acompanha na escolha do seu próximo carro.';
  const canonical = $derived(new URL('/quem-somos', $page.url.origin).href);
</script>

<PreferredBrandImage {canonical} image={standSocialImage.image} />

<SocialMetadata {title} {description} {canonical} {...standSocialImage} />

<svelte:head>
  <link rel="canonical" href={canonical} />
  <title>{title}</title>
  <meta name="description" content={description} />
</svelte:head>

<main class="company" class:with-stands={dev}>
  <section class="company-hero frame" aria-labelledby="company-title">
    <div class="hero-copy">
      <p class="eyebrow">Quem somos</p>
      <h1 id="company-title">Desde {content.history[0]?.year}, em Castelo Branco<span>.</span></h1>
      <p class="hero-intro">{content.introduction}</p>
      <div class="hero-actions">
        <button class="action primary" onclick={onContact}
          >Contactar <ArrowUpRight size={18} aria-hidden="true" /></button
        >
        <a class="text-link history-link" href="#a-nossa-historia"
          >A nossa história <ArrowDown size={17} aria-hidden="true" /></a
        >
      </div>
    </div>
    <figure class="hero-photo">
      <picture style="display: contents">
        <source
          type="image/avif"
          srcset={content.heroImage.avifSrcset}
          sizes="(max-width: 760px) 90vw, 46vw"
        />
        <img
          src={photo(content.heroImage.id, 960)}
          srcset={content.heroImage.srcset}
          sizes="(max-width: 760px) 90vw, 46vw"
          alt={content.heroImage.alt}
          width="1024"
          height="768"
          fetchpriority="high"
          decoding="async"
        />
      </picture>
    </figure>
  </section>

  <section id="a-nossa-historia" class="origins frame" aria-labelledby="origins-title">
    <div class="origins-intro">
      <div use:entrance>
        <p class="eyebrow">As nossas origens</p>
        <h2 id="origins-title">{content.origins.title}</h2>
      </div>
      <div class="prose" use:entrance>
        {#each content.origins.paragraphs as paragraph}<p>{paragraph}</p>{/each}
      </div>
    </div>
    <div class="timeline">
      <ol aria-label="Momentos da nossa história">
        {#each content.history as moment}
          <li use:entrance>
            <p class="year">{moment.year}</p>
            <div>
              <h3>{moment.title}</h3>
              <p class="milestone-description">{moment.text}</p>
            </div>
          </li>
        {/each}
      </ol>
    </div>
  </section>

  <div id="company-essence" class="frame">
    <dl class="stand-figures" aria-label="O stand em números">
      {#each standTrust.metrics as metric (metric.label)}
        <div>
          <dt>{metric.label}</dt>
          <dd>{metric.value}{#if metric.suffix}<span>{metric.suffix}</span>{/if}</dd>
        </div>
      {/each}
    </dl>
  </div>

  <section class="approach frame" data-scene="through" aria-labelledby="approach-title">
    <figure class="detail-photo" data-approach-target>
      <picture style="display: contents">
        <source
          type="image/avif"
          srcset={content.approach.avifSrcset}
          sizes="(max-width: 760px) 90vw, 46vw"
        />
        <img
          src={photo(content.approach.image, 960)}
          srcset={content.approach.srcset}
          sizes="(max-width: 760px) 90vw, 46vw"
          alt={content.approach.alt}
          width="1024"
          height="768"
          loading="lazy"
          decoding="async"
        />
      </picture>
      <figcaption>O nosso segundo stand</figcaption>
    </figure>
    <div class="approach-copy" use:entrance>
      <p class="eyebrow">A nossa forma de trabalhar</p>
      <h2 id="approach-title">{content.approach.title}</h2>
      <div class="prose">
        {#each content.approach.paragraphs as paragraph}<p>{paragraph}</p>{/each}
      </div>
      <div class="approach-links">
        <a href="/viaturas">Ver viaturas <ArrowUpRight size={17} aria-hidden="true" /></a>
        <a href="/#propostas-servicos">Conhecer os serviços <ArrowUpRight size={17} aria-hidden="true" /></a>
      </div>
    </div>
  </section>

  <TeamContacts people={content.team} introduction={content.teamIntroduction} />
  {#if dev}<StandPreview />{/if}
</main>

<style>
  .company { color: var(--text); padding-block: clamp(24px, 3.8vw, 68px) clamp(36px, 5vw, 82px); }
  .company.with-stands { padding-bottom: 0; }
  .frame { width: var(--site-frame); max-width: var(--site-frame-max); margin-inline: auto; }
  h1, h2, h3, p, figure, ol, dl, dd { margin: 0; }
  section[id], #company-essence { scroll-margin-top: calc(var(--nav-visible-height, 80px) + 22px); }
  h1, h2, .year, dd {
    line-height: 1.09;
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
  }
  h1 { font-size: clamp(36px, 8.6vw, 58px); }
  h2 { font-size: clamp(28px, 6vw, 44px); }
  h1 span, dd span { color: var(--red); }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 11px;
    font: var(--site-eyebrow);
    text-transform: uppercase;
    color: var(--muted);
    letter-spacing: .105em;
    margin-bottom: 16px;
  }
  .eyebrow::before { content: ''; width: 23px; height: 2px; background: var(--red); }
  .hero-intro, .prose, .milestone-description {
    max-width: 53ch;
    font-size: clamp(15px, 1.19vw, 18px);
    line-height: 1.62;
    letter-spacing: var(--site-copy-track);
    color: var(--muted);
    text-wrap: pretty;
  }
  .hero-intro, .prose { margin-top: 18px; }
  .prose p + p { margin-top: 13px; }
  .hero-actions, .approach-links { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 20px; margin-top: 18px; }
  button, a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    gap: 9px;
    border: 0;
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    font: 520 14px/1.35 var(--site-font);
    letter-spacing: -.019em;
  }
  button { background: var(--red); color: white; padding: 10px 17px; border-radius: 6px; }
  a :global(svg) { color: var(--red); }
  :is(a, button):focus-visible { outline: 2px solid var(--red); outline-offset: 4px; }
  .company-hero, .origins, .approach { display: grid; align-items: center; gap: 24px; }
  .hero-photo, .detail-photo {
    position: relative;
    aspect-ratio: 1.45;
    overflow: hidden;
    border-radius: 6px;
    background: var(--surface);
  }
  img { width: 100%; height: 100%; object-fit: cover; display: block; object-position: 50% 62%; }
  .detail-photo img { scale: 1.02; }
  .detail-photo figcaption {
    position: absolute;
    inset: auto 0 0;
    padding: 64px 22px 18px;
    font-size: 13px;
    color: #fff;
    background: linear-gradient(transparent, #090a0dce);
    pointer-events: none;
  }
  .origins { margin-block: clamp(40px, 6vw, 100px) clamp(32px, 4vw, 60px); }
  .timeline ol { padding: 0; list-style: none; }
  .timeline li {
    display: grid;
    grid-template-columns: minmax(0, .48fr) minmax(0, 1fr);
    gap: 14px;
    align-items: baseline;
    padding-block: clamp(19px, 2.2vw, 34px);
    border-top: 1px solid var(--line);
  }
  .timeline li:last-child { padding-bottom: 0; }
  .year { font-size: clamp(34px, 8.5vw, 54px); }
  .timeline h3 { font: 550 clamp(17px, 1.5vw, 23px)/1.2 var(--site-font); letter-spacing: -.035em; text-wrap: balance; }
  .milestone-description { margin-top: 7px; font-size: clamp(14px, 1.05vw, 16px); line-height: 1.48; }
  #company-essence {
    --figures-surface: color-mix(in srgb, var(--text) 4%, var(--bg));
    background: var(--figures-surface);
    box-shadow: 0 0 0 100vmax var(--figures-surface);
    clip-path: inset(0 -100vmax);
  }
  .stand-figures {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 22px 14px;
    padding-block: clamp(24px, 3vw, 44px);
  }
  .stand-figures div { display: flex; flex-direction: column-reverse; gap: 4px; }
  dd { font-size: clamp(32px, 5.4vw, 48px); }
  dd span { font-size: .73em; }
  dt { color: var(--muted); font-size: clamp(13px, 1.16vw, 17px); line-height: 1.42; }
  .approach { margin-top: clamp(36px, 5vw, 86px); }
  @media (max-width: 360px) {
    .hero-actions { gap: 6px 12px; }
    button, a { gap: 6px; font-size: 13px; }
  }
  @media (min-width: 660px) {
    .stand-figures { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  @media (min-width: 761px) {
    .company-hero, .origins, .approach { grid-template-columns: minmax(0, .94fr) minmax(0, 1.08fr); gap: 6vw; }
    .hero-photo, .detail-photo { aspect-ratio: auto; align-self: stretch; min-height: clamp(360px, 33vw, 560px); }
    img { position: absolute; inset: 0; }
    h1 { font-size: clamp(43px, 4.65vw, 76px); }
    h2 { font-size: clamp(33px, 3.1vw, 49px); max-width: 18ch; }
    .year { font-size: clamp(38px, 4.4vw, 76px); }
    .timeline li { grid-template-columns: .58fr 1fr; }
    .timeline li:first-child { border: 0; padding-top: 0; }
    .approach { grid-template-columns: minmax(0, 1.08fr) minmax(0, .94fr); }
    .stand-figures { gap: clamp(16px, 3.2vw, 58px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    a, button { transition: color .2s, background-color .2s; }
    .detail-photo img { transition: scale .65s cubic-bezier(.2,.7,.25,1); }
    :global(.motion-on) .detail-photo img {
      position: absolute;
      inset: -14% 0;
      height: 128%;
      transform: translateY(calc((.5 - var(--through, .5)) * 36px));
    }
    @media (hover: hover) {
      .detail-photo:hover img { scale: 1.055; }
    }
  }
  @media (hover: hover) {
    .primary:hover { background: #bb0410; }
    a:hover { color: var(--red); }
  }
</style>
