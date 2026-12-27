<script lang="ts">
  import { servicePath, services, type ServiceSlug } from './services';
  import { serviceImages } from './serviceImages';

  const sizes = '(max-width: 580px) 45vw, (max-width: 895px) 30vw, (min-width: 1700px) 298px, 18vw';
  const purpose: Record<ServiceSlug, string> = {
    'consultoria-automovel': 'Comparar modelos',
    retoma: 'Calcular a diferença',
    'revisao-e-preparacao': 'Preparar a entrega',
    garantia: 'Ver a cobertura',
    financiamento: 'Ler uma proposta',
    'assistencia-pos-venda': 'Pedir assistência',
  };

  let { current, related }: { current: ServiceSlug; related: ServiceSlug[] } = $props();

  // Keep the most useful next destinations first, with a direct route to every other service.
  const items = $derived.by(() => {
    const priority = (slug: ServiceSlug) => {
      const index = related.indexOf(slug);
      return index < 0 ? related.length : index;
    };
    return services
      .filter((service) => service.slug !== current)
      .sort((a, b) => priority(a.slug) - priority(b.slug));
  });
</script>

<nav id="outros-servicos" class="guide-frame" tabindex="-1" aria-labelledby="related-heading">
  <div class="directory-title">
    <h2 id="related-heading"><span>Explore</span> outros serviços<span>.</span></h2>
    <svg
      class="roof"
      viewBox="0 0 550 138"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M-21 101C57 72 102 83 165 51C230 19 265 15 350 45Q387 58 423 62C310 53 302 15 185 50Q237 23 299 25C173 1 152 77 -21 101Z"
      />
      <path
        opacity=".6"
        d="M-4 114C79 74 144 62 221 76C338 97 400 74 563 109C439 58 422 83 302 63C204 47 127 48 -4 114Z"
      />
    </svg>
  </div>
  <div class="gallery">
    {#each items as item, index (item.slug)}
      {@const { image, focus } = serviceImages[item.slug]}
      {@const photoSize =
        index === 0
          ? '(max-width: 580px) 90vw, (max-width: 895px) 45vw, ' + sizes
          : index === 1
            ? '(max-width: 895px) 45vw, ' + sizes
            : sizes}
      <a
        class="portal"
        href={servicePath(item.slug)}
        aria-label={item.title}
        aria-describedby={'purpose-' + item.slug}
        tabindex="0"
      >
        <picture style:--focus={focus}>
          <source type="image/avif" srcset={image.avifDesktop} sizes={photoSize} />
          <img
            alt=""
            loading="lazy"
            decoding="async"
            fetchpriority="low"
            src={image.src}
            srcset={image.desktop}
            sizes={photoSize}
            width={image.width}
            height={image.height}
          />
        </picture>
        <span class="caption">
          <span class="name">{item.slug === 'revisao-e-preparacao' ? 'Revisão' : item.short}</span>
          <span class="purpose" id={'purpose-' + item.slug}>{purpose[item.slug]}</span>
        </span>
      </a>
    {/each}
  </div>
</nav>

<style>
  nav {
    --guide-frame: min(92%, 1560px);
    display: block;
    padding-block: clamp(24px, 2.4vw, 39px) clamp(52px, 5vw, 82px);
    color: var(--text);
  }
  .directory-title {
    display: flex;
    align-items: center;
    gap: clamp(20px, 2.6vw, 45px);
    margin-bottom: clamp(20px, 1.8vw, 30px);
  }
  .directory-title::after {
    content: '';
    order: 1;
    flex: 1;
    height: 1px;
    background: var(--line);
  }
  .roof {
    order: 2;
    width: clamp(92px, 10.5vw, 158px);
    color: var(--red);
  }
  h2 {
    margin: 0;
    font-size: clamp(29px, 2.85vw, 44px);
    font-weight: 500;
    line-height: 1.08;
    letter-spacing: -0.052em;
    text-wrap: balance;
  }
  h2 span:first-child {
    color: var(--muted);
  }
  h2 span:last-child {
    color: var(--red);
  }
  nav:focus-visible {
    outline: none;
  }
  nav:focus-visible h2 {
    text-decoration: underline;
    text-decoration-color: var(--red);
    text-underline-offset: 0.2em;
    text-decoration-thickness: 2px;
  }
  .gallery {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: clamp(12px, 1.15vw, 18px);
  }
  .portal {
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: flex-end;
    min-width: 0;
    min-height: clamp(148px, 14.5vw, 224px);
    overflow: hidden;
    padding: 48px clamp(13px, 1.34vw, 21px) clamp(13px, 1.28vw, 20px);
    border-radius: 6px;
    color: #fff;
    background: #101113;
  }
  picture,
  picture::after,
  img {
    position: absolute;
    inset: 0;
  }
  picture {
    z-index: -1;
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-position: var(--focus);
    object-fit: cover;
    opacity: 0.88;
  }
  picture::after {
    content: '';
    background: linear-gradient(
      180deg,
      transparent 12%,
      #04050721 33%,
      #06080ba3 63%,
      #060709f2 100%
    );
  }
  .caption {
    min-width: 0;
    display: grid;
    gap: 5px;
  }
  .name {
    font-weight: 550;
    font-size: clamp(17px, 1.5vw, 23px);
    letter-spacing: -0.038em;
    line-height: 1.15;
  }
  .purpose {
    color: #ffffffc7;
    font-size: clamp(13px, 1vw, 15px);
    line-height: 1.3;
    letter-spacing: -0.01em;
  }
  .portal::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 3px;
    background: var(--red);
    opacity: 0;
  }
  .portal:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 3px;
  }
  .portal:is(:focus-visible, :active)::after {
    opacity: 1;
  }
  @media (hover: hover) {
    .portal:hover::after,
    .portal:hover img {
      opacity: 1;
    }
    .portal:hover .purpose {
      color: white;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .portal::after {
      transition: opacity 200ms;
    }
    .purpose {
      transition: color 200ms;
    }
    img {
      transform-origin: var(--focus);
      transition: opacity 300ms, transform 480ms cubic-bezier(0.2, 0.65, 0.3, 1);
    }
    @media (hover: hover) {
      .portal:hover img {
        transform: scale(1.035);
      }
    }
  }
  @media (min-width: 581px) and (max-width: 895px) {
    .gallery {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
    .portal {
      grid-column: span 2;
      min-height: clamp(146px, 22.5vw, 190px);
    }
    .portal:nth-child(-n + 2) {
      grid-column: span 3;
    }
  }
  @media (max-width: 580px) {
    nav {
      padding-block: 18px 42px;
    }
    .directory-title {
      gap: 10px;
      justify-content: space-between;
    }
    .directory-title::after {
      display: none;
    }
    .roof {
      width: 23%;
      max-width: 102px;
      flex: none;
    }
    h2 {
      font-size: 28px;
      text-wrap: wrap;
    }
    h2 span:first-child {
      display: block;
    }
    .gallery {
      gap: 10px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .portal {
      min-height: clamp(124px, 34vw, 166px);
      padding: 46px 12px 12px;
    }
    .portal:first-child {
      grid-column: 1 / -1;
      min-height: clamp(139px, 38vw, 176px);
      padding: 20px 16px;
    }
    .portal:first-child picture::after {
      background: linear-gradient(60deg, #030405f5 0%, #04060891 42%, #0001 74%);
    }
    .portal:first-child .name {
      font-size: 21px;
    }
    .caption {
      gap: 3px;
    }
  }
  @media (max-width: 370px), (min-width: 896px) and (max-width: 940px) {
    .portal {
      padding-inline: 10px;
    }
    .purpose {
      font-size: 12px;
    }
    .name {
      font-size: 15px;
    }
  }
</style>
