<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { descriptionPreviewHtml } from '@anm/types/richDescription';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { framingStyle } from '@anm/types';
  import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
  import Button from '$lib/components/common/Button.svelte';
  import {
    ArrowLeft,
    ArrowRight,
    ArrowUpRight,
    Calendar,
    Fuel,
    Gauge,
    Star,
    Tag,
  } from 'lucide-svelte';
  import type { DashboardHighlight } from '$lib/server/dashboard';
  import { formatEUR, formatInt, formatKm } from '$lib/utils/format';
  import type { Snippet } from 'svelte';
  let {
    highlights,
    stockCount,
    salesThisMonth,
    revenueYtd,
    metrics,
    canManage = false,
  }: {
    highlights: DashboardHighlight[];
    stockCount?: number;
    salesThisMonth?: number;
    revenueYtd?: string | null;
    metrics?: Snippet;
    canManage?: boolean;
  } = $props();
  let index = $state(0);
  let failedImages = $state<Record<string, boolean>>({});
  const current = $derived(highlights[index] ?? highlights[0]);
  const vehicle = $derived(current?.vehicle);
  const preview = $derived(descriptionPreviewHtml(vehicle?.description));
  const fuelLabels: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido Plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };
  $effect(() => {
    if (index >= highlights.length) index = 0;
  });
  function move(direction: number) {
    if (highlights.length) index = (index + direction + highlights.length) % highlights.length;
  }
  function compactEUR(value: string) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return Math.abs(n) >= 1_000_000
      ? `€${(n / 1_000_000).toFixed(1)}M`
      : Math.abs(n) >= 1_000
        ? `€${Math.round(n / 1_000)}k`
        : formatEUR(value);
  }
</script>

