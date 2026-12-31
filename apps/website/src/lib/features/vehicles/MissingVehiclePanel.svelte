<script lang="ts">
  import { ArrowUpRight, RotateCcw } from 'lucide-svelte';
  import { roadScenes } from '../home/roadScenes';
  import NotFoundGauge from './NotFoundGauge.svelte';
  let {
    heading,
    message,
    status = 404,
    retry,
  }: {
    heading: string;
    message: string;
    status?: number;
    retry?: string;
  } = $props();
</script>

<section class="missing-vehicle" class:missing-page={status === 404}>
  {#if status !== 404}
    {@const scene = roadScenes.hero[0]!}
    <picture>
      <source type="image/avif" srcset={scene.avifDesktop} />
      <img alt="" src={scene.src} width={scene.width} height={scene.height} />
    </picture>
  {/if}
  <div class="missing-copy">
    <p class="eyebrow">Erro {status}</p>
    <h1>{heading}</h1>
    <p class="message">{message}</p>
    <div class="actions">
      {#if retry}
        <a class="explore" href={retry} data-sveltekit-reload
          >Tentar novamente <RotateCcw size={17} aria-hidden="true" /></a
        >
      {/if}
      {#if retry !== '/viaturas'}
        <a class:home={!!retry} class:explore={!retry} href="/viaturas">
          Explorar viaturas <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      {/if}
      <a class="home" href="/">Página inicial</a>
    </div>
  </div>
  {#if status === 404}
    <NotFoundGauge />
  {/if}
</section>

<style>
  .missing-vehicle {
    display: grid;
    gap: clamp(24px, 4vw, 64px);
    align-items: center;
  }
  picture {
    display: block;
    aspect-ratio: 2.5;
    overflow: hidden;
    border-radius: 6px;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 45% 58%;
  }
  h1,
  p {
    margin: 0;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 10px;
    font: var(--site-eyebrow);
    text-transform: uppercase;
    margin-bottom: 16px;
    letter-spacing: 0.1em;
    color: var(--muted);
  }
  .eyebrow::before {
    content: '';
    width: 24px;
    height: 2px;
    background: var(--red);
  }
  .missing-vehicle .missing-copy h1 {
    margin: 0;
    font-size: clamp(31px, 6.8vw, 58px);
    text-wrap: balance;
  }
  .message {
    max-width: 46ch;
    margin-top: 16px;
    color: var(--muted);
    font-size: clamp(15px, 1.25vw, 18px);
    line-height: 1.58;
    text-wrap: pretty;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px clamp(15px, 2vw, 30px);
    margin-top: 22px;
  }
  .actions a {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 46px;
    color: var(--text);
    font: 520 14px/1.3 var(--site-font);
    letter-spacing: -0.02em;
    text-decoration: none;
  }
  .actions .explore {
    padding: 10px 14px;
    background: var(--red);
    color: #fff;
    border-radius: 6px;
  }
  .actions a:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }
  @media (hover: hover) {
    .explore:hover {
      background: #c00512;
    }
    .home:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .explore {
      transition: background-color 200ms ease;
    }
  }
  @media (min-width: 801px) {
    .missing-vehicle {
      grid-template-columns: minmax(0, 0.93fr) minmax(0, 1fr);
    }
    picture {
      order: 2;
      aspect-ratio: 1.45;
    }
    .missing-vehicle .missing-copy h1 {
      font-size: clamp(38px, 4vw, 62px);
    }
  }
  .missing-page {
    gap: clamp(36px, 8svh, 80px);
    text-align: center;
  }
  .missing-vehicle.missing-page .missing-copy h1 {
    margin-inline: auto;
    font-size: clamp(32px, 9.2vw, 52px);
  }
  .missing-page .message {
    max-width: 42ch;
    margin: 20px auto 0;
    letter-spacing: var(--site-copy-track);
    text-wrap: balance;
  }
  .missing-page .actions {
    margin-top: 28px;
    justify-content: center;
    gap: 8px 24px;
  }
  .missing-page .explore {
    min-height: 48px;
    padding-inline: 18px;
    gap: 14px;
  }
  @media (max-width: 800px) {
    .missing-page .eyebrow {
      justify-content: center;
    }
    .missing-page .eyebrow::after {
      content: '';
      width: 24px;
      height: 2px;
      background: var(--red);
    }
  }
  @media (max-width: 800px) and (max-height: 700px) {
    .missing-page {
      align-self: start;
    }
    .missing-page .eyebrow {
      margin-bottom: 12px;
    }
    .missing-page .message,
    .missing-page .actions {
      margin-top: 12px;
    }
  }
  /* Keep the recovery links above the cookie notice on short phones. */
  @media (max-width: 800px) and (max-height: 620px) {
    .missing-page {
      row-gap: 36px;
    }
    .missing-page .missing-copy {
      display: flex;
      flex-direction: column;
    }
    .missing-page .eyebrow {
      margin-bottom: 8px;
    }
    .missing-page .message {
      order: 1;
      margin-top: 16px;
    }
  }
  @media (max-width: 360px) {
    .missing-page .actions {
      column-gap: 16px;
    }
    .missing-page .explore {
      gap: 8px;
      padding-inline: 14px;
    }
  }
  @media (min-width: 801px) {
    .missing-page {
      column-gap: var(--site-space-grid);
      text-align: left;
    }
    .missing-page .eyebrow {
      margin-bottom: 22px;
    }
    .missing-vehicle.missing-page .missing-copy h1 {
      margin-inline: 0;
      font-size: clamp(38px, 4.5vw, 70px);
    }
    .missing-page .message {
      margin: 24px 0 0;
    }
    .missing-page .actions {
      margin-top: 32px;
      justify-content: flex-start;
      column-gap: 30px;
    }
  }
</style>
