<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';
  import { servicePath } from '../services/services';

  // A closing answer is still painted. The native toggle event can arrive
  // after the next Tab, so sync focusability as soon as the open attribute changes.
  function syncAnswers(list: HTMLElement) {
    const observer = new MutationObserver(changes => {
      for (const { target } of changes) {
        if (!(target instanceof HTMLDetailsElement)) continue;
        // Older engines lack exclusive native details groups.
        if (target.open && !('name' in HTMLDetailsElement.prototype)) {
          for (const other of list.querySelectorAll<HTMLDetailsElement>('details[open]')) {
            if (other !== target) other.open = false;
          }
        }
        const answer = target.querySelector<HTMLElement>('.answer');
        if (answer) answer.inert = !target.open;
      }
    });
    observer.observe(list, { subtree: true, attributeFilter: ['open'] });
    return { destroy: () => observer.disconnect() };
  }
</script>

{#snippet chevron()}
  <svg class="chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m5 9 7 7 7-7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
{/snippet}

<section class="preparation" id="sobre" aria-labelledby="before-visit">
  <div id="proximo-passo">
    <h2 id="before-visit">Antes da visita<span>.</span></h2>
    <div class="visit-topics" use:syncAnswers>
      <details name="before-visit">
        <summary>Em que stand está o carro?{@render chevron()}</summary>
        <div class="answer">
          <p>
            Envie-nos o anúncio ou diga-nos a marca e o modelo. Confirmamos em qual dos dois
            stands de Castelo Branco pode ver a viatura.
            <a href="#contactos">Falar connosco <ArrowUpRight size={16} aria-hidden="true" /></a>
          </p>
        </div>
      </details>
      <details name="before-visit">
        <summary>Como comparo dois modelos?{@render chevron()}</summary>
        <div class="answer">
          <p>
            No catálogo, escolha «Comparar» nas duas viaturas. Abra «Comparar» no menu para
            ver lado a lado o preço, os quilómetros e o equipamento.
            <a href="/viaturas">Ver viaturas <ArrowUpRight size={16} aria-hidden="true" /></a>
          </p>
        </div>
      </details>
      <details name="before-visit">
        <summary>O que levo para a retoma?{@render chevron()}</summary>
        <div class="answer">
          <p>
            Traga o carro e os registos de manutenção, se os tiver. Para adiantar a avaliação,
            pode enviar-nos a marca, o modelo, o ano, os quilómetros e algumas fotografias.
            <a href={servicePath('retoma')}>Como avaliamos o seu carro <ArrowUpRight size={16} aria-hidden="true" /></a>
          </p>
        </div>
      </details>
    </div>
  </div>
</section>

<style>
  .preparation, #proximo-passo { scroll-margin-top: calc(var(--nav-visible-height, 80px) + 24px); }
  #proximo-passo {
    width: min(var(--site-frame), var(--site-frame-max));
    margin-inline: auto;
    padding-block: clamp(48px, 5vw, 82px) clamp(56px, 6vw, 98px);
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
    gap: clamp(32px, 5vw, 88px);
    align-items: start;
  }
  :global(.reviews) + .preparation #proximo-passo { padding-top: clamp(36px, 3.8vw, 62px); }
  h2 {
    margin: 0;
    font: var(--site-heading-weight) clamp(32px, 3.35vw, 54px)/1.08 var(--site-font);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
  }
  h2 span, a :global(svg) { color: var(--red); }
  .visit-topics { border-top: 1px solid var(--line); }
  details {
    position: relative;
    border-bottom: 1px solid var(--line);
    scroll-margin-top: calc(var(--nav-visible-height, 80px) + 14px);
  }
  summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    list-style: none;
    cursor: pointer;
    min-height: 60px;
    padding: clamp(18px, 1.6vw, 26px) 0;
    font: 500 clamp(18px, 1.46vw, 23px)/1.32 var(--site-font);
    letter-spacing: -.033em;
    text-wrap: balance;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  summary::-webkit-details-marker { display: none; }
  .chevron { width: 21px; height: 21px; flex: none; color: var(--muted); }
  details[open] .chevron { transform: rotate(180deg); color: var(--red); }
  details[open] path { stroke-width: 1.75; }
  .answer { min-height: 0; overflow: hidden; }
  p {
    margin: 0;
    padding: 0 32px 13px 0;
    max-width: 62ch;
    color: color-mix(in srgb, var(--text) 80%, var(--bg));
    font: 400 var(--site-type-reading, 16px)/1.55 var(--site-font);
    letter-spacing: var(--site-copy-track);
    text-wrap: pretty;
  }
  a {
    display: flex;
    width: fit-content;
    align-items: center;
    gap: 6px;
    margin-top: 5px;
    min-height: 44px;
    color: var(--text);
    text-decoration: none;
    font: var(--site-heading-weight) 15px/1.35 var(--site-font);
    letter-spacing: -.025em;
  }
  a:focus-visible, summary:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  @media (hover: hover) {
    summary:hover .chevron { color: var(--red); }
    a:hover :global(svg) { transform: translate(2px,-2px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .chevron { transition: transform 200ms cubic-bezier(.2,.65,.3,1), color 140ms; }
    a :global(svg) { transition: transform 260ms ease; }
    @supports selector(details::details-content) {
      details::details-content {
        /* Keep the answer measurable while WebKit animates the closing row. */
        content-visibility: visible;
        visibility: hidden;
        display: grid;
        grid-template-rows: 0fr;
        opacity: 0;
        transition: grid-template-rows 210ms cubic-bezier(.22,.7,.28,1), opacity 120ms ease,
          visibility 0s 210ms;
      }
      details:not([open]) .answer { pointer-events: none; }
      details[open]::details-content {
        visibility: visible;
        grid-template-rows: 1fr;
        opacity: 1;
        transition-delay: 0ms, 12ms, 0ms;
      }
      details:global([data-resuming])::details-content,
      details:global([data-resuming]) .chevron { transition: none; }
    }
  }
  @media (max-width: 920px) {
    #proximo-passo { grid-template-columns: minmax(0, .87fr) minmax(0, 1.13fr); gap: 26px; }
    a { font-size: 14px; }
  }
  @media (max-width: 760px) {
    #proximo-passo { grid-template-columns: minmax(0, 1fr); padding-block: 42px var(--phone-gap, 64px); gap: 28px; }
    h2 { font-size: clamp(26px, 7.6vw, 36px); }
    summary { font-size: clamp(16px, 4.45vw, 18px); gap: 8px; }
    .chevron { width: 19px; height: 19px; }
    p { padding-right: 10px; }
  }
</style>
