<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { page } from '$app/stores';
  import { afterNavigate, pushState } from '$app/navigation';

  let { children, filters, closeFilters, joined }: {
    children: Snippet; filters: Snippet; closeFilters: () => void; joined: boolean;
  } = $props();
  let deals = $state(false);
  let shelf: HTMLDivElement;
  let resizing: Animation | undefined;
  let entering: Animation | undefined;
  let sliding: Animation | undefined;

  // Measure the actual tab text and the current frame, also during a quick reversal.
  async function switchTab(campaign: boolean) {
    if (campaign === deals) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const line = () => shelf.querySelector<HTMLElement>('.stock-switch [aria-pressed=true] .underline');
    const start = line()?.getBoundingClientRect();
    const before = shelf.getBoundingClientRect().height;
    sliding?.cancel();
    resizing?.cancel();
    entering?.cancel();
    if (campaign) showDeals();
    else deals = false;
    if (reduce || !start?.width) return;
    await tick();
    if (campaign !== deals || !shelf?.isConnected) return;
    const ink = line();
    const end = ink?.getBoundingClientRect();
    if (!ink || !end?.width) return;
    const timing = { duration: 360, easing: 'cubic-bezier(.22,.72,.24,1)' };
    sliding = ink.animate([
      { transform: `translateX(${start.left - end.left}px) scaleX(${start.width / end.width})` },
      { transform: 'none' },
    ], timing);
    const after = shelf.getBoundingClientRect().height;
    if (Math.abs(before - after) > 1) {
      resizing = shelf.animate([
        { height: before + 'px', overflow: 'clip' }, { height: after + 'px', overflow: 'clip' },
      ], timing);
    }
    const panel = shelf.querySelector(campaign ? '#campanhas .campaign-inner' : '#news-stage');
    entering = panel?.animate([
      { opacity: .25, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' },
    ], timing);
  }

  function showDeals() {
    deals = true;
    closeFilters();
  }

  function follow(hash: string) {
    if (hash === '#campanhas') showDeals();
    if (hash === '#selecao') deals = false;
  }
  // Ignore updates to unrelated page state while a tab was selected locally.
  const hash = $derived($page.url.hash);
  $effect(() => follow(hash));

  // A shallow tab entry can restore the document URL without the same hash in the page store.
  afterNavigate(() => {
    if (joined) follow(location.hash);
  });

  function select(campaign: boolean) {
    void switchTab(campaign);
    if (joined) {
      const url = new URL(location.href);
      url.hash = campaign ? '#campanhas' : '#selecao';
      if (url.href !== location.href) pushState(url, $page.state);
    }
  }

  // Also handle a second tap on the same fragment, which needn't change the URL.
  function followLink(event: MouseEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element && event.target.closest('a');
    if (link && link.pathname === location.pathname) follow(link.hash);
  }
</script>

<svelte:window onclick={followLink} onhashchange={() => follow(location.hash)} />
<div bind:this={shelf} class="stock-shelves" class:deals class:joined>
  <div class="stock-heading">
    <h2>Novidades no stand<span>.</span></h2>
    <div role="group" aria-label="Viaturas do stand" class="stock-switch">
      <button type="button" aria-controls="selecao" aria-pressed={!deals} onclick={() => select(false)}>
        Novidades<span class="underline" aria-hidden="true"></span>
      </button>
      <button type="button" aria-controls="campanhas" aria-pressed={deals} onclick={() => select(true)}>
        Campanhas<span class="underline" aria-hidden="true"></span>
      </button>
    </div>
    {@render filters()}
  </div>
  {@render children()}
</div>

<style>
  .stock-shelves { display: contents; box-sizing: border-box; }
  .stock-shelves:has(:global(#news-options details)) {
    position: relative;
    z-index: 4;
  }
  .stock-shelves:has(:global(#news-options details[open])) {
    overflow: visible !important;
  }
  .stock-switch button[aria-pressed=true] .underline {
    position: absolute;
    inset: auto 0 -1px;
    background: var(--red);
    height: 2px;
    transform-origin: left center;
    pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .stock-switch button { transition: color 190ms; }
  }
  .stock-heading, .stock-switch { display: none; }
  @media (min-width: 701px) {
    .stock-shelves:not(:has(> :global(.campaign-strip))) :global(#selecao .showroom-heading h2),
    .stock-shelves:not(.joined) :global(#selecao .showroom-heading h2),
    .stock-shelves:not(.joined) :global(#campanhas.campaign-strip #campaign-heading) {
      font: var(--site-heading-weight) clamp(30px, 3.1vw, 52px)/var(--site-heading-leading) var(--site-font);
      letter-spacing: var(--site-heading-track);
    }
    .stock-shelves:not(.joined):has(> :global(.campaign-strip)) > .stock-heading:has(:global(.offer-compare)) {
      /* The switches occupy the campaign's top inset, never a separate row between photos. */
      display: flex;
      position: relative;
      z-index: 1;
      width: min(var(--site-frame), var(--site-frame-max));
      height: 0;
      top: 28px;
      margin: 0 auto;
    }
    .stock-shelves:not(.joined) .stock-heading :is(h2, :global(.news-filters)) { display: none; }
    .stock-shelves:not(.joined):has(:global(.offer-compare)) > :global(#campanhas.campaign-strip) {
      scroll-margin-top: 100px;
    }
  }
  @media (max-width: 700px) and (scripting: enabled) {
    .stock-shelves:not(.joined) {
      display: block;
    }
    .stock-shelves:not(.joined) .stock-heading {
      display: none;
    }
    .stock-shelves:not(.joined):has(> :global(.campaign-strip)) .stock-heading:has(:global(.offer-compare)) {
      display: flex;
      margin-bottom: 12px;
    }
    .stock-shelves:not(.joined) .stock-heading h2 { display: none; }
    .joined {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'heading' 'cars';
      align-items: start;
      row-gap: 0;
    }
    .stock-heading {
      grid-area: heading;
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: var(--site-frame);
      margin: 0 auto 22px;
      min-height: 48px;
    }
    .joined.deals:has(> :global(.campaign-strip)) .stock-heading:has(:global(.offer-compare)) {
      flex-wrap: wrap;
      margin-bottom: 12px;
      border-bottom: 0;
    }
    .joined.deals:has(> :global(.campaign-strip)) .stock-heading:has(:global(.offer-compare)) .stock-switch {
      width: 100%;
      border-bottom: 1px solid var(--line);
    }
    :global(.design.site.site-home) .joined.deals:has(:global(.offer-compare)) > :global(#campanhas.campaign-strip) {
      scroll-margin-top: calc(var(--nav-row-height) + 136px);
    }
    .stock-heading h2 {
      margin: 0;
      font: 550 var(--site-title-section)/1.15 var(--site-font);
      letter-spacing: -.05em;
    }
    .stock-heading h2 span { color: var(--red); }
    .joined:has(> :global(.campaign-strip)) .stock-heading {
      border-bottom: 1px solid var(--line);
    }
    .joined:has(> :global(.campaign-strip)) h2,
    .joined.deals:has(> :global(.campaign-strip)) :global(.news-filters) { display: none; }
    .joined:has(> :global(.campaign-strip)) .stock-switch {
      display: flex;
      align-self: stretch;
      gap: clamp(18px, 6vw, 36px);
    }
    .stock-switch button {
      position: relative;
      font: 550 clamp(19px, 5.7vw, 28px)/1.15 var(--site-font);
      letter-spacing: -.044em;
      min-height: 56px;
      padding: 8px 0 16px;
      color: var(--muted);
      background: none;
      border: none;
      cursor: pointer;
    }
    .stock-switch button[aria-pressed='true'] { color: var(--text); }
    .stock-switch button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    .joined > :global(:is(.campaign-strip, .showroom)) {
      grid-area: cars;
      min-width: 0;
    }
    .joined:not(.deals) > :global(.campaign-strip),
    .joined.deals > :global(.campaign-strip) ~ :global(.showroom) {
      visibility: hidden;
      pointer-events: none;
      opacity: 0;
      height: 0;
      min-height: 0;
      overflow: clip;
    }
  }
  @media (min-width: 701px) and (scripting: enabled) {
    .joined:has(> :global(.campaign-strip)) {
      --tab-height: clamp(54px, 4.65vw, 72px);
      --tab-gap: clamp(18px, 1.7vw, 28px);
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'heading' 'cars';
      align-items: start;
      padding-top: clamp(28px, 3.4vw, 56px);
    }
    .joined:has(> :global(.campaign-strip)) .stock-heading {
      display: flex;
      grid-area: heading;
      width: min(var(--site-frame), var(--site-frame-max));
      height: var(--tab-height);
      margin: 0 auto var(--tab-gap);
      box-sizing: border-box;
      border-bottom: 1px solid var(--line);
    }
    .joined .stock-heading h2 { display: none; }
    .joined .stock-switch { display: flex; gap: clamp(22px, 2.3vw, 40px); }
    .joined .stock-switch button {
      position: relative;
      cursor: pointer;
      border: 0;
      background: none;
      color: var(--muted);
      padding: 0 0 14px;
      font: 530 clamp(26px, 2.7vw, 46px)/1.1 var(--site-font);
      letter-spacing: -.05em;
    }
    .joined .stock-switch button[aria-pressed='true'] { color: var(--text); }
    /* Use the same inset as the shelf fragment when focus moves between tabs. */
    .joined:has(> :global(#campanhas.campaign-strip)) .stock-switch button { scroll-margin-top: 98px; }
    .joined .stock-switch button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    @media (hover: hover) { .joined .stock-switch button:hover { color: var(--text); } }
    .joined:has(> :global(.campaign-strip)) > :global(:is(#campanhas, #selecao)) {
      grid-area: cars;
      min-width: 0;
      margin-block: 0;
      padding-block: 0;
      scroll-margin-top: calc(98px + var(--tab-height) + var(--tab-gap));
    }
    /* Leave both fragment targets at the same origin, including before hydration. */
    .joined:not(.deals) > :global(#campanhas), .joined.deals > :global(#campanhas) ~ :global(#selecao) {
      visibility: hidden;
      pointer-events: none;
      height: 0;
      min-height: 0;
      overflow: clip;
    }
    .joined:has(> :global(.campaign-strip)) > :global(#selecao) { position: relative; }
    .joined:has(> :global(.campaign-strip)) :global(.showroom-heading) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .joined > :global(#campanhas) { background: none; color: var(--text); }
    .joined > :global(#campanhas)::before, .joined > :global(#campanhas)::after,
    .joined > :global(#campanhas) ~ :global(#selecao)::before { content: none; }
    .joined > :global(#campanhas > :not(.campaign-inner)), .joined :global(.line-window) { display: none; }
    .joined :global(#campanhas .campaign-inner) {
      padding-block: 0;
      width: min(var(--site-frame), var(--site-frame-max));
    }
    .joined:has(> :global(.campaign-strip)) :global(#selecao nav.row) { border-top: 0; margin-top: -10px; }
    .joined :global(#campanhas .campaign-intro) { margin: 0 0 18px; }
    .joined :global(#campanhas #campaign-heading) {
      font: 510 clamp(19px, 1.6vw, 26px)/1.25 var(--site-font);
      letter-spacing: -.035em;
    }
  }
</style>
