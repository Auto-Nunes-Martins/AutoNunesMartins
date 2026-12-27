<script lang="ts">
  import { page } from '$app/state';
  import { ArrowUpRight, Clock3, Phone, Mail } from 'lucide-svelte';
  import SitePage from '$lib/features/layout/SitePage.svelte';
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
  let enhanced = $state(true);
  const stands = [
    {
      address: stand.address,
      map: stand.directionsUrl,
      photo: facade1,
      alt: standSocialImage.imageAlt,
    },
    {
      address: stand.additionalAddress,
      map: stand.additionalAddress
        ? 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(stand.additionalAddress.replace(/\n/g, ', '))
        : null,
      photo: facade2,
      alt: 'Fachada envidraçada do segundo stand da Auto Nunes Martins',
    },
  ];
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={canonical} />
</svelte:head>
<SocialMetadata {title} {description} {canonical} {...standSocialImage} />

<SitePage guide>
  {#snippet routeContent({ contact })}
    <main class="contact-page anm-guide" class:enhanced id="contactos">
      <button
        type="button"
        role="switch"
        class="compare-style"
        aria-label="Estilo Fale connosco"
        aria-checked={enhanced}
        onclick={() => (enhanced = !enhanced)}
      >
        Estilo 07
        <span aria-hidden="true">{enhanced ? 'ON' : 'OFF'}</span>
      </button>
      <GuideCover
        scene="contactos"
        title="Contactos e horários"
        lead="Ligue-nos, escreva-nos ou visite um dos nossos dois espaços."
        action="Enviar mensagem"
        {whatsapp}
        message="Resposta garantida em 24 horas."
        onAction={(opener) => contact(undefined, opener)}
      />
      <div class="guide-frame">
        <div class="pair info">
          <section aria-labelledby="direct-heading">
            <h2 id="direct-heading">
              <Phone size={25} aria-hidden="true" />Contactos diretos<span>.</span>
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
              <Clock3 size={25} aria-hidden="true" />Horário de atendimento<span>.</span>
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
        <section class="places" aria-labelledby="addresses-heading">
          <p class="guide-label">Visitar o stand</p>
          <h2 id="addresses-heading" class="guide-title">Como chegar<span>.</span></h2>
          <div class="pair addresses">
            {#each stands as place}
              {#if place.address && place.map}
                {@const lines = place.address.split('\n')}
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
                    <div>
                      <h3>{lines[0]}</h3>
                      <p>{lines[1]}</p>
                    </div>
                    <span class="map-link"
                      >Ver mapa <ArrowUpRight size={21} aria-hidden="true" /></span
                    >
                  </div>
                </a>
              {/if}
            {/each}
          </div>
        </section>
      </div>
    </main>
  {/snippet}
</SitePage>

<style>
  .contact-page {
    position: relative;
  }
  .compare-style {
    position: absolute;
    top: 14px;
    right: calc((100% - var(--guide-frame)) / 2);
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 6px 8px 6px 15px;
    border-radius: 24px;
    border: 1px solid #ffffff50;
    background: #101113eb;
    color: #fff;
    font: 600 12px/1 'ANM Inter', Arial, sans-serif;
    cursor: pointer;
  }
  .compare-style:focus-visible {
    outline: 2px solid white;
    outline-offset: 3px;
  }
  .compare-style span {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    position: relative;
    border-radius: 18px;
    width: 58px;
    height: 28px;
    padding-inline: 8px;
    box-sizing: border-box;
    background: #47484c;
    font-size: 10px;
  }
  .compare-style span::before {
    position: absolute;
    left: 4px;
    content: '';
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: white;
  }
  .enhanced .compare-style span {
    justify-content: flex-start;
    background: #df0714;
  }
  .enhanced .compare-style span::before {
    transform: translateX(30px);
  }
  .enhanced :global(.directory p.label)::before {
    width: 28px;
    height: 2px;
    border-radius: 0;
  }
  .enhanced :global(.cover-actions :is(button, .write)) {
    font-weight: 600;
  }
  .enhanced :global(.cover-actions button:not(:hover)) {
    background: #df0714;
  }
  .enhanced .info h2 :global(svg) {
    box-sizing: border-box;
    width: clamp(36px, 3.4vw, 48px);
    height: clamp(36px, 3.4vw, 48px);
    padding: clamp(8px, 0.9vw, 12px);
    border: 1px solid var(--line);
    border-radius: 50%;
    color: var(--text);
  }
  .enhanced .email :global(svg),
  .enhanced .map-link :global(svg) {
    color: var(--red);
  }
  .enhanced .map-link {
    border: 1px solid var(--line);
    border-radius: 5px;
    padding-inline: clamp(9px, 1vw, 16px);
    min-height: 44px;
    font-weight: 600;
  }
  .enhanced .location:is(:hover, :focus-visible) .map-link {
    border-color: var(--red);
  }
  @media (prefers-reduced-motion: no-preference) {
    .compare-style span,
    .compare-style span::before {
      transition: transform 160ms ease, background-color 160ms ease;
    }
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(22px, 3vw, 48px);
  }
  .info {
    padding-block: clamp(52px, 5vw, 86px);
    gap: clamp(52px, 9vw, 162px);
    border-bottom: 1px solid var(--line);
  }
  .info h2 {
    display: flex;
    align-items: center;
    margin: 0 0 24px;
    font-size: clamp(25px, 2.2vw, 37px);
    letter-spacing: -0.043em;
    font-weight: 500;
    line-height: 1.2;
  }
  .info h2 :global(svg) {
    flex: none;
    margin-right: 14px;
    color: var(--red);
    stroke-width: 1.65;
  }
  .info h2 span,
  .location :global(svg) {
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
  .numbers :global(svg),
  .email :global(svg) {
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
    padding-block: var(--guide-space);
  }
  .addresses {
    margin-top: clamp(30px, 3.2vw, 52px);
  }
  .location {
    display: block;
  }
  picture {
    display: block;
    background: var(--surface);
    aspect-ratio: 1.89;
    overflow: hidden;
    border-radius: 6px;
    position: relative;
  }
  picture img {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 56%;
  }
  .where {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: center;
    padding-top: 22px;
  }
  h3 {
    font-size: clamp(22px, 2vw, 32px);
    font-weight: 500;
    line-height: 1.2;
    letter-spacing: -0.045em;
  }
  .where p {
    font-size: clamp(15px, 1.15vw, 18px);
    color: var(--muted);
    margin-top: 6px;
  }
  .map-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    font-size: 16px;
    font-weight: 500;
    flex-shrink: 0;
    border-bottom: 1px solid var(--line);
    letter-spacing: -0.016em;
  }
  @media (hover: hover) {
    .numbers a:hover :global(svg),
    .email:hover :global(svg) {
      color: var(--red);
    }
    .email:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
    .location:hover img {
      transform: scale(1.035);
    }
    .location:hover .map-link {
      border-color: currentColor;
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
    a :global(svg) {
      transition:
        border-color 0.22s,
        color 0.22s,
        transform 0.22s;
    }
  }
  @media (max-width: 1050px) {
    .info {
      grid-template-columns: 0.92fr 1.15fr;
      gap: 32px;
    }
    .where {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
    .info h2 {
      font-size: 23px;
    }
    dl div {
      font-size: 15px;
    }
    picture {
      aspect-ratio: 1.55;
    }
  }
  @media (max-width: 760px) {
    .pair {
      grid-template-columns: 100%;
      gap: 38px;
    }
    .info {
      padding-block: 36px 0;
      border: 0;
      gap: 32px;
    }
    .info h2 {
      font-size: clamp(22px, 5.9vw, 29px);
      margin-bottom: 16px;
    }
    .info h2 :global(svg) {
      width: 21px;
      margin-right: 11px;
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
    .where {
      flex-direction: row;
      align-items: center;
      padding-top: 16px;
    }
    .where p {
      font-size: 14px;
    }
    .map-link {
      font-size: 14px;
      gap: 5px;
    }
    .addresses {
      margin-top: 23px;
    }
    dl div {
      font-size: clamp(14px, 3.8vw, 16px);
      gap: 7px;
    }
    dt {
      max-width: 39%;
    }
    dd {
      max-width: 60%;
    }
    h3 {
      font-size: clamp(19px, 5.2vw, 24px);
    }
    picture {
      aspect-ratio: 1.65;
    }
  }
  @media (max-width: 375px) {
    .where {
      flex-direction: column;
      align-items: flex-start;
    }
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