<section class="hero-block" class:without-highlight={!current} aria-label="Destaques da homepage" aria-roledescription={current ? 'carrossel' : undefined}>
  <div class="hero-copy">
    <p class="eyebrow"><span></span>Montra · Site público</p>
    {#if current && vehicle}
      <h2>{vehicle.brand}<br /><span>{vehicle.model}</span></h2>
      <div class="description">{@html preview || 'Viatura em destaque na homepage.'}</div>
      <div class="specs">
        <div>
          <span class="spec-icon"><Calendar size={17} aria-hidden="true" /></span>
          <span><strong>{vehicle.year}</strong><small>Ano</small></span>
        </div>
        <div>
          <span class="spec-icon"><Gauge size={17} aria-hidden="true" /></span>
          <span><strong>{formatKm(vehicle.mileage)}</strong><small>Quilometragem</small></span>
        </div>
        <div>
          <span class="spec-icon"><Tag size={17} aria-hidden="true" /></span>
          <span>
            <strong>{vehicle.price ? formatEUR(vehicle.price) : 'Sob consulta'}</strong>
            <small>Preço anunciado</small>
          </span>
        </div>
        <div>
          <span class="spec-icon"><Fuel size={17} aria-hidden="true" /></span>
          <span>
            <strong>{fuelLabels[vehicle.fuel] ?? vehicle.fuel}</strong>
            <small>{vehicle.availability === 'RESERVED' ? 'Reservada' : 'Disponível'}</small>
          </span>
        </div>
      </div>
      <div class="links">
        <Button href={crmPath(`/viaturas/${current.id}`)}>
          Ver ficha completa <ArrowRight size={15} aria-hidden="true" />
        </Button>
        {#if canManage}<Button variant="outline" href={crmPath('/site/destaques')}>Gerir destaques</Button>{/if}
        {#if vehicle.slug}
          <a
            class="public-view-link"
            href={publicVehicleUrl(PUBLIC_WEBSITE_URL, vehicle.slug)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="public-view-text">Ver ficha pública</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        {/if}
      </div>
    {:else}
      <h2>Sem <span>destaques</span></h2>
      {#if canManage}<p class="description">
        Escolha as viaturas e fotografias em «Site público». A mesma seleção aparece aqui e na
        homepage.
      </p>
      <div class="links">
        <Button href={crmPath('/site/destaques')}>
          Escolher destaques <ArrowRight size={15} aria-hidden="true" />
        </Button>
      </div>{/if}
    {/if}
  </div>
  <div class="hero-photo">
    {#if highlights.length}
      {#each highlights as entry, slide (entry.id)}
        {@const image = entry.vehicle.photos[entry.photoIndex]}
        {@const framing = entry.vehicle.galleryFraming?.[entry.photoIndex] ?? undefined}
        {#if image}<img
            src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, image, 1600)}
            srcset={[320, 800, 1600, 2560]
              .map(
                (width) => `${publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, image, width)} ${width}w`,
              )
              .join(', ')}
            sizes="(max-width:1050px) 100vw, 800px"
            alt={`${entry.vehicle.brand} ${entry.vehicle.model}`}
            class:is-active={slide === index}
            style={framingStyle(framing)}
            use:dashboardPhotoFraming={{ framing, active: slide === index }}
            aria-hidden={slide !== index}
            onerror={() => (failedImages[entry.id] = true)}
            onload={() => (failedImages[entry.id] = false)}
          />{/if}
      {/each}
    {:else}<div class="empty-photo">
        <Star size={52} /><span>A sua montra começa aqui</span>
      </div>{/if}
    <div class="photo-shade"></div>
    {#if current && vehicle && vehicle.photos[current.photoIndex] && !failedImages[current.id]}
      <a
        class="photo-link"
        href={crmPath(`/viaturas/${current.id}`)}
        aria-label={`Abrir ficha de ${vehicle.brand} ${vehicle.model}`}
      ></a>
    {/if}
    {#if current && failedImages[current.id]}<div class="empty-photo">
        <Star size={42} /><span>Fotografia indisponível</span>
      </div>{/if}
    <div class="photo-top">
      <div class="stats">
        {#if metrics}{@render metrics()}{/if}
        {#if stockCount !== undefined}<span
            ><strong>{formatInt(stockCount)}</strong><small>Em stock</small></span
          >{/if}
        {#if salesThisMonth !== undefined}<span
            ><strong>{formatInt(salesThisMonth)}</strong><small>Vendas · Mês</small></span
          >{/if}
        {#if revenueYtd}<span
            ><strong>{compactEUR(revenueYtd)}</strong><small>Faturação YTD</small></span
          >{/if}
      </div>
    </div>
    {#if current && vehicle}<div class="photo-bottom">
        <span
          class="registration-plate"
          aria-label={current.licensePlate
            ? `Matrícula ${current.licensePlate}`
            : 'Matrícula não registada'}
        >
          <span class="plate-country" aria-hidden="true"
            ><span class="eu-stars"></span><span>P</span></span
          >
          <span class="plate-number" class:unregistered={!current.licensePlate}
            >{current.licensePlate ?? 'POR REGISTAR'}</span
          >
        </span>
        <div class="carousel-controls">
          <button
            type="button"
            aria-label="Destaque anterior"
            disabled={highlights.length < 2}
            onclick={() => move(-1)}><ArrowLeft size={18} /></button
          ><span
            >{String(index + 1).padStart(2, '0')}<small>
              / {String(highlights.length).padStart(2, '0')}</small
            ></span
          ><button
            type="button"
            aria-label="Destaque seguinte"
            disabled={highlights.length < 2}
            onclick={() => move(1)}><ArrowRight size={18} /></button
          >
        </div>
      </div>{/if}
  </div>
  <p class="sr-only" aria-live="polite" aria-atomic="true">
    {#if vehicle}Destaque {index + 1} de {highlights.length}: {vehicle.brand} {vehicle.model}{/if}
  </p>
</section>

<style>
  .hero-block {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    overflow: hidden;
    background: var(--color-bg-1);
    position: relative;
  }
  .hero-block.without-highlight {
    grid-template-columns: minmax(0, 1fr);
  }
  .without-highlight .hero-photo { display: none; }
  .without-highlight h2 { font-size: clamp(24px, 3vw, 36px); }
  .hero-copy {
    padding: 32px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    container-type: inline-size;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: var(--font-mono);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.2em;
    color: var(--color-red);
    margin-bottom: 18px;
  }
  .eyebrow span {
    width: 20px;
    height: 1px;
    background: currentColor;
  }
  h2 {
    font-family: var(--font-display);
    font-size: clamp(30px, 3.3vw, 52px);
    font-style: italic;
    font-weight: 900;
    text-transform: uppercase;
    line-height: 0.96;
    letter-spacing: -0.025em;
    overflow-wrap: anywhere;
  }
  h2 > span {
    color: var(--color-red);
  }
  .description {
    font-size: 14px;
    line-height: 1.6;
    color: var(--color-text-muted);
    margin: 14px 0 20px;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    max-height: 4.8em;
  }
  .description :global(*) {
    color: inherit;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
  }
  .description :global(p) {
    margin: 0;
  }
  .description :global(strong) {
    font-weight: 600;
  }
  .description :global(em) {
    font-style: italic;
  }
  .description :global(ul),
  .description :global(ol) {
    margin: 0;
    padding-left: 1.2em;
  }
  .description :global(ul) {
    list-style: disc;
  }
  .description :global(ol) {
    list-style: decimal;
  }
  .specs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 13px 10px;
    margin: auto 0 0;
  }
  .specs > div {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }
  .specs > div > span:last-child {
    min-width: 0;
  }
  .spec-icon {
    display: grid;
    flex: 0 0 32px;
    height: 32px;
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-control, var(--color-bg-0));
    color: var(--color-red);
  }
  .specs strong {
    display: block;
    overflow-wrap: anywhere;
    font: 650 16px/1.3 var(--font-sans);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
  }
  @container (max-width: 265px) {
    .specs {
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
    }
  }
  small {
    display: block;
    font-size: 11px;
    line-height: 1.5;
    color: var(--color-text-muted);
    margin-top: 2px;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
  }
  .public-view-text {
    position: relative;
    text-decoration: none;
    text-underline-offset: 4px;
  }
  .public-view-text::after {
    content: '';
    position: absolute;
    left: 0;
    bottom: 0;
    width: 0;
    height: 1px;
    background: currentColor;
    transition: width 420ms ease;
  }
  .public-view-link:is(:hover, :focus-visible) .public-view-text::after {
    width: 100%;
  }
  .hero-photo {
    position: relative;
    width: 100%;
    overflow: hidden;
    align-self: stretch;
    aspect-ratio: 1.5;
    max-height: 570px;
    background: var(--color-bg-2);
    isolation: isolate;
  }
  .hero-photo > img {
    position: absolute;
    width: 100%;
    height: 100%;
    inset: 0;
    right: auto;
    bottom: auto;
    object-fit: contain;
    object-position: var(--photo-desktop, 50% 50%);
    opacity: 0;
    transition: opacity 180ms ease;
  }
  /* Empty CSS content is decorative. The active image action supplies its exact currentSrc. */
  .hero-photo:global([data-dashboard-fit='safe'])::before {
    content: '';
    position: absolute;
    inset: -16px;
    pointer-events: none;
    background-image: var(--dashboard-backdrop);
    background-position: var(--dashboard-backdrop-position, center);
    background-size: cover;
    filter: blur(12px) brightness(0.55);
  }
  .hero-photo > img.is-active {
    opacity: 1;
  }
  @media (max-width: 700px) {
    .hero-photo {
      aspect-ratio: 1.3;
      max-height: 400px;
    }
    .hero-photo > img {
      object-position: var(--photo-mobile, 50% 50%);
    }
  }
  .photo-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #0008, transparent 32%, transparent 65%, #0009);
    pointer-events: none;
  }
  .photo-link {
    position: absolute;
    inset: 0;
  }
  .photo-link:focus-visible {
    outline: 3px solid var(--color-red);
    outline-offset: -3px;
  }
  .photo-top,
  .photo-bottom {
    position: absolute;
    left: 24px;
    right: 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    color: white;
    pointer-events: none;
  }
  .photo-top {
    top: 24px;
    align-items: flex-start;
    justify-content: flex-end;
  }
  .stats {
    display: flex;
    gap: 22px;
    text-align: right;
  }
  .stats :global(strong) {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 21px;
    color: white;
  }
  .stats :global(small) {
    display: block;
    line-height: 1.5;
    margin-top: 3px;
    color: #fffb;
    text-transform: uppercase;
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.12em;
  }
  .photo-bottom {
    bottom: 24px;
  }
  .registration-plate {
    display: inline-flex;
    align-items: stretch;
    overflow: hidden;
    background: #f5f5f0;
    border: 2px solid #252527;
    border-radius: 5px;
    box-shadow:
      0 2px 5px #0004,
      inset 0 0 0 1px white;
    flex-shrink: 0;
  }
  .plate-country {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    width: 23px;
    padding: 4px 0;
    background: #003399;
    color: white;
    font: 700 10px/1 sans-serif;
  }
  .eu-stars {
    width: 10px;
    height: 10px;
    border: 2px dotted #ffdc32;
    border-radius: 50%;
  }
  .plate-number {
    display: flex;
    align-items: center;
    padding: 6px 12px;
    font-family: var(--font-mono);
    font-size: 18px;
    line-height: 1;
    font-weight: 800;
    letter-spacing: 0.07em;
    color: #151517;
    white-space: nowrap;
  }
  .plate-number.unregistered {
    font-size: 10px;
    letter-spacing: 0.08em;
  }
  .carousel-controls {
    display: flex;
    align-items: center;
    gap: 14px;
    background: #0007;
    border: 1px solid #fff3;
    border-radius: var(--radius-btn);
    padding: 4px;
    pointer-events: auto;
  }
  .carousel-controls button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    cursor: pointer;
    border-radius: var(--radius-btn);
  }
  .carousel-controls button:hover {
    background: #fff2;
  }
  .carousel-controls button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .carousel-controls > span {
    font-family: var(--font-mono);
    font-size: 12px;
    white-space: nowrap;
  }
  .carousel-controls small {
    display: inline;
    color: #fff9;
    font-size: 10px;
  }
  .empty-photo {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    color: var(--color-text-faint);
    background: var(--color-bg-2);
    font-size: 13px;
  }
  :is(button, a):focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  @media (max-width: 1200px) {
    .hero-copy {
      padding: 24px;
    }
  }
  @media (max-width: 1050px) {
    .hero-block {
      grid-template-columns: minmax(0, 1fr);
    }
    .description {
      max-width: 600px;
    }
  }
  @media (max-width: 480px) {
    .hero-copy {
      padding: 20px;
    }
    .photo-top,
    .photo-bottom {
      left: 16px;
      right: 16px;
    }
    .stats {
      gap: 16px;
    }
    .plate-number {
      font-size: 16px;
      padding-inline: 9px;
    }
    .carousel-controls {
      gap: 7px;
    }
    .carousel-controls button {
      width: 34px;
      height: 36px;
    }
    .specs {
      gap: 16px 10px;
    }
    .specs strong {
      font-size: 15px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .hero-photo > img {
      transition: none;
    }
  }

  .public-view-link {
    display: inline-flex;
    align-self: center;
    align-items: center;
    min-height: 44px;
    padding-block: 0;
    gap: 8px;
    color: var(--color-text-muted);
    font-weight: 550;
  }
  .public-view-link:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .public-view-link:focus-visible :global(svg) {
    transform: translate(3px, -3px);
  }
  @media (hover: hover) {
    .public-view-link:hover :global(svg) {
      transform: translate(3px, -3px);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .public-view-link :global(svg) {
      transition:
        transform 220ms ease,
        color 300ms ease;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .public-view-link :global(svg),
    .public-view-link:is(:hover, :focus-visible) :global(svg) {
      transition: none;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .public-view-text::after {
      transition: none;
    }
  }
  .public-view-link :global(svg) {
    position: relative;
    top: -1px;
  }
</style>
