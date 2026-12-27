<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowUpRight, Clock3, Mail, MapPin, Navigation, Phone } from 'lucide-svelte';
  import { facade1, facade2 } from '$lib/localPhotos';
  import { locationMap } from '$lib/localAssets';
  import alternateMap from '$lib/assets/images/stand-location-map-alternate.svg?url&no-inline';
  import mountain from '$lib/assets/optimized/paisagens-v2/contactos-serra-rev.webp?url&no-inline';
  import river from '$lib/assets/optimized/paisagens-v2/margem-interior.webp?url&no-inline';
  import { standContact as contact } from '../contact/standContact';
  import { watchSiteConsent } from '../privacy/siteConsent';

  let {
    variant,
    onContact,
  }: {
    variant: 'facades' | 'direct' | 'map';
    onContact: (event: MouseEvent) => void;
  } = $props();

  const photoSizes = '(max-width: 800px) 100vw, (min-width: 1500px) 710px, 47vw';
  const spaces = [
    {
      label: 'Dr. Hermano',
      address: contact.address,
      photo: facade1,
      map: locationMap,
      embed: contact.mapEmbedUrl,
      directions: contact.directionsUrl,
    },
    {
      label: 'Montalvão',
      address: contact.additionalAddress,
      photo: facade2,
      map: alternateMap,
      embed: undefined,
      directions: undefined,
    },
  ].flatMap((space) => {
    if (!space.address) return [];
    const [street, city] = space.address.split('\n');
    return [
      {
        ...space,
        street,
        city,
        url:
          space.directions ||
          'https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent(space.address.replace(/\n/g, ', ')),
      },
    ];
  });
  let selected = $state(0);
  let current = $derived(spaces[selected]);
  let maps = $state(false);
  onMount(() => {
    if (variant === 'map')
      return watchSiteConsent((choice) => {
        maps = choice?.maps === true;
      });
  });
</script>

