<script lang="ts">
  import { ChevronDown } from 'lucide-svelte';
  import { brandLogo } from '$lib/brandLogos';
  import type { catalogBrandLinks } from '$lib/catalogBrandLinks';

  let { links }: { links: ReturnType<typeof catalogBrandLinks> } = $props();
  let menu: HTMLDetailsElement;
  let trigger: HTMLElement;
  let above = $state(false);

  function positionList() {
    if (!menu?.open) return;
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const below = top + (viewport?.height ?? innerHeight) - rect.bottom - 16;
    const roomAbove = rect.top - top - 96;
    above = below < Math.min(390, Math.ceil(links.length / 2) * 46 + 12) && roomAbove > below;
    menu.style.setProperty('--room', Math.max(56, above ? roomAbove : below) + 'px');
  }

  function dismiss(event: Event) {
    if (menu?.open && event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  }

  function navigate(event: KeyboardEvent) {
    if (!menu?.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      menu.open = false;
      trigger.focus({ preventScroll: true });
      return;
    }
    const items = [...menu.querySelectorAll('a')];
    const current = items.findIndex((item) => item === document.activeElement);
    const targets: Record<string, number> = {
      ArrowDown: current + 1, ArrowUp: current <= 0 ? items.length - 1 : current - 1,
      Home: 0, End: items.length - 1,
    };
    const next = targets[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    items[next % items.length]?.focus();
  }
</script>

<svelte:window onpointerdown={dismiss} onfocusin={dismiss} onkeydown={navigate} onresize={positionList} onscroll={positionList} />

<details bind:this={menu} class:above ontoggle={positionList}>
  <summary id="home-brand" bind:this={trigger}>
    Ver catálogo por marca <ChevronDown size={15} aria-hidden="true" />
  </summary>
  <ul id="available-brands" aria-label="Catálogo por marca">
    {#each links as brand, index (brand.name)}
      {@const name = brand.name.trim()}
      {@const logo = brandLogo(name)}
      <li>
        <a href={brand.href} aria-label={name} aria-describedby={'brand-total-' + index}>
          <span class="make" aria-hidden="true">
            {#if logo}
              <img src={logo} alt="" width="23" height="19" loading="lazy"
                onerror={event => event.currentTarget.setAttribute('hidden', '')} />
            {/if}
            <span>{name.slice(0, 1).toLocaleUpperCase('pt-PT')}</span>
          </span>
          {name}<small id={'brand-total-' + index}>{brand.count}<span>{brand.count === 1 ? ' viatura' : ' viaturas'}</span></small>
        </a>
      </li>
    {/each}
  </ul>
</details>

<style>
  details { position: relative; min-width: 0; }
  summary { list-style: none; }
  summary::-webkit-details-marker { display: none; }
  ul {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin: 0;
    list-style: none;
  }
  li { min-width: 0; }
  a {
    display: flex;
    align-items: center;
    justify-content: start;
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  .make { flex: 0 0 26px; display: grid; place-items: center; margin-right: 2px; }
  .make img { object-fit: contain; }
  .make img:not([hidden]) + span { display: none; }
  :global(html[data-theme='dark']) .make img { filter: invert(1); }
  small { margin-left: auto; color: var(--muted); font-size: 12px; }
  small span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (scripting: enabled) {
    details[open] { z-index: 6; }
    li:nth-child(even) { position: relative; }
    li:nth-child(even)::before {
      content: '';
      position: absolute;
      inset: -1px auto -1px -5px;
      border-left: 1px solid var(--line);
    }
    ul {
      position: absolute;
      left: 0;
      width: max(100%, min(396px, 90vw));
      max-height: min(var(--room, 52dvh), 410px);
      overflow-y: auto;
    }
    details.above ul { top: auto; bottom: calc(100% + 6px); }
  }
  @media (scripting: none) {
    ul { grid-template-columns: 1fr; margin-top: 6px; }
  }
  @media (max-width: 700px) {
    ul { width: 100%; }
  }
  @media (max-width: 420px) {
    .make { flex-basis: 21px; margin-right: 0; }
    .make img { width: 20px; }
  }
  @media (max-width: 365px) {
    ul { grid-template-columns: 1fr; }
    li:nth-child(even)::before { display: none; }
  }
  @media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
    /* Keep the native detail contents painted during the close transition. */
    details::details-content { transition: content-visibility 210ms allow-discrete; }
    details { z-index: 6; }
    ul {
      opacity: 0;
      transform: translateY(-7px);
      transition: opacity 185ms ease, transform 210ms cubic-bezier(.22,.7,.25,1);
    }
    details.above ul { transform: translateY(7px); }
    details:not([open]) ul { pointer-events: none; }
    details[open] ul { opacity: 1; transform: translateY(0); }
    @starting-style {
      details[open] ul { opacity: 0; transform: translateY(-7px); }
      details[open].above ul { transform: translateY(7px); }
    }
  }
</style>
