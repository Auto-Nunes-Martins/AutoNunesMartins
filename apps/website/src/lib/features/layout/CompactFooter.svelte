<script lang="ts">
  import { publicLegalLinks, complaintsPortal } from '$lib/publicLegal';
  import { logoDark, logoDarkSrcset } from '$lib/localAssets';
  import { ArrowUpRight } from 'lucide-svelte';
  import { standContact } from '../contact/standContact';
  import FooterSocials from './FooterSocials.svelte';

  let {
    compact = false,
    showMaps = false,
    onContact,
  }: {
    compact?: boolean;
    showMaps?: boolean;
    onContact?: (event: MouseEvent) => void;
  } = $props();
</script>

<footer id="atalhos" class="compact-footer" class:condensed={compact}>
  <div class="inner">
    {#if onContact && !showMaps}
      <div class="invitation-wrap">
        <button class="invitation" onclick={onContact}>
          <span>Vamos<br /><span>conversar.</span></span>
          <ArrowUpRight aria-hidden="true" />
        </button>
      </div>
    {/if}
    <div class="top">
      <a class="brand" href="/" aria-label="Auto Nunes Martins — início">
        <img
          src={logoDark}
          srcset={logoDarkSrcset}
          sizes="132px"
          alt={standContact.name}
          width="180"
          height="80"
          loading="lazy"
        />
      </a>
      <nav aria-label="Navegação do rodapé">
        <a href="/viaturas">Viaturas</a>
        <a href="/quem-somos">Quem somos</a>
        <a href="/contactos">Contactos e horários <ArrowUpRight size={14} aria-hidden="true" /></a>
      </nav>
    </div>
    <div class="baseline">
      <p>
        © {new Date().getFullYear()}
        {standContact.name}
        {#if showMaps}
          <a class="source" href="https://www.openstreetmap.org/copyright"
            target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
        {/if}
        {#if standContact.isDemo}<span id="compact-footer-demo" class:sr-only={compact}
            >Demonstração · Dados fictícios</span
          >{/if}
      </p>
      <nav class="legal-links" aria-label="Informação legal e direitos">
        {#each publicLegalLinks as item}<a href={item.href}>{item.label}</a>{/each}
        <a href="/politica-de-privacidade#consentimento">Preferências de cookies</a>
        <a
          class="complaints-link"
          href={complaintsPortal}
          aria-label="Livro de Reclamações Eletrónico — portal oficial">Livro de Reclamações</a
        >
      </nav>
      <div class="footer-socials"><FooterSocials /></div>
    </div>
  </div>
</footer>

<style>
  .compact-footer {
    background: #101012;
    color: #f5f5f1;
  }
  .inner {
    width: var(--site-frame, 95%);
    max-width: var(--site-frame-max, 1640px);
    margin-inline: auto;
    padding-block: 32px 20px;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px 48px;
  }
  .invitation-wrap {
    padding-block: clamp(16px, 3vw, 44px) clamp(36px, 5vw, 72px);
    margin-bottom: 32px;
    border-bottom: 1px solid #ffffff24;
  }
  .invitation {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    text-align: left;
    font: inherit;
  }
  .invitation > span {
    position: relative;
    isolation: isolate;
    font-family: var(--site-font);
    font-style: normal;
    font-size: clamp(48px, 7vw, 106px);
    line-height: 1.02;
    letter-spacing: var(--site-heading-track);
    font-weight: var(--site-heading-weight);
  }
  /* Keep the content on the page grid, with both rules just behind its left edge. */
  .invitation > span::before,
  .brand::before {
    content: '';
    position: absolute;
    z-index: -1;
    pointer-events: none;
    left: calc(-1 * clamp(12px, 1.2vw, 24px));
    top: -0.06em;
    bottom: -0.06em;
    width: 2px;
    background: color-mix(in srgb, var(--red, #e30613) 72%, transparent);
    opacity: 0.92;
  }
  .invitation > span > span {
    position: relative;
    display: inline-block;
    color: #97979d;
  }
  .invitation > span > span::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: -0.1em;
    height: 2px;
    background: var(--red);
    clip-path: inset(0 100% 0 0);
    transform-origin: left;
  }
  .invitation :global(svg) {
    width: clamp(46px, 7vw, 96px);
    height: auto;
    flex-shrink: 0;
    color: var(--red);
    stroke-width: 1;
  }
  .invitation:focus-visible {
    outline: 2px solid #f5f5f1;
    outline-offset: 8px;
  }
  .invitation:focus-visible > span > span {
    color: #f5f5f1;
  }
  .invitation:focus-visible > span > span::after {
    clip-path: inset(0 0 0 0);
  }
  @media (hover: hover) {
    .invitation:hover > span > span {
      color: #f5f5f1;
    }
    .invitation:hover > span > span::after {
      clip-path: inset(0 0 0 0);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .invitation > span > span {
      transition: color 240ms ease;
    }
    .invitation > span > span::after {
      transition: clip-path 240ms ease;
    }
    .invitation :global(svg) {
      transition: transform 300ms ease;
    }
    .invitation:hover :global(svg) {
      transform: translate(5px, -5px);
    }
  }
  .brand {
    position: relative;
    isolation: isolate;
    flex-shrink: 0;
  }
  .brand img {
    display: block;
    width: 132px;
    height: auto;
    /* The artwork starts 33px into the 360px asset. Align its visible edge
       with the invitation while keeping the footer grid and red rule fixed. */
    transform: translateX(-9.166667%);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 28px;
  }
  nav a {
    letter-spacing: var(--site-copy-track);
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font-size: var(--site-label-size);
  }
  .baseline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 24px;
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid #ffffff24;
    color: #a6a6ae;
    font-size: var(--site-caption-size);
    line-height: 1.6;
  }
  p {
    margin: 0;
  }
  p span {
    display: inline-block;
    margin-left: 16px;
  }
  .baseline a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  .baseline .source { display: none; margin-left: 10px; white-space: nowrap; }
  @media (min-width: 801px) and (pointer: fine), (min-width: 1024px) {
    .baseline .source { display: inline; }
  }
  .legal-links a {
    font-size: var(--site-caption-size);
  }
  .legal-links .complaints-link {
    font-weight: 600;
    color: #f5f5f1;
  }
  .legal-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 20px;
  }
  .footer-socials {
    margin-left: auto;
    flex-shrink: 0;
  }
  a:focus-visible {
    outline: 2px solid #f5f5f1;
    outline-offset: 5px;
  }
  @media (hover: hover) {
    a:hover {
      color: #fff;
      text-decoration: underline;
      text-decoration-color: var(--red);
      text-underline-offset: 6px;
    }
  }
  /* Homepage density is opt-in; other pages keep their existing proportions. */
  .condensed .inner {
    padding-block: 24px 16px;
  }
  .condensed .invitation-wrap {
    padding-block: clamp(12px, 1.5vw, 24px) clamp(24px, 3vw, 40px);
    margin-bottom: 20px;
  }
  .condensed .invitation > span {
    font-size: clamp(42px, 4.8vw, 76px);
  }
  .condensed .invitation :global(svg) {
    width: clamp(40px, 5vw, 72px);
  }
  .condensed .baseline {
    margin-top: 16px;
    padding-top: 12px;
  }
  .condensed .top {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
  }
  .condensed nav {
    justify-self: end;
  }
  .baseline .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
  @media (max-width: 700px) {
    .invitation-wrap {
      padding-block: 16px 36px;
      margin-bottom: 28px;
    }
    .invitation {
      gap: 16px;
    }
    .invitation > span {
      font-size: clamp(42px, 10vw, 64px);
    }
    .invitation :global(svg) {
      width: 40px;
    }
    .inner {
      width: 90%;
      padding-block: 28px 16px;
    }
    /* The three navigation links set the height of both brand rows. */
    .inner {
      display: grid;
      grid-template-columns: minmax(132px, auto) minmax(0, 1fr);
      column-gap: clamp(12px, 5vw, 36px);
    }
    .inner > .top,
    .baseline {
      display: contents;
    }
    .invitation-wrap, .baseline > p, .legal-links {
      grid-column: 1 / -1;
    }
    .invitation-wrap { grid-row: 1; }
    .brand {
      grid-area: 2 / 1;
      align-self: end;
      justify-self: start;
    }
    .top > nav {
      grid-area: 2 / 2 / span 2;
      flex-direction: column;
      align-items: flex-start;
      justify-self: end;
      max-width: 100%;
    }
    .footer-socials {
      grid-area: 3 / 1;
      align-self: start;
      justify-self: start;
      margin: 4px 0 0 -9px;
    }
    .footer-socials :global(.socials) { gap: 0; }
    .footer-socials :global(.socials > *) { width: 44px; }
    .baseline > p {
      border-top: 1px solid #ffffff24;
      padding-top: 16px;
      margin-top: 20px;
    }
    nav {
      gap: 4px 22px;
    }
    p span {
      display: block;
      margin-left: 0;
    }
    .condensed .inner {
      padding-block: 20px 12px;
    }
    .condensed .invitation-wrap {
      padding-block: 8px 24px;
      margin-bottom: 20px;
    }
    .condensed .invitation > span {
      font-size: clamp(38px, 9vw, 54px);
    }
    .condensed .invitation :global(svg) {
      width: 36px;
    }
    .condensed .brand {
      padding-top: 8px;
    }
    .condensed .brand img {
      width: clamp(108px, 26vw, 120px);
    }
    .condensed nav {
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      min-width: 0;
    }
    .condensed nav a {
      white-space: nowrap;
    }
    .condensed .baseline > p {
      margin-top: 12px;
      padding-top: 12px;
    }
    .baseline .legal-links {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(3, auto);
      grid-auto-flow: column;
      column-gap: 16px;
      row-gap: 0;
      padding-block: 4px;
      width: 100%;
    }
    .baseline .legal-links a {
      min-width: 0;
      min-height: 36px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
  @media (max-width: 380px) {
    .condensed nav a {
      white-space: normal;
    }
    .condensed nav a :global(svg) {
      flex-shrink: 0;
    }
  }
</style>
