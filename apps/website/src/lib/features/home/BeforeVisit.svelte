<script lang="ts">
  import { ArrowDown, ArrowUpRight, Plus } from 'lucide-svelte';
  import { servicePath } from '../services/services';
</script>

<section class="preparation" id="sobre" aria-labelledby="before-visit">
  <div id="proximo-passo">
    <div class="invitation">
      <h2 id="before-visit">Antes da visita<span>.</span></h2>
      <div class="directions">
        <a href="/contactos#moradas">Ver os dois stands <ArrowUpRight size={17} aria-hidden="true" /></a>
        <a href="#contactos-details">Consultar horário <ArrowDown size={16} aria-hidden="true" /></a>
      </div>
    </div>
    <div class="visit-topics">
      <details>
        <summary>Em que stand está o carro?<Plus aria-hidden="true" /></summary>
        <p>
          Antes de sair de casa, envie-nos o anúncio ou diga-nos a marca e o modelo.
          Confirmamos em qual dos dois stands de Castelo Branco pode ver a viatura.
          <a href="#contactos">Falar connosco</a>
        </p>
      </details>
      <details>
        <summary>Como comparo dois modelos?<Plus aria-hidden="true" /></summary>
        <p>
          No catálogo, escolha «Comparar» nas duas viaturas e abra a comparação no menu.
          Pode ver lado a lado o preço, os quilómetros e o equipamento.
          <a href="/viaturas">Ver viaturas</a>
        </p>
      </details>
      <details>
        <summary>O que levo para a retoma?<Plus aria-hidden="true" /></summary>
        <p>
          Traga o carro e, se os tiver, os registos de manutenção. Para adiantar a avaliação,
          pode enviar-nos a marca, o modelo, o ano, os quilómetros e algumas fotografias.
          <a href={servicePath('retoma')}>Como avaliamos o seu carro</a>
        </p>
      </details>
    </div>
  </div>
</section>

<style>
  .preparation, #proximo-passo { scroll-margin-top: calc(var(--nav-visible-height, 80px) + 24px); }
  #proximo-passo {
    width: min(var(--site-frame), var(--site-frame-max));
    margin-inline: auto;
    padding-block: clamp(52px, 5.2vw, 88px);
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
    gap: clamp(36px, 5vw, 88px);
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
  .directions {
    display: flex;
    flex-wrap: wrap;
    margin-top: 15px;
    gap: 0 clamp(16px, 2vw, 30px);
  }
  a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    color: var(--text);
    text-decoration: none;
    font: var(--site-heading-weight) 15px/1.35 var(--site-font);
    letter-spacing: -.025em;
  }
  a:focus-visible, summary:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  .visit-topics { border-top: 1px solid var(--line); }
  details { border-bottom: 1px solid var(--line); }
  summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    list-style: none;
    cursor: pointer;
    min-height: 58px;
    padding: clamp(16px, 1.5vw, 25px) 0;
    font: 500 clamp(18px, 1.48vw, 23px)/1.35 var(--site-font);
    letter-spacing: -.033em;
    text-wrap: balance;
  }
  summary::-webkit-details-marker { display: none; }
  summary :global(svg) { flex-shrink: 0; width: 21px; height: 21px; stroke-width: 1.65; }
  details[open] summary :global(svg) { transform: rotate(45deg); color: var(--red); }
  p {
    margin: 0;
    padding: 0 32px 13px 0;
    max-width: 65ch;
    color: color-mix(in srgb, var(--text) 80%, var(--bg));
    font: 400 var(--site-type-reading)/1.58 var(--site-font);
    letter-spacing: var(--site-copy-track);
    text-wrap: pretty;
  }
  p a {
    display: flex;
    width: fit-content;
    text-decoration: underline;
    text-decoration-color: var(--line);
    text-underline-offset: .25em;
    margin-top: 3px;
  }
  @media (hover: hover) {
    summary:hover :global(svg) { color: var(--red); }
    p a:hover { text-decoration-color: var(--red); }
  }
  @media (prefers-reduced-motion: no-preference) {
    summary :global(svg) { transition: transform 300ms cubic-bezier(.22,.1,.25,1), color 140ms; }
    a :global(svg) { transition: transform 280ms ease; }
    a:is(:hover, :focus-visible) :global(svg) { transform: translate(2px,-2px); }
    a[href="#contactos-details"]:is(:hover, :focus-visible) :global(svg) { transform: translateY(3px); }
    @supports (interpolate-size: allow-keywords) and selector(details::details-content) {
      details { interpolate-size: allow-keywords; }
      details::details-content {
        overflow: clip;
        height: 0;
        opacity: 0;
        transition: height 320ms cubic-bezier(.22,.1,.25,1), opacity 240ms ease,
          content-visibility 320ms allow-discrete;
      }
      details[open]::details-content { height: auto; opacity: 1; }
      details:global([data-resuming])::details-content,
      details:global([data-resuming]) summary :global(svg) { transition: none; }
    }
  }
  @media (max-width: 920px) {
    #proximo-passo { grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 28px; }
    .directions { gap: 0 16px; }
    a { font-size: 14px; gap: 4px; }
  }
  @media (max-width: 760px) {
    #proximo-passo { grid-template-columns: minmax(0, 1fr); padding-block: 42px 44px; gap: 16px; }
    h2 { font-size: clamp(26px, 7.6vw, 36px); }
    .directions { margin-top: 6px; gap: 0 5vw; }
    summary { font-size: clamp(16px, 4.3vw, 18px); gap: 8px; }
    p { padding-right: 12px; }
  }
  @media (max-width: 359px) {
    .directions { gap: 0 12px; }
    a { font-size: 13px; gap: 3px; }
  }
</style>
