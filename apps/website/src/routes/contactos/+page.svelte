<script lang="ts">
  import { page } from '$app/state';
  import { ArrowUpRight, Clock3, Phone, Mail, Copy, Check } from 'lucide-svelte';
  import Faq from '$lib/features/ui/Faq.svelte';
  import { contactQuestions } from '$lib/features/ui/pageQuestions';
  import ContactSymbol from '$lib/features/contact/ContactSymbol.svelte';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import JsonLd from '$lib/components/JsonLd.svelte';
  import { standStructuredData } from '$lib/features/contact/standStructuredData';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import { standContact as stand } from '$lib/features/contact/standContact';
  import { facade1, facade2 } from '$lib/localPhotos';
  import { standSocialImage } from '$lib/socialImages';
  import { whatsappUrl } from '$lib/whatsappContact';
  import GuideCover from '$lib/features/services/GuideCover.svelte';
  import '$lib/features/services/guide.css';

  const title = 'Contactos e horários — Auto Nunes Martins';
  const description =
    'Consulte os telefones, o email e os horários da Auto Nunes Martins. Veja como chegar aos dois stands em Castelo Branco.';
  const canonical = $derived(new URL('/contactos', page.url.origin).href);
  const whatsapp = whatsappUrl(stand.whatsapp);
  let copyFeedback = $state<{ address: string; success: boolean } | null>(null);
  async function copyAddress(address: string, button: HTMLButtonElement) {
    try {
      await navigator.clipboard.writeText(address.replaceAll('\n', ', '));
      copyFeedback = { address, success: true };
    } catch {
      // Keep the address ready for the browser's own Copy command if clipboard access is denied.
      const text = button.closest('article')?.querySelector('.address-text');
      const selection = window.getSelection();
      if (text && selection) {
        const range = document.createRange();
        range.selectNodeContents(text);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      copyFeedback = { address, success: false };
    }
  }
  $effect(() => {
    if (!copyFeedback) return;
    const timeout = setTimeout(() => (copyFeedback = null), 3800);
    return () => clearTimeout(timeout);
  });
  const stands = [
    {
      id: 'montalvao',
      address: stand.additionalAddress,
      map: stand.additionalAddress
        ? 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(stand.additionalAddress.replace(/\n/g, ', '))
        : null,
      photo: facade1,
      alt: standSocialImage.imageAlt,
    },
    {
      id: 'hermano',
      address: stand.address,
      map: stand.directionsUrl,
      photo: facade2,
      alt: 'Fachada envidraçada da Auto Nunes Martins na Rua Dr. Hermano',
    },
  ];
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={canonical} />
</svelte:head>
<JsonLd data={standStructuredData(stand, stands, canonical)} />
<SocialMetadata {title} {description} {canonical} {...standSocialImage} />

<SitePage guide>
  {#snippet routeContent({ contact })}
    <main class="contact-page anm-guide" id="contactos">
      <GuideCover
        scene="contactos"
        title="Contactos e horários"
        lead="Ligue-nos, escreva-nos ou visite um dos nossos dois espaços."
        action="Enviar mensagem"
        {whatsapp}
        message="Resposta em 24 horas."
        onAction={(opener) => contact(undefined, opener)}
      />
      <div class="guide-frame">
        <div class="pair info" id="contactos-details">
          <section aria-labelledby="direct-heading">
            <h2 id="direct-heading">
              <ContactSymbol icon={Phone} /><span>Contactos diretos<span>.</span></span>
            </h2>
            <div class="numbers">
              {#each [stand.phone, stand.additionalPhone] as number}
                {#if number}
                  <a href={`tel:${number.international}`}
                    >{number.display}<ArrowUpRight size={22} aria-hidden="true" /></a
                  >
                {/if}
              {/each}
            </div>
            {#if stand.email}
              <a class="email" href={`mailto:${stand.email}`}
                ><Mail size={18} aria-hidden="true" />{stand.email}</a
              >
            {/if}
          </section>
          <section aria-labelledby="schedule-heading">
            <h2 id="schedule-heading">
              <ContactSymbol icon={Clock3} /><span>Horário de atendimento<span>.</span></span>
            </h2>
            <dl>
              {#each stand.hours as slot}
                <div>
                  <dt>{slot.days}</dt>
                  <dd>{slot.time}</dd>
                </div>
              {/each}
            </dl>
          </section>
        </div>
        <section class="places" id="moradas" aria-labelledby="addresses-heading">
          <p class="guide-label">Visitar o stand</p>
          <h2 id="addresses-heading" class="guide-title">Onde estamos<span>.</span></h2>
          <div class="pair addresses">
            {#each stands as place}
              {#if place.address && place.map}
                {@const lines = place.address.split('\n')}
                {@const address = place.address}
                {@const copied = copyFeedback?.address === address && copyFeedback.success}
                <article id={place.id}>
                  <a class="location" href={place.map} target="_blank" rel="noopener noreferrer">
                  <picture>
                    <source
                      type="image/avif"
                      srcset={place.photo.avifSrcset}
                      sizes="(max-width: 760px) 90vw, (max-width: 1540px) 46vw, 680px"
                    />
                    <img
                      src={place.photo.src}
                      srcset={place.photo.srcset}
                      sizes="(max-width: 760px) 90vw, (max-width: 1540px) 46vw, 680px"
                      width="1024"
                      height="768"
                      alt={place.alt}
                      decoding="async"
                      loading="lazy"
                    />
                  </picture>
                  <div class="where">
                    <div class="address-text">
                      <h3>{lines[0]}</h3>
                      <p>{lines[1]}</p>
                    </div>
                    <span class="map-link"
                      >Ver mapa <ArrowUpRight size={21} aria-hidden="true" /></span
                    >
                  </div>
                  </a>
                  <button type="button" class="copy" aria-label={'Copiar morada do stand da ' + lines[0]}
                    title="Copiar morada" onclick={(event) => copyAddress(address, event.currentTarget)}>
                    {#if copied}<Check size={18} aria-hidden="true" />{:else}<Copy size={17} aria-hidden="true" />{/if}
                  </button>
                  <span class="copy-status" role="status">{#if copyFeedback?.address === address}{copied ? 'Morada copiada' : 'Use a opção Copiar do seu navegador.'}{/if}</span>
                  <div class="visit-options">
                    <button type="button" aria-haspopup="dialog" aria-label={'Pedir visita ao stand da ' + lines[0]}
                      onclick={(event) => contact('Gostava de combinar uma visita ao stand da ' + lines[0] + '.', event.currentTarget, 'Marcar uma visita')}>
                      Pedir visita <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              {/if}
            {/each}
          </div>
        </section>
      </div>
      <Faq questions={contactQuestions} />
    </main>
  {/snippet}
</SitePage>

<style>
  #moradas, #contactos-details, .addresses article { scroll-margin-top: calc(var(--nav-visible-height, 76px) + 10px); }
  .contact-page :global(.directory .frame) { padding-block: clamp(42px, 4vw, 72px); }
  .copy, .visit-options button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 44px;
    border: 0;
    background: transparent;
    padding: 0;
    font: 520 14px/1.35 var(--site-font);
    letter-spacing: -.015em;
    cursor: pointer;
  }
  .copy {
    position: absolute;
    bottom: 60px;
    right: 0;
    width: 44px;
    color: var(--muted);
    border-radius: 6px;
  }
  .copy, .copy-status { display: none; }
  @media (scripting: enabled) {
    .copy { display: inline-flex; }
    .address-text { padding-right: 48px; }
    .copy-status {
      position: absolute;
      bottom: 100%;
      right: 0;
      max-width: 90%;
      font: 500 13px/1.45 var(--site-font);
      border-radius: 5px;
      background: var(--text);
      color: var(--bg);
      pointer-events: none;
    }
    .copy-status:not(:empty) { display: block; bottom: 130px; padding: 8px 12px; }
  }
  .visit-options :global(svg) { color: var(--red); }
  .copy:focus-visible { outline: 2px solid var(--red); outline-offset: -3px; }
  .visit-options button:focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(22px, 3vw, 48px);
  }
  .info {
    padding-block: clamp(32px, 3.2vw, 52px);
    gap: clamp(52px, 9vw, 162px);
    border-bottom: 1px solid var(--line);
  }
  .info h2 {
    display: flex;
    align-items: center;
    margin: 0 0 24px;
    font-size: clamp(25px, 2.2vw, 37px);
    letter-spacing: -0.04em;
    font-weight: var(--site-heading-weight);
    line-height: 1.2;
  }
  .info h2 :global(.symbol) {
    margin-right: 14px;
  }
  .info h2 > span > span,
  .email :global(svg),
  .map-link :global(svg) {
    color: var(--red);
  }
  .numbers {
    display: grid;
    justify-items: start;
  }
  .numbers a,
  .email {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    min-height: 44px;
  }
  .numbers a {
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    letter-spacing: -0.045em;
    font-size: clamp(23px, 2vw, 34px);
    line-height: 1.48;
  }
  .email {
    font-size: clamp(16px, 1.31vw, 21px);
    letter-spacing: -0.02em;
    margin-top: 12px;
  }
  .numbers :global(svg) {
    color: var(--muted);
  }
  dl,
  dd,
  h3,
  p {
    margin: 0;
  }
  dl div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    border-bottom: 1px solid var(--line);
    font-size: clamp(16px, 1.2vw, 19px);
    line-height: 1.5;
    letter-spacing: -0.02em;
    padding-block: 13px;
  }
  dl div:first-child {
    border-top: 1px solid var(--line);
  }
  dt {
    color: var(--muted);
  }
  dd {
    text-align: right;
    font-variant-numeric: tabular-nums;
    text-wrap: balance;
    font-weight: 500;
  }
  .places {
    padding-block: clamp(32px, 3.2vw, 60px) clamp(36px, 4vw, 68px);
  }
  .addresses {
    margin-top: clamp(30px, 3.2vw, 52px);
  }
  article { min-width: 0; position: relative; }
  .location {
    display: block;
    container-type: inline-size;
    color: var(--text);
  }
  .location:focus-visible { outline: 2px solid var(--red); outline-offset: 4px; }
  picture {
    display: block;
    width: 100%;
    aspect-ratio: 1.94;
    overflow: hidden;
    border-radius: 6px;
    position: relative;
  }
  picture img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 45% 64%;
  }
  .where {
    display: grid;
    gap: 12px;
    padding-block: 15px 0;
  }
  .address-text { user-select: text; }
  .where h3 {
    font: 540 clamp(21px, 5.2cqw, 30px)/1.17 var(--site-font);
    letter-spacing: -.042em;
    text-wrap: balance;
  }
  .where p { color: var(--muted); margin-top: 5px; font-size: 15px; line-height: 1.4; }
  .map-link {
    display: inline-flex;
    width: fit-content;
    align-items: center;
    color: var(--bg);
    background: var(--text);
    padding: 0 16px;
    border-radius: 6px;
    min-height: 44px;
    font: 520 14px/1.4 var(--site-font);
    gap: 12px;
  }
  .map-link :global(svg) { color: inherit; width: 18px; }
  .visit-options { position: absolute; bottom: 0; left: 152px; }
  .location:is(:hover, :focus-visible) .map-link { background: var(--red); color: #fff; }
  @media (max-width: 360px) {
    .visit-options { left: 139px; }
  }
  @media (hover: hover) {
    .copy:hover { background: color-mix(in srgb, currentColor 8%, transparent); color: var(--text); }
    .visit-options button:hover { text-decoration: underline; text-underline-offset: 5px; }
  }
  @media (hover: hover) {
    .numbers a:hover :global(svg) {
      color: var(--red);
    }
    .email:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .location:hover img {
      transform: scale(1.035);
    }
    .location:hover :global(svg),
    .numbers a:hover :global(svg) {
      transform: translate(2px, -2px);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    img {
      transition: transform 0.65s cubic-bezier(0.2, 0.7, 0.25, 1);
    }
    .map-link,
    .copy,
    a :global(svg) {
      transition:
        background-color 0.22s,
        color 0.22s,
        transform 0.22s;
    }
  }
  @media (max-width: 1050px) {
    .info {
      grid-template-columns: 0.92fr 1.15fr;
      gap: 32px;
    }
    .info h2 {
      font-size: 23px;
    }
    dl div {
      font-size: 15px;
    }
  }
  @media (max-width: 760px) {
    .contact-page :global(.directory .frame) { padding-block: clamp(68px, 22vw, 118px) 24px; }
    .pair {
      grid-template-columns: 100%;
      gap: 24px;
    }
    .info {
      padding-block: 26px;
      gap: 16px;
    }
    .info h2 {
      font-size: clamp(22px, 5.9vw, 29px);
      margin-bottom: 9px;
    }
    .numbers {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0 15px;
    }
    .numbers a {
      font-size: clamp(17px, 4.5vw, 24px);
    }
    .numbers :global(svg) {
      display: none;
    }
    .email {
      margin-top: 0;
      gap: 9px;
    }
    .addresses {
      margin-top: 18px;
    }
    dl div {
      font-size: clamp(14px, 3.8vw, 16px);
      gap: 7px;
    }
    dt {
      max-width: 39%;
    }
    dd {
      max-width: 62%;
    }
  }
  @media (max-width: 375px) {
    .numbers {
      display: grid;
    }
    .numbers a {
      font-size: 21px;
    }
    .numbers :global(svg) {
      display: block;
      width: 17px;
    }
  }
</style>
