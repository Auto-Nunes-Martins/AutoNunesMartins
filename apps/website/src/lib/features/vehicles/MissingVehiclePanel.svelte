<script lang="ts">
  import { ArrowUpRight, RotateCcw } from 'lucide-svelte';
  import { roadScenes } from '../home/roadScenes';
  let { heading, message, status = 404, retry }: {
    heading: string;
    message: string;
    status?: number;
    retry?: string;
  } = $props();
  const scene = roadScenes.hero[0]!;
</script>

<section class="missing-vehicle">
  <picture>
    <source type="image/avif" srcset={scene.avifDesktop} />
    <img alt="" src={scene.src} width={scene.width} height={scene.height} />
  </picture>
  <div class="missing-copy">
    <p class="eyebrow">Erro {status}</p>
    <h1>{heading}</h1>
    <p class="message">{message}</p>
    <div class="actions">
      {#if retry}
        <a class="explore" href={retry} data-sveltekit-reload>Tentar novamente <RotateCcw size={17} aria-hidden="true" /></a>
      {/if}
      {#if retry !== '/viaturas'}
        <a class:home={!!retry} class:explore={!retry} href="/viaturas">
          Explorar viaturas <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      {/if}
      <a class="home" href="/">Página inicial</a>
    </div>
  </div>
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
  img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 45% 58%; }
  h1, p { margin: 0; }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 10px;
    font: var(--site-eyebrow);
    text-transform: uppercase;
    margin-bottom: 16px;
    letter-spacing: .1em;
    color: var(--muted);
  }
  .eyebrow::before { content: ''; width: 24px; height: 2px; background: var(--red); }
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
    letter-spacing: -.02em;
    text-decoration: none;
  }
  .actions .explore { padding: 10px 14px; background: var(--red); color: #fff; border-radius: 6px; }
  .actions a:focus-visible { outline: 2px solid var(--red); outline-offset: 4px; }
  @media (hover: hover) {
    .explore:hover { background: #c00512; }
    .home:hover { text-decoration: underline; text-underline-offset: 4px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .explore { transition: background-color 200ms ease; }
  }
  @media (min-width: 801px) {
    .missing-vehicle { grid-template-columns: minmax(0, .93fr) minmax(0, 1fr); }
    picture { order: 2; aspect-ratio: 1.45; }
    .missing-vehicle .missing-copy h1 { font-size: clamp(38px, 4vw, 62px); }
  }
</style>
