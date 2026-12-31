<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ArrowUpRight, SlidersHorizontal, X } from 'lucide-svelte';
  import type { PublicCatalog } from '$lib/publicVehicles';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import HeroSearch from './HeroSearch.svelte';

  let { brands, models }: {
    brands: PublicBrandDirectory['brands'];
    models: PublicCatalog['facets']['models'];
  } = $props();

  let panel: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let mounted = $state(false);
  let closing = $state(false);
  let dragging = $state(false);
  let offset = $state(0);
  async function filters() {
    mounted = true;
    await tick();
    heading.autofocus = true;
    panel.showModal();
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  function close() {
    panel.close();
    dragging = closing = false;
    offset = 0;
  }

  // Keep the dialog modal, including its backdrop, until the exit has finished.
  async function dismiss() {
    if (closing || !panel.open) return;
    closing = true;
    dragging = false;
    await tick();
    const exit = panel.getAnimations().find(a => 'transitionProperty' in a && a.transitionProperty === 'translate');
    if (exit) await exit.finished.catch(() => {});
    if (closing) close();
  }

  function gestures(node: HTMLDialogElement) {
    const life = new AbortController();
    const opts = { signal: life.signal };
    let start: { id: number; x: number; y: number; time: number } | undefined;
    let pressedOutside = false;
    const outside = (e: MouseEvent) => e.target === node && e.clientY < node.getBoundingClientRect().top;
    node.addEventListener('pointerdown', e => {
      if (!e.isPrimary || closing || e.button !== 0 || !(e.target instanceof Element)) return;
      pressedOutside = outside(e);
      if (pressedOutside) return;
      // Lists scroll independently. On short screens the grip stays available.
      if (e.target.closest('.select-list, .sheet-heading button, a, input')) return;
      if (!e.target.closest('.sheet-heading') && (node.scrollHeight > node.clientHeight || node.querySelector('.select-list'))) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
    }, opts);
    // Keep the backdrop in place until the compatibility click. Closing on
    // pointerup can send that click to a page link when motion is reduced.
    node.addEventListener('click', e => {
      if (pressedOutside && outside(e)) {
        e.preventDefault();
        void dismiss();
      }
      pressedOutside = false;
    }, opts);
    node.addEventListener('pointermove', e => {
      if (start?.id !== e.pointerId || closing) return;
      const dy = e.clientY - start.y;
      if (!dragging) {
        if (Math.abs(dy) < 5) return;
        if (dy < 0 || Math.abs(e.clientX - start.x) > dy) { start = undefined; return; }
        node.setPointerCapture(e.pointerId);
        dragging = true;
      }
      offset = Math.max(0, dy);
    }, opts);
    function finish(e: PointerEvent) {
      if (start?.id !== e.pointerId) return;
      const origin = start;
      start = undefined;
      if (e.type === 'pointerup') {
        const dy = e.clientY - origin.y;
        const speed = dy / Math.max(1, e.timeStamp - origin.time);
        if (dragging && (dy > node.clientHeight * .24 || (dy > 32 && speed > .5))) {
          void dismiss();
          return;
        }
      }
      dragging = false;
      offset = 0;
    }
    // A drag is not a native fling. Avoid swallowing the next tap on "Filtrar".
    node.addEventListener('touchmove', e => {
      if (dragging && e.touches.length === 1 && e.cancelable) e.preventDefault();
    }, { ...opts, passive: false });
    node.addEventListener('pointerup', finish, opts);
    node.addEventListener('pointercancel', finish, opts);
    // Moving capture from the grip to the dialog also fires a bubbling
    // lostpointercapture on the original touch target.
    node.addEventListener('lostpointercapture', e => {
      if (e.target === node) finish(e);
    }, opts);
    return { destroy: () => life.abort() };
  }
  onMount(() => {
    const mobile = matchMedia('(max-width: 700px)');
    const desktop = () => { if (!mobile.matches && panel.open) close(); };
    mobile.addEventListener('change', desktop);
    return () => mobile.removeEventListener('change', desktop);
  });
</script>

<div class="mobile-catalog">
  <a href="/viaturas">Ver viaturas <ArrowUpRight size={20} aria-hidden="true" /></a>
  <button type="button" class="filter-toggle" aria-haspopup="dialog" onclick={filters}>
    <SlidersHorizontal size={17} aria-hidden="true" /> Filtrar
  </button>
</div>
<dialog bind:this={panel} aria-labelledby="mobile-vehicle-filters" use:gestures
  class:closing class:dragging style:--pull={offset + 'px'}
  oncancel={event => { event.preventDefault(); void dismiss(); }}>
  <div class="sheet-heading">
    <h2 id="mobile-vehicle-filters" bind:this={heading} tabindex="-1">Filtrar viaturas<span>.</span></h2>
    <button type="button" aria-label="Fechar filtros" onclick={dismiss}><X size={21} /></button>
  </div>
  {#if mounted}
    <HeroSearch {brands} {models} sheet onclose={close} />
  {/if}
</dialog>

<style>
  .mobile-catalog { display: none; }
  @media (max-width: 700px) {
    .mobile-catalog {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: stretch;
      font-size: 15px;
    }
  }
  .mobile-catalog a, .filter-toggle, .sheet-heading button {
    display: flex;
    align-items: center;
    font: inherit;
    border-radius: 6px;
    cursor: pointer;
    min-height: 52px;
    color: #fff;
  }
  .mobile-catalog a {
    padding: 0 20px;
    font-weight: 600;
    background: var(--red, #e30613);
    justify-content: space-between;
  }
  .filter-toggle {
    font-weight: 500;
    padding: 0 19px;
    gap: 10px;
    border: 1px solid #ffffff59;
    background: #10111388;
  }
  @media (max-width: 359px) {
    .filter-toggle, .mobile-catalog a { padding-inline: 14px; }
    .mobile-catalog { font-size: 14px; gap: 9px; }
  }
  @media (scripting: none) {
    .filter-toggle { display: none; }
    .mobile-catalog { grid-template-columns: 1fr; }
  }
  :global(html:has(dialog[open] > .sheet-heading > #mobile-vehicle-filters)) { overflow: hidden; }
  dialog {
    --panel: #1b1c20;
    --ink: #fbfbf9;
    --control: #101114;
    --edge: #ffffff3d;
    --soft: #ffffff10;
    position: fixed;
    inset: auto 0 0;
    width: 100%;
    max-width: 700px;
    max-height: 94dvh;
    margin: 0 auto;
    border: 0;
    border-radius: 22px 22px 0 0;
    padding: 0 20px max(16px, env(safe-area-inset-bottom));
    background: var(--panel);
    color: var(--ink);
    box-shadow: 0 -12px 48px #0002;
    overscroll-behavior: contain;
    overflow-y: auto;
    translate: 0 var(--pull);
  }
  :global(html[data-theme='light']) dialog {
    --panel: #f5f5f2;
    --control: #fff;
    --edge: #14151835;
    --soft: #1415180d;
    --ink: #151619;
  }
  dialog::backdrop { background: #07080b9c; }
  .sheet-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: sticky;
    top: 0;
    z-index: 35;
    background: var(--panel);
    padding: 24px 20px 10px;
    margin-inline: -20px;
    touch-action: pinch-zoom;
    user-select: none;
    cursor: grab;
  }
  @media (min-height: 450px) {
    dialog:not(:has(:global(.select-list))) :global(.select-trigger) { touch-action: pinch-zoom; }
  }
  .sheet-heading::before {
    content: '';
    position: absolute;
    top: 10px;
    left: calc(50% - 21px);
    width: 42px;
    height: 4px;
    border-radius: 2px;
    background: var(--edge);
  }
  .sheet-heading h2 {
    margin: 0;
    font: 550 clamp(25px, 7.3vw, 32px)/1.12 var(--site-font);
    letter-spacing: -.05em;
    outline: none;
  }
  .sheet-heading span { color: var(--red); }
  .sheet-heading button {
    width: 44px;
    min-height: 44px;
    justify-content: center;
    background: var(--soft);
    color: inherit;
    border-radius: 50%;
    border: none;
  }
  .sheet-heading button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  dialog.closing { translate: 0 102%; }
  dialog.closing::backdrop { opacity: 0; }
  @media (prefers-reduced-motion: no-preference) {
    .mobile-catalog :is(a,button):is(:active:focus-visible, :global([data-press-origin='inside'])) { scale: .98; }
    .sheet-heading button:is(:active:focus-visible, :global([data-press-origin='inside'])) { scale: .94; }
    .mobile-catalog :is(button,a), .sheet-heading button { transition: scale 130ms ease; }
    dialog[open]:not(.dragging) { transition: translate 360ms cubic-bezier(.2,.8,.2,1); }
    dialog[open]::backdrop { transition: opacity 260ms ease; }
    dialog[open].closing:not(.dragging) { transition: translate 250ms cubic-bezier(.4,0,.7,.5); }
    @starting-style {
      dialog[open] { translate: 0 100%; }
      dialog[open]::backdrop { opacity: 0; }
    }
  }
</style>
