<script lang="ts">
  import { ArrowUpRight, Clock3, MapPin, Phone } from 'lucide-svelte';
  import './contactAction.css';
  import VisitLandscape from './VisitLandscape.svelte';
  import { standContact as contact } from './standContact';

  let { id = 'contactos', scene, onContact }: {
    id?: string;
    scene?: number;
    onContact: (event: MouseEvent) => void;
  } = $props();

  const spaces = [contact.address, contact.additionalAddress].flatMap((address, index) => {
    if (!address) return [];
    const [street, city] = address.split('\n');
    const url = (index === 0 && contact.directionsUrl) ||
      'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(address.replace(/\n/g, ', '));
    return [{ street, city, url }];
  });
</script>

{#snippet hours()}
  <div class="schedule">
    <h3><Clock3 size={20} aria-hidden="true" /> Horário</h3>
    <ul>
      {#each contact.hours as row}
        <li>
          <span>{row.days}</span>
          <span class="time">{row.time}</span>
        </li>
      {/each}
    </ul>
  </div>
{/snippet}

{#snippet places()}
  <div class="places">
    <h3><MapPin size={20} aria-hidden="true" /> Visite-nos</h3>
    {#each spaces as space}
      <a
        href={space.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={'Abrir no mapa — ' + space.street + ', ' + space.city}
      >
        <span>{space.street}<small>{space.city}</small></span><ArrowUpRight
          size={20}
          aria-hidden="true"
        />
      </a>
    {/each}
  </div>
{/snippet}

{#snippet ways()}
  <div class="ways">
    <div class="numbers">
      <span class="symbol handset" aria-hidden="true">
        <Phone size={19} />
        <svg class="waves" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M15 5a5 5 0 0 1 5 5" />
          <path d="M15 0a10 10 0 0 1 10 10" />
        </svg>
      </span>
      <div>
        {#each [contact.phone, contact.additionalPhone] as phone}
          {#if phone}<a href={'tel:' + phone.international}>{phone.display}</a>{/if}
        {/each}
      </div>
    </div>
    {#if contact.email}
      <div class="mail">
        <span class="symbol" aria-hidden="true">
          <svg
            class="envelope"
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path class="flap" d="M2 7l8.97 5.7a1.94 1.94 0 0 0 2.06 0L22 7" />
            <defs>
              <clipPath id={id + '-pocket'} clipPathUnits="userSpaceOnUse">
                <path d="M2-6h20V5L12 11 2 5Z" />
              </clipPath>
            </defs>
            <g clip-path={'url(#' + id + '-pocket)'}>
              <g class="letter">
                <rect x="5" y="14" width="14" height="17" rx="1.5" fill="currentColor" stroke="none" />
                <path d="M8 18h8m-8 3.5h5" stroke="#686b70" stroke-width="1.5" />
              </g>
            </g>
            <path class="seam" d="M2 7l8.97 5.7a1.94 1.94 0 0 0 2.06 0L22 7" />
            <path class="rim" d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2" />
            <path d="M2 6v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6" />
          </svg>
        </span>
        <a href={'mailto:' + contact.email}>{contact.email}</a>
      </div>
    {/if}
    <div class="actions">
      <button class="action anm-contact-action" type="button" aria-haspopup="dialog" onclick={onContact}
        >Enviar mensagem <ArrowUpRight size={19} aria-hidden="true" /></button
      >
    </div>
  </div>
{/snippet}

<section {id} aria-labelledby="visit-title">
  <div class="direct">
    <div class="vista">
      <VisitLandscape {scene} />
      <div class="frame">
        <p>Auto Nunes Martins · Castelo Branco</p>
        <h2 id="visit-title">Fale connosco<b>.</b></h2>
        {@render ways()}
      </div>
    </div>
    <div class="frame details">
      {@render places()}
      {@render hours()}
    </div>
  </div>
</section>

<style>
  section {
    --section-gap: clamp(36px, 4vw, 60px);
    --accent: #df0714;
    --rule: #ffffff29;
    scroll-margin-top: var(--nav-visible-height, 80px);
  }
  section > div {
    color: #fafaf8;
    font-size: var(--site-type-reading, 16px);
    font-weight: 500;
    letter-spacing: -0.025em;
    line-height: 1.48;
    background: #141517;
  }
  .frame {
    width: var(--site-frame, 90%);
    max-width: var(--site-frame-max, 1440px);
    margin-inline: auto;
  }
  h2,
  h3,
  p,
  ul {
    margin: 0;
    padding: 0;
    color: inherit;
  }
  h2,
  h3 {
    font-weight: 500;
    line-height: 1.04;
    letter-spacing: -0.055em;
  }
  h2 {
    font-size: clamp(48px, 5.7vw, 84px);
    letter-spacing: -0.06em;
    line-height: 1.08;
  }
  h3 {
    display: flex;
    align-items: center;
    font-size: clamp(21px, 1.65vw, 25px);
    letter-spacing: -0.04em;
    margin-bottom: 18px;
  }
  h3 :global(svg) {
    color: #ff3542;
    margin-right: 12px;
  }
  b {
    color: var(--accent);
    font-weight: inherit;
  }
  p {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.13em;
    font-weight: 600;
    margin-bottom: 21px;
  }
  p::before {
    content: '';
    width: 28px;
    height: 2px;
    background: var(--accent);
    flex: none;
  }
  a,
  button {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: inherit;
    text-decoration: none;
    padding: 0;
    border: 0;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }
  :is(a, button):focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }
  .places a {
    display: flex;
    min-height: 68px;
    border-bottom: 1px solid var(--rule);
    padding: 8px 0;
    font-size: 1.13em;
    letter-spacing: -0.03em;
  }
  .places a > :global(svg:last-child) {
    margin-left: auto;
  }
  small {
    display: block;
    font-size: 0.81em;
    color: #c2c3c6;
    letter-spacing: -0.012em;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 15px;
    align-items: baseline;
    padding: 10px 0;
    list-style: none;
    border-bottom: 1px solid var(--rule);
  }
  li > span:first-child {
    color: #c6c7cb;
  }
  li > span:last-child {
    text-align: right;
  }
  .time {
    text-wrap: balance;
  }
  .numbers,
  .mail,
  .symbol,
  .actions {
    display: flex;
    align-items: center;
  }
  .numbers,
  .mail {
    gap: 12px;
  }
  .numbers a {
    white-space: nowrap;
    letter-spacing: -0.035em;
    font-size: clamp(19px, 1.65vw, 24px);
    min-height: 38px;
  }
  .action {
    justify-content: center;
    gap: 13px;
    font-size: 16px;
    font-weight: 600;
    min-height: 50px;
    border-radius: 5px;
    padding: 0 25px;
    color: white;
  }
  .vista {
    position: relative;
    isolation: isolate;
    padding-block: var(--section-gap) clamp(32px, 3vw, 44px);
  }
  .vista::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      linear-gradient(0deg, #141517, transparent 90%), linear-gradient(90deg, #0b0d10b8, #0b0d1033);
  }
  .direct .ways {
    margin-top: clamp(25px, 2.4vw, 36px);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: min(3vw, 48px);
  }
  .direct .numbers div {
    display: grid;
    justify-items: start;
  }
  .direct .symbol {
    justify-content: center;
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px solid #ffffff54;
    color: #fff;
  }
  .handset {
    position: relative;
  }
  .waves {
    position: absolute;
    overflow: visible;
  }
  .waves path,
  .letter,
  .seam {
    opacity: 0;
  }
  .envelope {
    overflow: visible;
  }
  .flap {
    transform-origin: 12px 7px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .handset :global(.lucide-phone) {
      transition: transform 175ms cubic-bezier(0.2, 0.8, 0.25, 1.3);
    }
    .waves path {
      transform-origin: 14px 11px;
      transform: scale(0.45);
      transition: transform 130ms ease, opacity 110ms ease;
    }
    .envelope {
      transition: transform 200ms ease;
    }
    .flap {
      transition: transform 125ms ease-in-out 75ms;
    }
    .rim,
    .seam {
      transition: opacity 85ms ease 85ms;
    }
    .letter {
      transition: transform 135ms ease-in-out, opacity 70ms ease 65ms;
    }
    @media (hover: hover) {
      .numbers:has(a:is(:hover, :focus-visible)) .handset :global(.lucide-phone) {
        transform: translate(-2px, 1px) rotate(-13deg) scale(1.08);
      }
      .numbers:has(a:is(:hover, :focus-visible)) .waves path {
        opacity: 1;
        transform: scale(1);
        transition-delay: 25ms;
      }
      .numbers:has(a:is(:hover, :focus-visible)) .waves path + path {
        transition-delay: 65ms;
      }
      .mail:has(a:is(:hover, :focus-visible)) .envelope {
        transform: translateY(2.5px) scale(1.18);
      }
      .mail:has(a:is(:hover, :focus-visible)) .flap {
        transform: scaleY(-1.35);
        transition-delay: 0ms;
      }
      .mail:has(a:is(:hover, :focus-visible)) .rim {
        opacity: 0;
        transition-delay: 0ms;
      }
      .mail:has(a:is(:hover, :focus-visible)) .seam {
        opacity: 1;
        transition-delay: 0ms;
      }
      .mail:has(a:is(:hover, :focus-visible)) .letter {
        opacity: 1;
        transform: translateY(-18px);
        transition: transform 155ms cubic-bezier(0.2, 0.75, 0.25, 1) 60ms, opacity 60ms ease 60ms;
      }
    }
  }
  .direct .mail {
    justify-self: start;
    border-left: 1px solid var(--rule);
    padding-left: min(4vw, 60px);
    min-height: 70px;
    font-size: clamp(16px, 1.42vw, 21px);
  }
  .details {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10%;
    border-top: 1px solid var(--rule);
    padding-block: clamp(30px, 3vw, 44px) var(--section-gap);
  }
  @media (hover: hover) {
    .places a:hover {
      color: white;
      background: #ffffff0b;
    }
    .mail a:hover,
    .numbers a:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
  }
  @media (min-width: 801px) {
    .vista {
      padding-block: clamp(64px, 7.5vw, 112px) clamp(48px, 5.4vw, 80px);
    }
    .vista::after {
      background:
        linear-gradient(80deg, #06070999, transparent 80%),
        linear-gradient(0deg, #141517, #14151788 37%, #1012141c 76%);
    }
    .direct .ways {
      margin-top: clamp(40px, 4.3vw, 72px);
    }
  }
  @media (min-width: 1081px) {
    .direct .ways {
      display: grid;
      grid-template-columns: minmax(max-content, 0.84fr) minmax(max-content, 1.16fr) auto;
      gap: min(4.2vw, 60px);
    }
    .numbers,
    .mail {
      gap: 18px;
    }
    .action {
      gap: 24px;
      min-height: 54px;
    }
  }
  @media (max-width: 1080px) {
    .direct .ways {
      gap: 16px;
    }
    .direct .mail {
      padding-left: 2vw;
    }
    .direct .symbol {
      width: 38px;
      height: 38px;
    }
    .action {
      font-size: 15px;
      padding-inline: 16px;
      gap: 8px;
    }
  }
  @media (max-width: 800px) {
    .details {
      grid-template-columns: 1fr;
    }
    p {
      font-size: 10px;
      margin-bottom: 13px;
      gap: 9px;
      letter-spacing: 0.1em;
    }
    .ways .action {
      width: 100%;
    }
    .direct h2 {
      letter-spacing: -0.055em;
      line-height: 1.04;
      font-size: clamp(36px, 10vw, 62px);
    }
    .direct .ways {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
      gap: 18px;
    }
    .direct .mail {
      padding: 0;
      border: 0;
      min-height: 44px;
    }
    .direct .numbers a {
      font-size: 22px;
    }
    .direct .actions {
      margin-top: 8px;
    }
    .vista {
      padding-block: 58px 32px;
    }
    .details {
      gap: 34px;
    }
    li {
      font-size: 14px;
    }
    li > span:first-child {
      max-width: 42%;
    }
  }
  @media (max-width: 700px) {
    .frame {
      width: 90%;
    }
  }
</style>
