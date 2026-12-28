<script lang="ts">
  import { page } from '$app/state';
  import { ArrowUpRight, Clock3, Phone, Mail } from 'lucide-svelte';
  import ContactSymbol from '$lib/features/contact/ContactSymbol.svelte';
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
  const stands = [
    {
      address: stand.additionalAddress,
      map: stand.additionalAddress
        ? 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(stand.additionalAddress.replace(/\n/g, ', '))
        : null,
      photo: facade1,
      alt: standSocialImage.imageAlt,
    },
    {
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
        <div class="pair info">
          <section aria-labelledby="direct-heading">
            <h2 id="direct-heading">
              <ContactSymbol icon={Phone} />Contactos diretos<span>.</span>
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
              <ContactSymbol icon={Clock3} />Horário de atendimento<span>.</span>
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
          <h2 id="addresses-heading" class="guide-title">Onde estamos<span>.</span></h2>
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
  .info h2 :global(.symbol) {
    margin-right: 14px;
  }
  .info h2 > span,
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
    padding-block: var(--guide-space);
  }
  .addresses {
    margin-top: clamp(30px, 3.2vw, 52px);
  }
  .location {
    container-type: inline-size;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-radius: 7px;
    background: #101113;
    color: #fff;
    overflow: hidden;
    isolation: isolate;
  }
  .location:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }
  picture {
    grid-area: 1 / 1;
    width: 100%;
    aspect-ratio: 1.5;
    min-height: calc(50cqw + 110px);
    overflow: hidden;
    position: relative;
  }
  picture img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 70%;
  }
  .where {
    display: grid;
    grid-area: 1 / 1;
    align-self: end;
    position: relative;
    isolation: isolate;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: clamp(8px, 3cqw, 20px);
    padding: clamp(15px, 3.6cqw, 24px) clamp(14px, 4.5cqw, 28px);
  }
  .where::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: -85% 0 0;
    background: linear-gradient(
      transparent,
      rgb(8 9 12 / 25%) 25%,
      rgb(8 9 12 / 76%) 55%,
      rgb(8 9 12 / 96%)
    );
  }
  .where h3 {
    color: #fff;
    font-size: clamp(17px, 5.2cqw, 28px);
    font-weight: 500;
    line-height: 1.2;
    letter-spacing: -0.045em;
    text-wrap: balance;
  }
  .where p {
    color: #e1e2e4;
    margin-top: 5px;
    font-size: clamp(13px, 3.9cqw, 16px);
    line-height: 1.4;
    letter-spacing: -0.015em;
  }
  .map-link {
    display: inline-flex;
    align-items: center;
    letter-spacing: -0.016em;
    color: #fff;
    background: #0c0d0f55;
    border: 1px solid #ffffff70;
    border-radius: 5px;
    padding-inline: clamp(9px, 3cqw, 16px);
    min-height: 44px;
    font-weight: 600;
    font-size: clamp(14px, 3.8cqw, 16px);
    gap: clamp(5px, 1.8cqw, 10px);
  }
  @container (max-width: 325px) {
    .where {
      gap: 7px;
      padding-inline: 12px;
    }
    .where h3 {
      font-size: 16px;
    }
    .map-link {
      padding-inline: 7px;
      font-size: 13px;
    }
    .map-link :global(svg) {
      width: 16px;
    }
  }
  .location:is(:hover, :focus-visible) .map-link {
    border-color: var(--red);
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
    .info h2 {
      font-size: 23px;
    }
    dl div {
      font-size: 15px;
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
