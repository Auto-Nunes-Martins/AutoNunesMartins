<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';
  import { servicePath, services, type ServiceSlug } from './services';
  import { serviceImages } from './serviceImages';

  const sizes = '(max-width: 580px) 25vw, (max-width: 895px) 32vw, (min-width: 1700px) 290px, 19vw';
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
  <h2 id="related-heading">Outros serviços<span>.</span></h2>
  <div class="gallery">
    {#each items as item, index (item.slug)}
      {@const { image, focus } = serviceImages[item.slug]}
      {@const photoSize =
        index < 2 ? '(max-width: 580px) 25vw, (max-width: 895px) 45vw, ' + sizes : sizes}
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
        <ArrowUpRight size={17} strokeWidth={1.7} aria-hidden="true" />
      </a>
    {/each}
  </div>
</nav>

<style>
  nav {
    display: block;
    padding-block: clamp(24px, 2.4vw, 39px) clamp(52px, 5vw, 82px);
    color: var(--text);
  }
  .portal :global(svg) { display: none; }
  h2 {
    margin: 0 0 clamp(16px, 1.8vw, 28px);
    font-size: var(--site-section-size);
    font-weight: var(--site-heading-weight);
    line-height: var(--site-heading-leading);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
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
      #06080bb8 62%,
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
    color: #ffffffe8;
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
  .portal:is(:focus-visible, :global([data-press-origin='inside']))::after {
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
    h2 { font-size: 28px; }
    .gallery { grid-template-columns: minmax(0, 1fr); gap: 0; }
    .gallery .portal {
      display: grid;
      grid-template-columns: clamp(72px, 23vw, 105px) minmax(0, 1fr) 20px;
      gap: clamp(12px, 3.6vw, 20px);
      align-items: center;
      min-height: 0;
      border-top: 1px solid var(--line);
      padding: 11px 0;
      border-radius: 0;
      background: none;
      color: var(--text);
    }
    picture { position: relative; aspect-ratio: 1.45; border-radius: 4px; }
    img { opacity: 1; }
    picture::after, .portal::after { display: none; }
    .caption { gap: 3px; }
    .caption .name { font-size: 17px; }
    .portal .purpose, .portal:hover .purpose { font-size: 13px; color: var(--muted); }
    .portal :global(svg) { display: block; color: var(--muted); }
    .portal:is(:focus-visible, :hover) :global(svg) { color: var(--red); }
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
