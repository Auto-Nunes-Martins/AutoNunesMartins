<script lang="ts">
  import {
    Route,
    SlidersHorizontal,
    CarFront,
    ClipboardList,
    Camera,
    ArrowLeftRight,
    History,
    Gauge,
    Wrench,
    FileText,
    KeyRound,
    MessagesSquare,
    Wallet,
    CalendarDays,
    Headphones,
    MessageCircle,
  } from 'lucide-svelte';
  import type { ServiceSlug } from './services';
  import type { Guide } from './guides';
  import ServiceExample from './ServiceExample.svelte';

  let {
    slug,
    guide,
    contact,
  }: {
    slug: ServiceSlug;
    guide: Guide;
    contact: (message: string, opener: HTMLButtonElement) => void;
  } = $props();

  // Keep the content server-rendered and the SVG components out of the load payload.
  const marks = {
    'consultoria-automovel': [Route, SlidersHorizontal, CarFront],
    retoma: [ClipboardList, Camera, ArrowLeftRight],
    'revisao-e-preparacao': [History, Gauge, Wrench],
    garantia: [FileText, KeyRound, MessagesSquare],
    financiamento: [CarFront, Wallet, CalendarDays],
    'assistencia-pos-venda': [Headphones, FileText, MessageCircle],
  } satisfies Record<ServiceSlug, [typeof Route, typeof Route, typeof Route]>;
</script>

<div id="guia" class="guide-frame details">
  <section aria-labelledby="process-title">
    <h2 id="process-title">{guide.heading}<span>.</span></h2>
    <ul class="points">
      {#each guide.details as [title, text], index}
        {@const Icon = marks[slug][index]!}
        <li>
          <Icon strokeWidth={1.5} size={27} aria-hidden="true" />
          <div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        </li>
      {/each}
    </ul>
  </section>
  <ServiceExample {slug} {contact} />
</div>

<style>
  .details {
    display: grid;
    grid-template-columns: minmax(0, 1.02fr) minmax(0, 1fr);
    gap: clamp(44px, 6vw, 98px);
    align-items: center;
    padding-block: clamp(56px, 5.25vw, 92px);
    --copy-color: color-mix(in srgb, var(--text) 42%, var(--muted));
    --copy-size: clamp(16px, 1.17vw, 18px);
  }
  h2 {
    margin: 0 0 clamp(28px, 2.4vw, 40px);
    font-size: var(--site-section-size);
    letter-spacing: var(--site-heading-track);
    font-weight: var(--site-heading-weight);
    line-height: var(--site-heading-leading);
    text-wrap: balance;
  }
  h2 span {
    color: var(--red);
  }
  .points {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space);
    --space: clamp(24px, 2.1vw, 36px);
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: 28px 1fr;
    column-gap: clamp(16px, 1.4vw, 24px);
  }
  li:not(:last-child)::after {
    content: '';
    position: absolute;
    inset: 37px auto calc(10px - var(--space)) 13px;
    width: 1px;
    background: var(--line);
  }
  li :global(svg) {
    color: var(--text);
    margin-top: 1px;
  }
  h3 {
    font-size: clamp(19px, 1.52vw, 24px);
    font-weight: 525;
    line-height: 1.28;
    letter-spacing: -0.032em;
    margin: 0 0 7px;
  }
  p {
    margin: 0;
    color: var(--copy-color);
    max-width: 55ch;
    font-size: var(--copy-size);
    line-height: 1.55;
    letter-spacing: -0.013em;
    text-wrap: pretty;
  }
  @media (min-width: 821px) {
    .details > section { padding-right: 1vw; }
  }
  @media (max-width: 980px) {
    .details {
      gap: 5vw;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
    li {
      column-gap: 13px;
    }
  }
  @media (max-width: 820px) {
    .details {
      grid-template-columns: 1fr;
      gap: 40px;
      padding-block: 38px 44px;
    }
    p {
      max-width: 60ch;
    }
    h2 {
      font-size: clamp(28px, 6.6vw, 36px);
      margin-bottom: 26px;
    }
  }
  @media (max-width: 600px) {
    .details {
      gap: 27px;
      padding-block: 32px 36px;
    }
    .points {
      --space: 23px;
    }
    li {
      grid-template-columns: 23px 1fr;
      column-gap: 14px;
    }
    li :global(svg) {
      width: 23px;
      height: 23px;
    }
    li:not(:last-child)::after {
      top: 32px;
      left: 11px;
    }
    h3 {
      margin-bottom: 5px;
      font-size: 18px;
    }
  }
</style>