{#snippet hours()}
  <div class="schedule">
    <h3><Clock3 size={20} aria-hidden="true" /> Horário</h3>
    <ul>
      {#each contact.hours as row}
        <li>
          <span>{row.days}</span>
          <span class="time">{row.time}</span>
        </li>
      {/each}
    </ul>
  </div>
{/snippet}

{#snippet places()}
  <div class="places">
    {#if variant === 'facades'}
      <h3>Onde estamos<b>.</b></h3>
    {:else}
      <h3><MapPin size={20} aria-hidden="true" /> Visite-nos</h3>
    {/if}
    {#each spaces as space}
      <a
        href={space.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={'Abrir no mapa — ' + space.street + ', ' + space.city}
      >
        {#if variant === 'facades'}<MapPin size={20} aria-hidden="true" />{/if}
        <span>{space.street}<small>{space.city}</small></span><ArrowUpRight
          size={20}
          aria-hidden="true"
        />
      </a>
    {/each}
  </div>
{/snippet}

{#snippet ways()}
  <div class="ways">
    <div class="numbers">
      <span class="symbol"><Phone size={19} aria-hidden="true" /></span>
      <div>
        {#each [contact.phone, contact.additionalPhone] as phone}
          {#if phone}<a href={'tel:' + phone.international}>{phone.display}</a>{/if}
        {/each}
      </div>
    </div>
    {#if contact.email}
      <a class="mail" href={'mailto:' + contact.email}
        ><span class="symbol"><Mail size={19} aria-hidden="true" /></span>{contact.email}</a
      >
    {/if}
    <div class="actions">
      {#if variant === 'map' && contact.phone}
        <a class="action" href={'tel:' + contact.phone.international}
          ><Phone size={18} aria-hidden="true" /> Ligar agora</a
        >
      {/if}
      <button class="action" type="button" aria-haspopup="dialog" onclick={onContact}
        >Enviar mensagem <ArrowUpRight size={19} aria-hidden="true" /></button
      >
    </div>
  </div>
{/snippet}

<section id="contactos" aria-labelledby="visit-title">
  {#if variant === 'facades'}
    <div class="facades frame">
      <div class="photos">
        {#each spaces as space, i}
          <picture class:visible={selected === i} aria-hidden={selected !== i}>
            <source type="image/avif" srcset={space.photo.avifSrcset} sizes={photoSizes} />
            <img
              src={space.photo.src}
              srcset={space.photo.srcset}
              sizes={photoSizes}
              alt={'Stand da ' + space.street}
              loading="lazy"
            />
          </picture>
        {/each}
        <p>Castelo Branco</p>
        <h2 id="visit-title">Venha <br />conhecer-nos<b>.</b></h2>
        <div class="pager" role="group" aria-label="Fotografias dos espaços">
          {#each spaces as space, i}
            <button
              type="button"
              aria-label={'Ver fotografia — ' + space.street}
              aria-pressed={i === selected}
              onclick={() => (selected = i)}
            ></button>
          {/each}
        </div>
      </div>
      <div class="dock">{@render places()}{@render hours()}{@render ways()}</div>
    </div>
  {:else if variant === 'direct'}
    <div class="direct">
      <div class="vista">
        <img src={mountain} loading="lazy" alt="" />
        <div class="frame">
          <p>Auto Nunes Martins · Castelo Branco</p>
          <h2 id="visit-title">Fale connosco<b>.</b></h2>
          {@render ways()}
        </div>
      </div>
      <div class="frame details">{@render places()}{@render hours()}</div>
    </div>
  {:else}
    <div class="river">
      <img src={river} loading="lazy" alt="" />
      <div class="frame map-layout">
        <div>
          <p>Visite o stand</p>
          <h2 id="visit-title">Dois espaços em<br />Castelo Branco<b>.</b></h2>
        </div>
        {#if current}
          <div class="branch">
            <div class="choose" role="group" aria-label="Escolher espaço">
              {#each spaces as space, i}
                <button type="button" aria-pressed={selected === i} onclick={() => (selected = i)}
                  ><MapPin size={17} aria-hidden="true" />{space.label}</button
                >
              {/each}
            </div>
            <div class="map">
              {#if current.embed && maps}
                <iframe
                  title={'Mapa — ' + current.street}
                  src={current.embed}
                  loading="lazy"
                  referrerpolicy="strict-origin-when-cross-origin"
                ></iframe>
              {:else}
                <img
                  src={current.map}
                  class:alternate={current.map === alternateMap}
                  alt={'Mapa ilustrativo — ' + current.street}
                  loading="lazy"
                />
                <small>Mapa ilustrativo</small>
              {/if}
            </div>
            <a class="address" target="_blank" rel="noopener noreferrer" href={current.url}>
              <span aria-live="polite" aria-atomic="true"
                >{current.street}<small>{current.city}</small></span
              >
              <span class="directions"><Navigation size={16} aria-hidden="true" />Direções</span>
            </a>
          </div>
        {/if}
        {@render ways()}
        {@render hours()}
      </div>
    </div>
  {/if}
</section>

<style>
  section {
    --pad: clamp(20px, 5vw, 40px);
    --section-gap: clamp(36px, 4vw, 60px);
    --accent: #df0714;
    --rule: #ffffff29;
    scroll-margin-top: var(--nav-visible-height, 80px);
  }
  section > div {
    color: #fafaf8;
    font-size: var(--site-type-reading, 16px);
    font-weight: 500;
    letter-spacing: -0.025em;
    line-height: 1.48;
    background: #141517;
  }
  .frame {
    width: var(--site-frame, 90%);
    max-width: var(--site-frame-max, 1440px);
    margin-inline: auto;
  }
  h2,
  h3,
  p,
  ul {
    margin: 0;
    padding: 0;
    color: inherit;
  }
  h2,
  h3 {
    font-weight: 500;
    line-height: 1.04;
    letter-spacing: -0.055em;
  }
  h2 {
    font-size: clamp(40px, 3.9vw, 54px);
  }
  h3 {
    display: flex;
    align-items: center;
    font-size: clamp(21px, 1.65vw, 25px);
    letter-spacing: -0.04em;
    margin-bottom: 18px;
  }
  h3 :global(svg),
  .places a :global(svg:first-child) {
    color: #ff3542;
    margin-right: 12px;
  }
  b {
    color: var(--accent);
    font-weight: inherit;
  }
  p {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.13em;
    font-weight: 600;
    margin-bottom: 21px;
  }
  p::before {
    content: '';
    width: 28px;
    height: 2px;
    background: var(--accent);
    flex: none;
  }
  img,
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border: 0;
  }
  a,
  button {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    background: none;
    color: inherit;
    text-decoration: none;
    padding: 0;
    border: 0;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }
  :is(a, button):focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }
  .places a {
    display: flex;
    min-height: 68px;
    border-bottom: 1px solid var(--rule);
    padding: 8px 0;
    font-size: 1.13em;
    letter-spacing: -0.03em;
  }
  .places a :global(svg:last-child) {
    margin-left: auto;
  }
  small {
    display: block;
    font-size: 0.81em;
    color: #c2c3c6;
    letter-spacing: -0.012em;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 15px;
    align-items: baseline;
    padding: 10px 0;
    list-style: none;
    border-bottom: 1px solid var(--rule);
  }
  li > span:first-child {
    color: #c6c7cb;
  }
  li > span:last-child {
    text-align: right;
  }
  .time {
    text-wrap: balance;
  }
  .ways {
    display: grid;
    gap: 6px;
  }
  .numbers,
  .numbers div,
  .mail,
  .symbol,
  .actions {
    display: flex;
    align-items: center;
  }
  .numbers,
  .mail {
    gap: 12px;
  }
  .numbers div {
    flex-wrap: wrap;
    column-gap: 20px;
  }
  .numbers a {
    white-space: nowrap;
    letter-spacing: -0.035em;
    font-size: 1.14em;
  }
  .symbol {
    color: #d2d3d5;
    justify-content: center;
    flex: none;
  }
  .actions {
    gap: 12px;
    margin-top: 16px;
  }
  .action {
    justify-content: center;
    gap: 13px;
    font-size: 16px;
    font-weight: 600;
    min-height: 50px;
    border-radius: 5px;
    background: var(--accent);
    padding: 0 25px;
    color: white;
  }
  .facades {
    display: grid;
    grid-template-columns: 49% 1fr;
    column-gap: clamp(36px, 6vw, 100px);
    background: transparent;
  }
  @media (min-width: 801px) {
    section:has(.facades) {
      background: linear-gradient(#141517, #101012);
      padding-block: var(--section-gap);
    }
    .photos {
      border-radius: 6px;
      overflow: hidden;
    }
  }
  .photos,
  .vista,
  .river {
    position: relative;
    isolation: isolate;
  }
  .photos {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    padding: 32px clamp(24px, 3vw, 48px) 20px;
  }
  picture,
  .photos::after,
  .vista > img,
  .vista::after,
  .river > img,
  .river::after {
    position: absolute;
    inset: 0;
    z-index: -2;
  }
  .photos::after,
  .vista::after,
  .river::after {
    z-index: -1;
    content: '';
  }
  picture {
    opacity: 0;
  }
  picture.visible {
    opacity: 1;
  }
  picture img {
    object-position: 47% 54%;
    filter: saturate(0.79);
  }
  .photos::after {
    background: linear-gradient(transparent 35%, #0b0c0e42 56%, #0b0c0ee8 100%);
  }
  .photos h2 {
    font-size: clamp(33px, 3.85vw, 54px);
  }
  .photos br {
    display: none;
  }
  .pager {
    display: flex;
    gap: 10px;
    margin-top: 8px;
  }
  .pager button {
    width: 50px;
  }
  .pager button::after {
    content: '';
    height: 3px;
    width: 100%;
    background: #ffffff60;
  }
  .pager button[aria-pressed='true']::after {
    background: white;
  }
  .dock {
    display: grid;
    gap: 24px;
    padding-block: 4px;
  }
  .dock .places h3 {
    font-size: clamp(28px, 2.4vw, 36px);
  }
  .dock li {
    padding: 5px 0;
    border: none;
  }
  .dock .ways {
    padding-top: 15px;
    border-top: 1px solid var(--rule);
    gap: 0;
  }
  .vista {
    padding-block: var(--section-gap) clamp(32px, 3vw, 44px);
  }
  .vista > img {
    object-position: 50% 27%;
    filter: saturate(0.62) brightness(0.93);
  }
  .vista::after {
    background:
      linear-gradient(0deg, #141517, transparent 90%), linear-gradient(90deg, #0b0d10b8, #0b0d1033);
  }
  .direct .ways {
    margin-top: clamp(25px, 2.4vw, 36px);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: min(3vw, 48px);
  }
  .direct .numbers div {
    display: grid;
  }
  .direct .numbers a {
    font-size: clamp(19px, 1.65vw, 24px);
    min-height: 38px;
  }
  .direct .symbol {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px solid #ffffff54;
    color: #fff;
  }
  .direct .mail {
    border-left: 1px solid var(--rule);
    padding-left: min(4vw, 60px);
    min-height: 70px;
    font-size: clamp(16px, 1.42vw, 21px);
  }
  .direct .actions {
    margin: 0;
  }
  .details {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10%;
    border-top: 1px solid var(--rule);
    padding-block: clamp(30px, 3vw, 44px) var(--section-gap);
  }
  .river {
    padding-block: var(--section-gap);
    background: #111316;
  }
  .river::after {
    background:
      linear-gradient(90deg, #0c1015f5, #0c1015bf 44%, #10141845),
      linear-gradient(transparent 45%, #11131699);
  }
  .map-layout {
    display: grid;
    grid-template-columns: 1fr 0.9fr;
    gap: 24px clamp(48px, 8vw, 128px);
  }
  .river h2 {
    font-size: clamp(36px, 3.8vw, 52px);
  }
  .river .actions {
    order: -1;
    margin: 0 0 16px;
  }
  .river .action {
    padding-inline: clamp(14px, 1.6vw, 25px);
  }
  .river button.action {
    background: #0b0d103d;
    border: 1px solid #ffffff80;
  }
  .river .schedule {
    border-top: 1px solid var(--rule);
    padding-top: 22px;
  }
  .branch {
    grid-area: 1 / 2 / span 3;
    align-self: center;
    overflow: hidden;
    background: #131518ee;
    border: 1px solid var(--rule);
    border-radius: 7px;
  }
  .choose {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .choose button {
    gap: 9px;
    justify-content: center;
    min-height: 54px;
    color: #ccc;
    outline-offset: -4px;
  }
  .choose button[aria-pressed='true'] {
    color: white;
    box-shadow: inset 0 -3px var(--accent);
  }
  .map {
    position: relative;
    height: clamp(240px, 21vw, 302px);
  }
  .map img.alternate {
    object-position: 23% center;
  }
  .map small {
    position: absolute;
    bottom: 10px;
    right: 10px;
    background: #141517de;
    color: white;
    padding: 3px 7px;
    border-radius: 4px;
    font-size: 12px;
  }
  .address {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: clamp(15px, 1.3vw, 21px) clamp(16px, 1.6vw, 24px);
    font-size: clamp(16px, 1.13vw, 19px);
    line-height: 1.35;
    font-weight: 600;
  }
  .address:focus-visible {
    outline-offset: -4px;
  }
  .address small {
    margin-top: 4px;
    font-weight: 400;
  }
  .directions {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border-radius: 6px;
    padding: 11px 14px;
    background: #ffffff10;
    font-size: 0.86em;
    font-weight: 500;
  }
  @media (hover: hover) {
    .places a:hover,
    .address:hover,
    .choose button:hover,
    .river button.action:hover {
      color: white;
      background: #ffffff0b;
    }
    .mail:hover,
    .numbers a:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
    .action:hover {
      background: #be0711;
    }
    .pager button:hover::after {
      background: #fff;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    picture {
      transition: opacity 450ms ease;
    }
    a,
    button,
    button::after {
      transition:
        background-color 200ms,
        color 200ms;
    }
  }
  @media (max-width: 1080px) {
    .direct .ways {
      gap: 16px;
    }
    .direct .mail {
      padding-left: 2vw;
    }
    .direct .symbol {
      width: 38px;
      height: 38px;
    }
    .map-layout {
      grid-template-columns: 1fr 1fr;
      column-gap: 4vw;
    }
    .action {
      font-size: 15px;
      padding-inline: 16px;
      gap: 8px;
    }
    .numbers div {
      column-gap: 12px;
    }
    .numbers a {
      font-size: 1.06em;
    }
  }
  @media (max-width: 360px) {
    .address {
      padding-inline: 12px;
      gap: 6px;
      font-size: 15px;
    }
    .directions {
      padding-inline: 9px;
      gap: 5px;
    }
  }
  @media (max-width: 800px) {
    .facades {
      width: 100%;
      background: #141517;
    }
    .river {
      padding-block: 52px 40px;
    }
    .facades,
    .details,
    .map-layout {
      grid-template-columns: 1fr;
    }
    .photos {
      min-height: clamp(202px, 59vw, 380px);
      padding: 30px var(--pad) 10px;
    }
    .photos h2 {
      font-size: clamp(25px, 7.7vw, 52px);
    }
    p {
      font-size: 10px;
      margin-bottom: 13px;
      gap: 9px;
      letter-spacing: 0.1em;
    }
    .pager {
      margin-top: 4px;
    }
    .dock {
      padding: 22px 0 42px;
      width: var(--site-frame, 90%);
      margin-inline: auto;
    }
    .dock .ways {
      order: -1;
      border: 0;
      border-bottom: 1px solid var(--rule);
      padding: 0 0 28px;
    }
    .ways .action {
      width: 100%;
    }
    .ways .numbers div {
      column-gap: 14px;
    }
    .direct h2 {
      font-size: clamp(36px, 10vw, 62px);
    }
    .direct .ways {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
      gap: 18px;
    }
    .direct .mail {
      padding: 0;
      border: 0;
      min-height: 44px;
    }
    .direct .numbers a {
      font-size: 22px;
    }
    .direct .actions {
      margin-top: 8px;
    }
    .vista {
      padding-block: 58px 32px;
    }
    .details {
      gap: 34px;
    }
    .map-layout {
      row-gap: 22px;
    }
    .branch {
      grid-area: auto;
    }
    .choose button {
      min-height: 52px;
      font-size: 14px;
      gap: 6px;
    }
    .river > img,
    .river::after {
      height: clamp(365px, 100vw, 670px);
    }
    .river::after {
      background:
        linear-gradient(0deg, #111316, transparent 80%),
        linear-gradient(90deg, #0c1015be, transparent);
    }
    .river h2 {
      font-size: clamp(31px, 9.1vw, 54px);
    }
    .map {
      height: clamp(250px, 73vw, 330px);
    }
    .river .actions {
      gap: 8px;
    }
    .river .action {
      padding-inline: 7px;
      font-size: 14px;
      flex: 1 0 auto;
      width: auto;
    }
    .river .ways {
      gap: 0;
    }
    .river .schedule {
      padding-top: 22px;
    }
    li {
      font-size: 14px;
    }
    li > span:first-child {
      max-width: 42%;
    }
  }
  @media (max-width: 370px) {
    .river .actions {
      flex-direction: column;
    }
    .river .action {
      width: 100%;
    }
    .numbers div {
      display: grid;
    }
    .numbers a {
      font-size: 18px;
    }
    .mail {
      font-size: 14px;
    }
  }
</style>
