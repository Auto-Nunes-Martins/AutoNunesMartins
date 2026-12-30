<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ArrowUpRight } from 'lucide-svelte';
  import { facade1, facade2 } from '$lib/localPhotos';
  import { standContact } from '../contact/standContact';
  import EditorialPause from './EditorialPause.svelte';

  let {
    vertical = false,
    teamHref = '/quem-somos#a-nossa-equipa',
    children,
  }: { vertical?: boolean; teamHref?: string; children?: Snippet } = $props();

  let active = $state(0);
  const locations = [
    {
      photo: facade1,
      address: standContact.additionalAddress,
      position: '38% 50%',
      alt: 'Viaturas em exposição sob os toldos vermelhos da Auto Nunes Martins',
    },
    {
      photo: facade2,
      address: standContact.address,
      directions: standContact.directionsUrl,
      position: '48% 50%',
      alt: 'Stand de esquina com montra envidraçada',
    },
  ];
  const sizes = $derived(vertical ? '(max-width: 700px) 77vw, (max-width: 1100px) 45vw, 555px' : '144px');
</script>

<section class="stand-intro" id="sobre" aria-labelledby="stand-intro-title">
  {@render children?.()}
  <EditorialPause plain={vertical}>
    <div id="stands-layout">
      <div class="frame" class:postcard={!vertical} class:vertical>
        {#if !vertical}
          <div class="backdrop" aria-hidden="true">
            {#each locations as { photo, position }, i}
              <picture class:visible={i === active}>
                <source type="image/avif" srcset={photo.avifSrcset} sizes="(max-width: 700px) 98vw, 68vw" />
                <img src={photo.src} srcset={photo.srcset} sizes="(max-width: 700px) 98vw, 68vw"
                  width="1024" height="768" alt="" style:object-position={position} decoding="async" loading="lazy" />
              </picture>
            {/each}
          </div>
        {/if}
        <div class="story">
          <div class="stand-story">
            <div class="about-head">
              <p class="about-signature"><span>Castelo Branco</span></p>
              <h2 id="stand-intro-title">Conheça os nossos stands<span>.</span></h2>
            </div>
          </div>
        </div>
        <div class="places">
          {#each locations as { photo, address, position, alt, directions }, i}
            {#if address}
              {@const street = address.split('\n')[0]}
              <a
                class="stand-link"
                onpointerenter={(event) => {
                  if (!vertical && event.pointerType === 'mouse') active = i;
                }}
                onfocus={() => { if (!vertical) active = i; }}
                class:current={!vertical && active === i}
                href={directions || 'https://www.google.com/maps/search/?api=1&query=' +
                  encodeURIComponent(address.replace(/\n/g, ', '))}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir no mapa — {street}, Castelo Branco"
              >
                <picture>
                  <source type="image/avif" srcset={photo.avifSrcset} {sizes} />
                  <img
                    src={photo.src}
                    srcset={photo.srcset}
                    {sizes}
                    {alt}
                    width="1024"
                    height="768"
                    loading="lazy"
                    decoding="async"
                    style:object-position={position}
                  />
                </picture>
                <span class="caption">
                  <span>{street}{#if vertical}<small>{address.split('\n')[1]}</small>{/if}</span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </span>
              </a>
            {/if}
          {/each}
        </div>
        <div class="actions">
          <div class="stand-actions">
            <a class="visit-hours" href="#contactos-details">
              Consultar horário <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            <a class="visit-team" href={teamHref}>
              Conhecer a equipa <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  </EditorialPause>
</section>

<style>
  .stand-intro {
    scroll-margin-top: 100px;
  }
  #stands-layout { overflow: clip; }
  .frame {
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin-inline: auto;
    display: grid;
    gap: 30px;
  }
  .places {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(8px, 1.1vw, 18px);
  }
  .stand-link {
    margin: 0;
    position: relative;
    overflow: hidden;
    border-radius: 6px;
    aspect-ratio: 4 / 5;
    text-decoration: none;
    background: #222426;
  }
  picture { position: absolute; inset: 0; }
  .stand-link:focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    .stand-link:hover img { transform: scale(1.035); filter: saturate(.95); }
    .stand-link:hover :global(svg) { transform: translate(2px,-2px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    img { transition: transform 480ms ease, filter 300ms ease; }
    .stand-link :global(svg) { transition: transform 180ms ease; }
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: saturate(.72);
  }
  .caption {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
    padding: 70px clamp(10px, 1.3vw, 22px) clamp(14px, 1.4vw, 24px);
    background: linear-gradient(transparent, rgb(5 6 8 / .78) 82%);
    color: white;
    font: 500 clamp(12px, 1.2vw, 17px)/1.3 var(--site-font);
    letter-spacing: -.02em;
    text-wrap: balance;
  }
  .caption :global(svg) { flex-shrink: 0; }
  @media (max-width: 700px) {
    .frame { gap: 20px; }
    .stand-link { aspect-ratio: 1; }
    .caption { padding: 44px 9px 13px; font-size: clamp(11px, 3.2vw, 15px); }
  }
  @media (max-width: 430px) {
    .caption :global(svg) { width: 13px; height: 13px; }
    .caption { padding: 48px 8px 12px; font-size: clamp(11px, 3vw, 13px); }
  }
  @media (min-width: 701px) {
    .frame {
      grid-template-columns: minmax(0, .93fr) minmax(0, 1.15fr);
      grid-template-rows: 1.4fr 1fr;
      gap: clamp(24px, 2vw, 36px) clamp(30px, 5vw, 98px);
    }
    .story { grid-area: 1 / 1; align-self: end; }
    .places { grid-area: 1 / 2 / 3; align-self: center; }
    .actions { grid-area: 2 / 1; align-self: start; }
    .stand-link { aspect-ratio: 1.1; min-height: 225px; max-height: 360px; width: 100%; }
    .postcard { grid-template-rows: auto; }
    .postcard .places, .postcard .actions { grid-area: auto; }
  }
  .postcard {
    --text: #fff;
    --muted: #e4e4e5;
    color: var(--text);
    position: relative;
    isolation: isolate;
    overflow: hidden;
    box-sizing: border-box;
    background: #111214;
    border-radius: 8px;
    grid-template-columns: 1fr;
    gap: clamp(28px, 3vw, 48px);
    padding: clamp(30px, 4vw, 70px);
  }
  .postcard .story { max-width: 46%; }
  .backdrop { position: absolute; inset: 0 0 0 30%; z-index: -1; }
  .backdrop::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, #111214, #111214d9 24%, #11121418 66%),
      linear-gradient(0deg,#090a0d85,transparent 58%);
  }
  .backdrop picture { opacity: 0; }
  .backdrop .visible { opacity: 1; }
  .postcard .places {
    width: min(94%, 520px);
    gap: 10px;
  }
  .postcard .stand-link {
    min-height: 72px;
    aspect-ratio: auto;
    display: flex;
    align-items: center;
    padding: 8px;
    border: 1px solid #ffffff50;
    background: #151619ed;
    gap: 10px;
  }
  .postcard .stand-link.current { border-color: #fff; }
  .postcard .stand-link:focus-visible { outline-color: #fff; }
  .postcard .stand-link picture {
    position: static;
    overflow: hidden;
    border-radius: 3px;
    width: 55px;
    height: 52px;
    flex: none;
  }
  .postcard .caption {
    background: transparent;
    position: static;
    flex: 1;
    padding: 0 5px 0 0;
    font-size: 14px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .backdrop picture { transition: opacity 380ms ease; }
    .places .stand-link { transition: border-color 200ms ease; }
  }
  @media (min-width: 701px) and (max-width: 940px) {
    .postcard .story { max-width: 55%; }
    .backdrop::after {
      background: linear-gradient(90deg, #111214 0%, #111214dc 32%, #11121418 78%),
        linear-gradient(0deg,#090a0d85,transparent 58%);
    }
  }
  @media (max-width: 700px) {
    .postcard { padding: clamp(128px, 42vw, 265px) 18px 18px; gap: 22px; }
    .postcard .story { max-width: none; }
    .postcard .story .stand-story .about-head h2 { font-size: clamp(28px, 8.3vw, 40px); }
    .backdrop { inset: 0 0 auto; height: clamp(215px, 66vw, 380px); }
    .backdrop::after { background: linear-gradient(0deg,#111214 0%, #111214c9 32%, #11121400 76%); }
    .postcard .places { width: 100%; }
    .postcard .places .stand-link { min-height: 96px; display: block; position: relative; padding: 0; }
    .postcard .places picture { position: absolute; width: 100%; height: 100%; }
    .postcard .caption {
      position: absolute;
      font-size: clamp(12px, 3.4vw, 16px);
      background: linear-gradient(transparent, #090a0beb 70%);
      padding: 38px 8px 10px;
    }
  }
  .vertical {
    border-top: 1px solid color-mix(in srgb, var(--text) 27%, transparent);
    padding-block: clamp(32px, 3vw, 52px) clamp(22px, 2.3vw, 38px);
    grid-template-columns: minmax(0, 1fr) minmax(0, 56%);
    grid-template-rows: 1.3fr 1fr;
    gap: clamp(20px, 2.2vw, 36px) clamp(24px, 3.5vw, 56px);
  }
  .vertical .places {
    justify-self: end;
    width: min(100%, 810px);
    gap: clamp(10px, 1.25vw, 20px);
  }
  .vertical .stand-link {
    aspect-ratio: 8 / 9;
    width: 100%;
    min-height: 0;
    max-height: none;
    border-radius: 8px;
  }
  .vertical .caption {
    padding: 30% clamp(14px, 1.5vw, 24px) clamp(16px, 1.5vw, 25px);
    background: linear-gradient(transparent, #07080ac7 62%, #07080aef);
    font-size: clamp(16px, 1.34vw, 22px);
    font-weight: 560;
    line-height: 1.18;
    letter-spacing: -.03em;
  }
  .vertical small {
    display: block;
    margin-top: 6px;
    color: #e1e1e2;
    font: 430 clamp(12px, .95vw, 15px)/1.3 var(--site-font);
    letter-spacing: -.012em;
  }
  @media (min-width: 701px) and (max-width: 980px) {
    .vertical { grid-template-rows: auto auto; }
    .vertical .stand-link { aspect-ratio: 4 / 5; }
    .vertical .caption { padding: 36% 12px 14px; }
  }
  @media (max-width: 700px) {
    .vertical { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; gap: 18px; padding-block: 27px 14px; }
    .vertical .story .stand-story .about-head h2 { margin-top: 10px; font-size: clamp(25px, 7.65vw, 35px); }
    .vertical .places { gap: 10px; }
    .vertical .stand-link { aspect-ratio: 10 / 13; max-height: 346px; }
    .vertical .caption { font-size: clamp(13px, 3.5vw, 17px); padding: 44% 11px 14px; gap: 4px; }
    .vertical small { font-size: clamp(10px, 3.08vw, 13px); margin-top: 5px; white-space: nowrap; }
    .vertical .caption :global(svg) { position: absolute; right: 10px; bottom: clamp(34px, 9.5vw, 42px); }
    .vertical .caption > span { max-width: calc(100% - 17px); }
  }
  @media (max-width: 360px) {
    .vertical .caption { padding-inline: 8px; }
    .vertical small { letter-spacing: -.025em; }
    .vertical .caption :global(svg) { display: none; }
    .vertical .caption > span { max-width: none; }
  }

  .stand-story .about-head p.about-signature {
    display: flex;
    align-items: center;
    justify-content: start;
    gap: 10px;
    flex-wrap: wrap;
    margin: 0;
    border: 0;
    padding: 0;
    font: 600 clamp(10px, 1vw, 11px)/1.5 var(--site-font);
    letter-spacing: .12em;
    text-transform: uppercase;
  }
  .stand-story .about-signature span {
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .stand-story .about-signature span::before {
    content: '';
    width: 24px;
    height: 2px;
    background: var(--red);
  }
  .frame .stand-story .about-head h2 {
    margin: 18px 0 0;
    max-width: 14ch;
    font-size: clamp(32px, 3.6vw, 64px);
    text-wrap: balance;
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-heading-track);
    line-height: 1.07;
  }
  .stand-story .about-head h2 > span { color: var(--red); }
  .stand-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px clamp(18px, 2vw, 32px);
  }
  .stand-actions a {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 9px;
    min-height: 44px;
    color: #fff;
    font: 520 clamp(13px, 1.05vw, 16px)/1.3 var(--site-font);
    letter-spacing: -.025em;
    text-decoration: none;
  }
  .stand-actions a.visit-hours {
    background: white;
    color: #111214;
    border-radius: 5px;
    min-height: 50px;
    padding-inline: clamp(14px, 1.4vw, 24px);
    gap: clamp(12px, 1.6vw, 26px);
    font-weight: 580;
  }
  .stand-actions a.visit-team { color: #eeeff0; font-size: clamp(13px, 1vw, 15px); }
  .stand-actions a:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
  @media (hover: hover) {
    .stand-actions a.visit-hours:hover { background: var(--red); color: white; }
    .stand-actions a.visit-team:hover { text-decoration: underline; text-underline-offset: 5px; }
    .stand-actions a:hover :global(svg) { transform: translate(2px, -2px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .stand-actions a, .stand-actions a :global(svg) { transition: transform 190ms ease, color 180ms ease, background 180ms ease; }
  }
  @media (max-width: 700px) {
    .frame .stand-story .about-head h2 { margin-top: 12px; }
    .stand-actions { justify-content: space-between; gap: 6px 10px; }
    .stand-actions a.visit-hours { min-height: 46px; }
  }
  @media (max-width: 379px) {
    .stand-actions { justify-content: center; }
    .stand-actions a.visit-hours { width: 100%; }
  }

  .vertical .stand-actions {
    justify-content: flex-start;
    gap: 4px clamp(18px, 1.9vw, 30px);
  }
  .vertical .stand-actions a {
    justify-content: center;
    width: auto;
    font-weight: 540;
    min-height: 46px;
    gap: 8px;
  }
  .vertical .stand-actions .visit-hours {
    background: var(--text);
    color: var(--bg);
    padding-inline: clamp(14px, 1.3vw, 21px);
    border-radius: 6px;
  }
  .vertical .stand-actions .visit-hours :global(svg) { transform: rotate(135deg); width: 16px; }
  .vertical .stand-actions .visit-team {
    color: var(--muted);
    text-decoration: none;
  }
  .vertical .stand-actions a:focus-visible { outline-color: var(--red); }
  @media (hover: hover) {
    .vertical .stand-actions .visit-hours:hover {
      background: color-mix(in srgb, var(--text) 88%, var(--bg));
      color: var(--bg);
    }
    .vertical .stand-actions .visit-team:hover { color: var(--text); text-decoration: none; }
    .vertical .stand-actions .visit-team:hover :global(svg) { color: var(--red); transform: none; }
  }
  @media (max-width: 700px) {
    .vertical .stand-actions { justify-content: space-between; gap: 8px; }
    .vertical .stand-actions a { gap: 4px; font-size: clamp(12px, 3.32vw, 15px); }
    .vertical .stand-actions .visit-hours { padding-inline: 12px; }
  }
  @media (max-width: 370px) {
    .vertical .stand-actions .visit-hours { padding-inline: 9px; }
    .vertical .stand-actions a :global(svg) { display: none; }
  }
</style>
