<script lang="ts">
  import { ArrowUpRight, ArrowDown, ChevronRight, MessageCircle } from 'lucide-svelte';
  import '../contact/contactAction.css';
  import { roadScenes } from '$lib/features/home/roadScenes';
  import type { ServiceImage } from './serviceImages';

  let {
    scene,
    title,
    lead,
    action,
    onAction,
    whatsapp,
    message,
  }: {
    scene: 'contactos' | ServiceImage;
    title: string;
    lead: string;
    action: string;
    onAction: (opener: HTMLButtonElement) => void;
    whatsapp?: string | null;
    message?: string;
  } = $props();

  const service = $derived(scene === 'contactos' ? null : scene);
  const image = $derived(service ? service.image : roadScenes.hero[1]!);
  const sizes = $derived(
    service ? '(max-width: 700px) 100vw, (min-width: 2000px) 1380px, 69vw' : '100vw',
  );
</script>

<section
  class="cover"
  class:directory={!service}
  class:service={!!service}
  aria-labelledby="page-title"
  style:--position={service?.focus ?? '50% 62%'}
  style:--mobile-position={service?.mobile ?? '31% 68%'}
>
  <picture>
    {#if image.avifDesktop}
      <source type="image/avif" srcset={image.avifDesktop} {sizes} />
    {/if}
    <img
      alt=""
      src={image.src}
      srcset={image.desktop}
      {sizes}
      width={image.width}
      height={image.height}
      fetchpriority="high"
    />
  </picture>
  <div class="frame">
    {#if service}
      <nav class="crumbs" aria-label="Navegação da página">
        <a href="/" tabindex="0">Início</a>
        <ChevronRight size={14} strokeWidth={1.6} aria-hidden="true" />
        <a href="/#propostas-servicos" tabindex="0">Serviços</a>
      </nav>
    {:else}
      <p class="label">Castelo Branco</p>
    {/if}
    <h1 id="page-title">{title}<span>.</span></h1>
    <p class="lead">{lead}</p>
    <div class="cover-actions">
      <button class:anm-contact-action={!service} onclick={(e) => onAction(e.currentTarget)} aria-haspopup="dialog" type="button"
        >{action} <ArrowUpRight size={20} aria-hidden="true" /></button
      >
      {#if whatsapp}
        <a class="write" href={whatsapp} target="_blank" rel="noopener noreferrer"
          ><MessageCircle size={19} aria-hidden="true" />WhatsApp</a
        >
      {:else if service}
        <a class="more" href="#outros-servicos" tabindex="0"
          >Outros serviços <ArrowDown size={18} aria-hidden="true" /></a
        >
      {/if}
    </div>
    {#if !service}
      <div class="directions">
        {#if message}<p class="reply">{message}</p>{/if}
        <a href="#moradas">Ver moradas <ArrowDown size={16} aria-hidden="true" /></a>
      </div>
    {:else if message}
      <p class="reply">{message}</p>
    {/if}
  </div>
</section>

<style>
  .cover {
    background: #0b0d0e;
    color: #fff;
    isolation: isolate;
    position: relative;
    overflow: hidden;
  }
  picture,
  .cover::after {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  picture {
    z-index: -2;
    width: 72%;
    left: auto;
    mask-image: linear-gradient(90deg, transparent 0%, black 36%);
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: var(--position);
    filter: saturate(0.76);
    display: block;
  }
  .cover::after {
    content: '';
    z-index: -1;
    background:
      linear-gradient(90deg, #090b0dce, #090b0db0 31%, #090b0d0a 70%),
      linear-gradient(to top, #080a0c8c, transparent 35%);
  }
  .frame {
    width: var(--guide-frame);
    margin: auto;
    padding-block: clamp(64px, 5.7vw, 112px);
    box-sizing: border-box;
  }
  .directory .frame {
    padding-block: clamp(58px, 5.2vw, 106px);
  }
  h1,
  p {
    margin: 0;
  }
  .label {
    font-size: 12px;
    line-height: 1.55;
    letter-spacing: 0.15em;
    font-weight: 600;
    text-transform: uppercase;
    display: flex;
    align-items: center;
    gap: 12px;
    width: fit-content;
    color: #eeefed;
  }

  p.label::before {
    content: '';
    display: block;
    width: 8px;
    height: 8px;
    background: var(--red);
    border-radius: 100%;
  }
  h1 {
    overflow-wrap: anywhere;
    font-size: clamp(50px, 5.3vw, 88px);
    font-weight: var(--site-heading-weight);
    line-height: 1.08;
    letter-spacing: var(--site-heading-track);
    max-width: 7.5em;
    text-wrap: balance;
    margin: clamp(18px, 1.5vw, 25px) 0;
  }

  .directory p.label::before {
    width: 28px;
    height: 2px;
    border-radius: 0;
  }
  .directory button,
  .directory .write {
    font-weight: 600;
  }
  .directory h1 {
    max-width: 7em;
  }
  h1 span {
    color: var(--red);
  }
  .lead {
    max-width: min(44vw, 510px);
    text-wrap: pretty;
    font-size: clamp(17px, 1.33vw, 22px);
    line-height: 1.56;
    color: #eeefed;
    letter-spacing: -0.016em;
  }
  .cover-actions {
    display: flex;
    align-items: center;
    gap: clamp(12px, 1.9vw, 32px);
    margin-top: clamp(24px, 2.4vw, 36px);
    flex-wrap: wrap;
  }
  .more {
    gap: 9px;
    box-shadow: inset 0 -1px #ffffff57;
  }
  .directory .cover-actions {
    gap: 14px;
  }
  button,
  a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 50px;
    box-sizing: border-box;
    font: inherit;
    font-weight: 500;
    font-size: 16px;
    letter-spacing: -0.015em;
    gap: 12px;
    color: #fff;
    cursor: pointer;
    text-decoration: none;
  }
  button,
  .write {
    border-radius: 5px;
    padding: 0 21px;
  }
  button {
    border: 0;
    gap: 24px;
  }
  .service button {
    background: #d90714;
  }
  .write {
    border: 1px solid #ffffff73;
  }
  :is(a, button):focus-visible {
    outline: 2px solid white;
    outline-offset: 5px;
  }
  .directions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 24px;
    margin-top: 5px;
  }
  .directions .reply { margin: 0; color: #eeeeef; }
  .directions a {
    min-height: 44px;
    gap: 6px;
    font-size: 13px;
  }
  .directions a:hover { text-decoration: underline; text-underline-offset: 4px; }
  .reply {
    font-size: 13px;
    color: #ccc;
    margin-top: 12px;
  }
  @media (hover: hover) {
    .service button:hover {
      background: #c00410;
    }
    .write:hover {
      background: #ffffff1a;
      border-color: #fff;
    }
    .more:hover {
      box-shadow: inset 0 -1px #fff;
    }
    .service button:hover :global(svg) {
      transform: rotate(45deg);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    .service button,
    a :global(svg),
    .service button :global(svg) {
      transition:
        background 0.22s,
        border-color 0.22s,
        transform 0.28s;
    }
    .more {
      transition: box-shadow 0.16s ease-out;
    }
    img {
      animation: land 1.8s cubic-bezier(0.15, 0.55, 0.3, 1);
    }
    .cover.service :is(h1, .lead) {
      animation: arrive 0.48s cubic-bezier(0.16, 0.72, 0.32, 1);
    }
    @keyframes arrive {
      from {
        opacity: 0.76;
        transform: translateY(9px);
      }
    }
    @keyframes land {
      from {
        transform: scale(1.05);
      }
      to {
        transform: scale(1);
      }
    }
  }
  @media (max-width: 1000px) {
    .cover::after {
      background: linear-gradient(90deg, #090b0dda, #090b0d9e 49%, #090b0d1a 88%);
    }
    h1 {
      font-size: clamp(46px, 6.5vw, 65px);
    }
    .lead {
      max-width: 54vw;
    }
    .directory .frame {
      padding-block: 60px;
    }
  }
  @media (max-width: 700px) {
    .cover {
      background: #0c0c0e;
    }
    picture {
      height: clamp(228px, 64vw, 350px);
      width: 100%;
      mask-image: linear-gradient(to bottom, black 32%, transparent 100%);
    }
    .cover::after {
      background: linear-gradient(180deg, #0e101103 7%, #0e10116b 37%, transparent 72%);
    }
    img {
      object-position: var(--mobile-position);
    }
    .directory .frame {
      padding-block: clamp(133px, 37vw, 195px) 36px;
    }
    .label {
      font-size: 11px;
      gap: 10px;
      letter-spacing: 0.115em;
      text-shadow: 0 1px 5px #000b;
    }
    h1 {
      font-size: clamp(37px, 11.3vw, 64px);
      max-width: 10.2em;
      margin: 10px 0 15px;
    }

    .directory h1 {
      max-width: none;
      font-size: clamp(29px, 9vw, 56px);
      margin-top: 14px;
    }
    .lead {
      font-size: 16px;
      max-width: 32em;
      line-height: 1.5;
    }
    .cover-actions {
      column-gap: clamp(14px, 5vw, 26px);
      row-gap: 12px;
      margin-top: 23px;
    }
    .directory .cover-actions {
      gap: 12px;
      margin-top: 23px;
    }
    button,
    a {
      font-size: 14px;
      min-height: 48px;
      gap: 9px;
    }
    .write,
    button {
      padding-inline: 15px;
    }
    button {
      gap: 14px;
    }
    .more {
      padding: 0 1px;
    }
    .reply {
      font-size: 12px;
    }
  }
  @media (max-width: 370px) {
    .cover-actions,
    .directory .cover-actions {
      gap: 9px;
    }
    button,
    a {
      font-size: 13px;
      gap: 6px;
    }
    .more {
      padding: 0;
    }
    button,
    .write {
      padding-inline: 10px;
    }
  }

  /* Service pages share the contact actions, with a shallower editorial masthead. */
  .crumbs {
    display: flex;
    align-items: center;
    width: fit-content;
    gap: 5px;
    color: #c9cacb;
  }
  .crumbs a {
    min-height: 44px;
    font-size: 14px;
    font-weight: 450;
    color: inherit;
    line-height: 1.25;
  }
  .crumbs a:first-child {
    min-width: 44px;
    margin-inline-start: -6px;
    justify-content: flex-start;
    padding-left: 6px;
  }
  .crumbs a:last-child {
    color: #fff;
  }
  .crumbs :global(svg) {
    opacity: 0.68;
  }
  .crumbs a:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .cover.service {
    background: #0c0d0f;
  }
  .service picture {
    width: min(69%, 1380px);
    right: max(0px, 50% - 1000px);
    mask-image: linear-gradient(90deg, transparent, black 44%);
  }
  .service img {
    filter: saturate(0.87);
  }
  .cover.service::after {
    background:
      linear-gradient(90deg, #0c0d0f 7%, #0c0d0fb8 39%, #0c0d0f90 51%, transparent 65%),
      linear-gradient(0deg, #07090c38, transparent 58%);
  }
  :global(.site.dark) .cover.service::before {
    position: absolute;
    content: '';
    pointer-events: none;
    inset: auto 0 0;
    height: 17%;
    background: linear-gradient(transparent, var(--bg));
  }
  .service .frame {
    position: relative;
    padding-block: clamp(14px, 1.55vw, 28px) clamp(40px, 4.1vw, 68px);
  }
  .service h1 {
    font-size: clamp(40px, 4.35vw, 68px);
    max-width: min(53%, 11.2em);
    line-height: 1.08;
    margin: clamp(18px, 1.8vw, 32px) 0 16px;
  }
  .service .lead {
    max-width: min(43%, 490px);
    line-height: 1.52;
    font-size: clamp(16px, 1.25vw, 19px);
  }
  .service .cover-actions {
    margin-top: clamp(24px, 2vw, 32px);
  }
  @supports (animation-timeline: view()) {
    @media (prefers-reduced-motion: no-preference) {
      .cover.service {
        view-timeline-name: --service-cover;
      }
      .service picture {
        animation: leave-frame linear both;
        animation-timeline: --service-cover;
        animation-range: exit 0% exit 100%;
      }
      @keyframes leave-frame {
        from {
          translate: 0 0;
        }
        to {
          translate: 0 6%;
        }
      }
    }
  }
  @media (min-width: 2001px) {
    .service picture {
      mask-image: linear-gradient(90deg, transparent 1%, black 43%, black 77%, transparent);
    }
    .cover.service::after {
      background: linear-gradient(90deg, #0c0d0f99 47%, #0c0d0f85 51%, transparent 60%);
    }
  }
  @media (max-width: 1000px) {
    .service picture {
      width: 70%;
    }
    .service .lead {
      max-width: 51%;
    }
    .cover.service::after {
      background: linear-gradient(90deg, #0c0d0fd1 27%, #0c0d0f90 50%, #0c0d0f10 77%);
    }
    .service .cover-actions {
      gap: 16px;
    }
    .service button,
    .service .more {
      font-size: 14px;
      gap: 10px;
      min-height: 46px;
    }
    .service button {
      padding-inline: 16px;
    }
  }
  @media (max-width: 700px) {
    .cover.service {
      --photo-height: clamp(205px, 57vw, 310px);
      background: #0c0c0e;
    }
    .service picture {
      height: var(--photo-height);
      width: 100%;
      mask-image: linear-gradient(black 42%, transparent 100%);
    }
    .cover.service::after {
      height: var(--photo-height);
      background:
        radial-gradient(ellipse 180px 70px at 66px 10px, #06090b66, transparent),
        linear-gradient(
          180deg,
          #040507b5,
          #04050750 22%,
          transparent 42%,
          #0c0c0e11 53%,
          #0c0c0e94 80%,
          #0c0c0e
        );
    }
    .service .frame {
      padding-block: 4px 30px;
    }
    .crumbs {
      gap: 6px;
      color: #fff;
      text-shadow: 0 1px 5px #0009;
    }
    .crumbs a {
      font-size: 13px;
    }
    .service h1 {
      font-size: clamp(28px, 9vw, 46px);
      margin: calc(var(--photo-height) * 0.68 - 48px) 0 12px;
      max-width: none;
      letter-spacing: var(--site-heading-track);
    }
    .service .lead {
      max-width: 32em;
      line-height: 1.5;
    }
    .service .cover-actions {
      gap: clamp(14px, 5vw, 25px);
      margin-top: 20px;
    }
  }
  @media (max-width: 389px) {
    .service .cover-actions {
      gap: 13px;
    }
    .service button,
    .service .more {
      font-size: 13px;
      gap: 7px;
    }
    .service button {
      padding-inline: 12px;
    }
  }
  @media (max-width: 345px) {
    .service button :global(svg) {
      display: none;
    }
  }
</style>
