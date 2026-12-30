<script lang="ts">
  import { dev } from '$app/environment';
  import { ArrowLeft, ArrowRight, ArrowUpRight, Star } from 'lucide-svelte';
  import { standContact } from '../contact/standContact';
  import { tick } from 'svelte';
  import hills from '$lib/assets/optimized/curvas-v2/cume.webp';
  import valley from '$lib/assets/optimized/curvas-v2/alto.webp';
  import { prefersReducedMotion } from 'svelte/motion';
  import { PUBLIC_BACKEND_URL } from '$env/static/public';
  import { reviewInitials, reviewAvatarUrl, type PublicReview } from '@anm/types';
  import { reviewExcerpt } from './reviewExcerpt';
  import { reviewExpansion } from './reviewExpansion';

  let { reviews }: { reviews: PublicReview[] | null } = $props();
  const preview = $derived(dev && reviews?.length === 0);
  const examples: PublicReview[] = dev ? ([
    ['Inês Martins', 5, 'Precisava de espaço para duas cadeiras e um carrinho de bebé. Fomos ao stand com tudo e experimentámos a bagageira com calma. Foi o que nos ajudou a decidir.'],
    ['Manuel Costa', 4.5, 'Antes de sair de Viseu pedi um vídeo do interior. Nessa tarde já tinha visto o carro ao pormenor.'],
    ['Sofia Pinto', 5, 'Entreguei o meu carro à retoma e trouxe o novo no mesmo dia. Trataram de toda a papelada.'],
    ['Miguel Neves', 4, 'Tinha duas opções em mente e muitas dúvidas. Fizemos as contas aos quilómetros que faço por semana e percebi qual me convinha mais.'],
    ['Teresa Antunes', 5, 'Foi o meu primeiro carro. Explicaram tudo com paciência.'],
    ['Rui Almeida', 4.5, 'Uns dias depois da entrega, não conseguia ligar o telemóvel ao carro. Passei no stand e ajudaram-me a configurar tudo.'],
  ] as const).map(([authorName, rating, text], index) => ({
    id: 'preview-' + index, avatarVersion: null, authorName, rating, text,
  })) : [];
  const items = $derived(preview ? examples : reviews ?? []);
  let failedAvatars = $state<string[]>([]);
  let expanded = $state<string | null>(null);
  let row = $state<HTMLDivElement>();
  let current = $state(0);
  let announced = $state(0);
  const last = $derived(items.length - 1);

  async function toggle(id: string, button: HTMLButtonElement) {
    const closing = expanded === id;
    expanded = closing ? null : id;
    await tick();
    const card = button.closest('article');
    if (closing && card && card.getBoundingClientRect().top < 90) {
      card.scrollIntoView({ block: 'start', behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
    }
  }

  // Keep the intended destination while a smooth scroll is in flight. Two quick
  // presses, or a reversal before the midpoint, should both reach the right story.
  let requested = $state<number | null>(null);
  const position = $derived(requested ?? current);
  function goTo(index: number) {
    if (!row) return;
    const target = row.children[index] as HTMLElement | undefined;
    if (!target) return;
    requested = index;
    row.scrollTo({ left: target.offsetLeft, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
  }

  function navigation(track: HTMLDivElement) {
    const section = track.closest('section')!;
    const events = new AbortController();
    const { signal } = events;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => {
      const step = (track.children[1] as HTMLElement | undefined)?.offsetLeft || track.clientWidth;
      if (step) current = Math.max(0, Math.min(last, Math.round(track.scrollLeft / step)));
    };
    // A long review may extend well past the screen. Bring the incoming
    // excerpt alongside the lines being read, then keep it there on close.
    const readingOffset = () => {
      const bounds = track.getBoundingClientRect();
      const top = Math.max(88, parseFloat(getComputedStyle(section).scrollMarginTop));
      return bounds.top < top && bounds.bottom > top ? top - section.getBoundingClientRect().top : 0;
    };
    let sliding = false;
    const settle = () => {
      clearTimeout(timer);
      measure();
      requested = null;
      announced = current;
      if (expanded && expanded !== items[current]?.id) {
        const offset = readingOffset();
        if (offset > 0) window.scrollBy({ top: -offset, behavior: 'instant' });
        expanded = null;
      }
      sliding = false;
      track.style.removeProperty('--review-offset');
    };
    const scroll = () => {
      if (expanded && !sliding) {
        sliding = true;
        track.style.setProperty('--review-offset', readingOffset() + 'px');
      }
      measure();
      clearTimeout(timer);
      // A paused finger is not the end of a gesture. Use the debounced
      // fallback only in browsers without a native scrollend.
      if (!('onscrollend' in track)) timer = setTimeout(settle, 160);
    };
    const keys = (event: KeyboardEvent) => {
      if (last < 1 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const destinations: Record<string, number> = {
        ArrowLeft: position - 1, ArrowRight: position + 1, Home: 0, End: last,
      };
      const index = destinations[event.key];
      if (index === undefined) return;
      event.preventDefault();
      if (track.contains(document.activeElement)) track.focus({ preventScroll: true });
      goTo(index);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    track.addEventListener('scroll', scroll, { passive: true, signal });
    track.addEventListener('scrollend', settle, { signal });
    section.addEventListener('keydown', keys, { signal });
    measure();
    return {
      destroy() {
        clearTimeout(timer);
        resize.disconnect();
        events.abort();
      },
    };
  }
</script>

{#if items.length}
  <section class="reviews" id="avaliacoes" aria-labelledby="reviews-heading">
    <picture class="hills" aria-hidden="true">
      <source media="(max-width: 700px)" srcset={valley} />
      <img src={hills} width="2172" height="724" alt="" loading="lazy" decoding="async" />
    </picture>
    <div class="frame">
      <div class="heading">
        <h2 id="reviews-heading"><span class="wide">O que dizem os nossos clientes</span><span class="narrow">Avaliações</span><span class="stop">.</span></h2>
        {#if last > 0}
          <div class="controls">
            <button type="button" aria-controls="reviews-track" aria-label="Avaliação anterior"
              aria-disabled={position === 0} onclick={() => goTo(position - 1)}>
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <span class="counter" aria-hidden="true">{String(current + 1).padStart(2, '0')}<span>/</span>{String(items.length).padStart(2, '0')}</span>
            <button type="button" aria-controls="reviews-track" aria-label="Avaliação seguinte"
              aria-disabled={position === last} onclick={() => goTo(position + 1)}>
              <ArrowRight size={20} aria-hidden="true" />
            </button>
            <span class="status" role="status" aria-atomic="true">
              {announced + 1} de {items.length} · {items[announced]?.authorName}
            </span>
          </div>
        {/if}
      </div>
      {#key items}
        <div class="review-window">
          <div class="review-grid" id="reviews-track" role="group" aria-labelledby="reviews-heading"
            tabindex="-1" bind:this={row} use:navigation use:reviewExpansion={expanded}>
            {#each items as review, index (review.id)}
              {@const excerpt = reviewExcerpt(review.text, 184)}
              {@const compact = reviewExcerpt(review.text, 128)}
              {@const open = expanded === review.id}
              <article data-review-card class:waiting={expanded !== null && !open} aria-label={'Avaliação ' + (index + 1) + ' de ' + items.length}>
                <div class="review-content">
                  {#snippet summary()}
                    <span class="wide">{excerpt.text}</span><span class="narrow">{compact.text}</span>
                  {/snippet}
                  <div class="review-copy">
                    <blockquote id={'review-text-' + index}>
                      {#if open || !compact.truncated}
                        {review.text}
                      {:else}
                        <span class="excerpt">{@render summary()}</span><span class="full">{review.text}</span>
                      {/if}
                    </blockquote>
                    {#if compact.truncated}
                      <button class="review-more" class:phoneOnly={!open && !excerpt.truncated} type="button"
                        tabindex={index === current ? 0 : -1}
                        aria-expanded={open} aria-controls={'review-text-' + index}
                        aria-label={(open ? 'Ver menos' : 'Ver mais') + ' da avaliação de ' + review.authorName}
                        onclick={(event) => toggle(review.id, event.currentTarget)}
                      >{open ? 'Ver menos' : 'Ver mais'}</button>
                    {/if}
                  </div>
                  <div class="review-copy review-baseline" aria-hidden="true">
                    <blockquote>{@render summary()}</blockquote>
                    {#if compact.truncated}<span class="baseline-link" class:phoneOnly={!excerpt.truncated}>Ver mais</span>{/if}
                  </div>
                </div>
                <div class="review-footer">
                  <span class="avatar" aria-hidden="true">
                    {#if review.avatarVersion && !failedAvatars.includes(review.id)}
                      <img src={reviewAvatarUrl(PUBLIC_BACKEND_URL, review)} alt="" width="44" height="44"
                        loading="lazy" onerror={() => (failedAvatars = [...failedAvatars, review.id])} />
                    {:else}
                      {reviewInitials(review.authorName)}
                    {/if}
                  </span>
                  <div class="signature">
                    <strong>{review.authorName}</strong>
                    {#if preview}
                      <span class="source">Exemplo fictício</span>
                    {:else}
                      <span class="source" title="Avaliação do Google inserida pelo stand, sem verificação automática.">Google</span>
                    {/if}
                  </div>
                  <span class="stars" role="img" aria-label={String(review.rating).replace('.', ',') + ' de 5 estrelas'}>
                    {#each [0, 1, 2, 3, 4] as n}
                      <span class="star" style:--filled={Math.min(1, Math.max(0, review.rating - n)) * 100 + '%'}>
                        <Star aria-hidden="true" fill="currentColor" strokeWidth={1} />
                        <Star aria-hidden="true" fill="currentColor" strokeWidth={1} />
                      </span>
                    {/each}
                  </span>
                </div>
              </article>
            {/each}
          </div>
        </div>
      {/key}
    </div>
  </section>
{:else if reviews === null}
  <div class="review-link">
    <p>Não foi possível carregar as avaliações.</p>
    {#if standContact.directionsUrl}
      <a href={standContact.directionsUrl} target="_blank" rel="noopener noreferrer">
        Ver no Google Maps <ArrowUpRight size={17} aria-hidden="true" />
      </a>
    {/if}
  </div>
{/if}

<style>
  .reviews {
    --star-fill: #f0bf61;
    --star-empty: #69696c;
    position: relative;
    isolation: isolate;
    color: var(--text);
    scroll-margin-top: var(--nav-visible-height, 80px);
  }
  .hills {
    position: absolute;
    z-index: -1;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    max-height: 640px;
    mask-image: linear-gradient(transparent, #0005 35%, #000b 64%, black 76%, transparent);
  }
  .hills img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 45%;
    filter: saturate(.72);
  }
  .hills::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(95deg, var(--bg) 2%, transparent 33%, var(--bg) 65%);
    opacity: .73;
  }
  :global(html[data-theme='light']) .reviews { --star-fill: #744400; --star-empty: #bdbdb7; }
  :global(html[data-theme='light']) .hills { opacity: .74; }
  :global(html[data-theme='light']) .hills::after { opacity: .88; }
  .frame, .review-link {
    width: min(var(--site-frame), var(--site-frame-max));
    margin-inline: auto;
  }
  .frame {
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
    gap: clamp(36px, 5vw, 88px);
    padding-block: clamp(68px, 6.6vw, 118px) clamp(108px, 10.1vw, 162px);
    align-items: start;
  }
  .heading { display: grid; gap: clamp(26px, 2.4vw, 40px); justify-items: start; }
  h2 {
    margin: 0;
    max-width: 13.5ch;
    font: var(--site-heading-weight) clamp(32px, 3.35vw, 54px)/1.08 var(--site-font);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
  }
  #reviews-heading { scroll-margin-top: calc(var(--nav-visible-height, 80px) + 32px); }
  .stop { color: var(--red); }
  .controls, .review-footer, .stars, .review-link, .review-link a { display: flex; align-items: center; }
  .controls { gap: 16px; }
  .controls button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    color: inherit;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, currentColor 32%, transparent);
    background: transparent;
    cursor: pointer;
  }
  .controls [aria-disabled='true'] { opacity: .44; cursor: default; }
  .counter {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font: 500 14px/1.2 var(--site-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.025em;
  }
  .counter span { opacity: .55; }
  .status { position: absolute; clip-path: inset(50%); height: 1px; width: 1px; overflow: hidden; }
  .review-window { min-width: 0; }
  .review-grid {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: clamp(32px, 6vw, 100px);
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    overscroll-behavior-x: contain;
  }
  :global(.design[data-interactive]) .review-grid { scrollbar-width: none; }
  .review-link { gap: 8px 20px; flex-wrap: wrap; padding-top: 40px; }
  .review-link p { font: 400 15px/1.45 var(--site-font); margin: 0; }
  .review-link a { min-height: 44px; gap: 6px; color: inherit; text-decoration: none; }
  .review-more, .baseline-link {
    display: inline-block;
    min-height: 36px;
    padding: 5px 0;
    border: 0;
    background: none;
    color: inherit;
    font: 500 15px/1.35 var(--site-font);
    letter-spacing: -.02em;
    text-decoration: underline;
    text-underline-offset: 4px;
    text-decoration-color: color-mix(in srgb, currentColor 44%, transparent);
    cursor: pointer;
    margin-left: .5em;
    white-space: nowrap;
  }
  article {
    flex: none;
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    scroll-snap-align: start;
    scroll-margin-top: 114px;
  }
  article.waiting > * { translate: 0 calc(var(--review-offset, 0px) - var(--review-inset, 0px)); }
  .review-content { position: relative; flex-shrink: 0; }
  .review-copy { font-size: 0; }
  blockquote {
    display: inline;
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-line;
    font: 400 clamp(22px, 1.93vw, 32px)/1.41 var(--site-font);
    letter-spacing: -.031em;
    text-wrap: pretty;
  }
  blockquote::before { content: '“'; }
  blockquote::after { content: '”'; }
  .review-baseline { position: absolute; inset: 0 0 auto; visibility: hidden; pointer-events: none; }
  .review-footer { padding-top: clamp(22px, 2vw, 36px); gap: 14px; flex-shrink: 0; }
  .signature { display: grid; gap: 3px; min-width: 0; }
  strong {
    overflow-wrap: anywhere;
    font: var(--site-heading-weight) clamp(16px, 1.18vw, 19px)/1.25 var(--site-font);
    letter-spacing: -.025em;
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: 1px solid color-mix(in srgb, currentColor 34%, transparent);
    border-radius: 50%;
    font: 500 14px/1 var(--site-font);
    letter-spacing: -.04em;
  }
  .avatar img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; }
  .source {
    font: 430 13px/1.3 var(--site-font);
    letter-spacing: -.01em;
    color: color-mix(in srgb, var(--text) 92%, var(--bg));
  }
  .stars { gap: 2px; color: var(--star-fill); margin-left: 12px; }
  .star { position: relative; display: block; width: 16px; height: 16px; }
  .star :global(svg) { display: block; width: 100%; height: 100%; color: var(--star-empty); }
  .star :global(svg:last-child) {
    position: absolute;
    inset: 0;
    color: inherit;
    clip-path: inset(0 calc(100% - var(--filled)) 0 0);
  }
  .narrow, .full { display: none; }
  @media (min-width: 761px) { .phoneOnly { display: none; } }
  @media (scripting: none) {
    .controls, .review-more, .excerpt { display: none; }
    .review-grid { display: grid; grid-template-columns: minmax(0, 1fr); overflow: visible; }
    .full { display: inline; }
  }
  :is(a, button, .review-grid):focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
  .review-more:focus-visible { outline-offset: -1px; }
  @media (hover: hover) {
    .controls [aria-disabled='false']:hover { background: var(--text); color: var(--bg); }
    .review-more:hover, .review-link a:hover { text-decoration-color: var(--red); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .controls button { transition: color 240ms, background 300ms, opacity 240ms; }
    .review-more { transition: text-decoration-color 220ms; }
    @supports (animation-timeline: view()) {
      .reviews { view-timeline-name: --reviews; }
      .hills img {
        position: relative;
        top: -15%;
        height: 130%;
        animation: panorama linear both;
        animation-timeline: --reviews;
      }
    }
  }
  @keyframes panorama {
    from { transform: translateY(-11%); }
    to { transform: translateY(11%); }
  }
  @media (max-width: 920px) {
    .frame { grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 28px; }
    .stars { margin-left: auto; }
  }
  @media (max-width: 760px) {
    .frame { grid-template-columns: minmax(0, 1fr); gap: 30px; padding-block: var(--phone-gap, 64px) 76px; }
    .heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
    .hills { mask-image: linear-gradient(transparent, #0005 23%, #0007 65%, #0009 78% 82%, #0007 87%, #0003 94%, transparent); }
    .hills::after {
      background: linear-gradient(112deg, var(--bg) 8%, transparent 76%),
        radial-gradient(ellipse 52% 28% at 68% 68%, color-mix(in srgb, var(--bg) 47%, transparent), transparent);
    }
    .hills img { object-position: center 42%; }
    .narrow { display: inline; }
    .wide { display: none; }
    .controls { gap: 10px; }
    .counter { gap: 6px; font-size: 13px; }
    .review-footer { padding-top: 20px; gap: 12px; }
    .signature { gap: 2px; }
    .avatar { width: 38px; height: 38px; font-size: 13px; }
    blockquote { font-size: clamp(19px, 5.55vw, 24px); }
    .review-more, .baseline-link { font-size: 14px; }
  }
  @media (max-width: 700px) {
    .star { width: 14px; height: 14px; }
  }
  @media (max-width: 359px) {
    .controls { gap: 4px; }
    .counter { gap: 3px; font-size: 12px; }
    .review-footer { gap: 8px; }
    strong { font-size: 15px; }
  }
</style>
