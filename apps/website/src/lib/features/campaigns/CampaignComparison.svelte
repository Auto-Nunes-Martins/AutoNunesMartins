<script lang="ts">
  import { replaceState } from '$app/navigation';
  import { page } from '$app/stores';

  import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { adjacentLook, campaignLook, campaignLooks, type CampaignLook } from './campaignLooks';

  let { enabled, cardLook }: { enabled: boolean; cardLook: CampaignLook } = $props();

  function compare(newOffers: boolean, next = cardLook) {
    const url = new URL(location.href);
    url.searchParams.set('ofertas', newOffers ? 'novo' : 'original');
    url.searchParams.set('cartao', next);
    url.hash = 'campanhas';
    replaceState(url, { ...$page.state, newOffers, cardLook: next });
  }

  function cycle(step: 1 | -1) {
    compare(enabled, adjacentLook(cardLook, step));
  }
</script>

<div class="offer-compare" role="group" aria-label="Comparar campanhas">
  <button type="button" role="switch" aria-checked={enabled}
    aria-label="Novos cartões de campanha" onclick={() => compare(!enabled)}>
    <span>Cartões</span><b>{enabled ? 'On' : 'Off'}</b>
  </button>
  {#if enabled}
    <div class="looks">
      <button type="button" aria-label="Estilo de cartão anterior" onclick={() => cycle(-1)}>
        <ChevronLeft size={17} aria-hidden="true" />
      </button>
      <label>
        <select aria-label="Estilo dos cartões" value={cardLook}
          onchange={e => compare(enabled, campaignLook(e.currentTarget.value))}>
          {#each campaignLooks as item}
            <option value={item.id}>{item.label}</option>
          {/each}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </label>
      <button type="button" aria-label="Estilo de cartão seguinte" onclick={() => cycle(1)}>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </div>
  {/if}
</div>

<style>
  .offer-compare {
    display: none;
    gap: clamp(14px,1.8vw,28px);
    align-self: center;
    margin: 0 0 10px auto;
  }
  .offer-compare button {
    display: flex;
    cursor: pointer;
    align-items: center;
    align-self: center;
    flex: none;
    gap: 9px;
    min-height: 44px;
    padding: 0;
    font: 500 13px/1 var(--site-font);
    background: none;
    border: 0;
    color: var(--text);
  }
  /* Focus inside the tab row should clear the header without moving the section. */
  :global(.design.site.has-address) .offer-compare :is(button,select) {
    scroll-margin-top: calc(var(--nav-visible-height) + 10px);
  }
  :global(.stock-shelves.deals:has(> .campaign-strip)) .offer-compare { display: flex; }
  @media (min-width: 701px) and (scripting: enabled) {
    :global(.stock-shelves:not(.joined):has(> .campaign-strip)) .offer-compare { display: flex; margin-bottom: 0; }
  }
  b {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    flex-direction: row-reverse;
    background: #57585c;
    color: #fff;
    padding: 0 6px;
    font: 560 11px/1 var(--site-font);
    gap: 5px;
    border-radius: 99px;
    height: 25px;
    min-width: 52px;
  }
  b::after { content: ''; background: white; width: 15px; height: 15px; border-radius: 50%; }
  [aria-checked=true] b { background: #cb0918; flex-direction: row; }
  .offer-compare button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  @media (max-width: 700px) {
    .offer-compare { width: 100%; margin: 3px 0 0; justify-content: flex-end; }
  }
  .looks {
    display: flex;
    align-items: center;
    order: -1;
    color: var(--text);
  }
  .looks button { width: 36px; justify-content: center; border-radius: 6px; }
  .looks label { display: flex; position: relative; align-items: center; }
  .looks label :global(svg) { position: absolute; right: 9px; pointer-events: none; }
  .looks select {
    appearance: none;
    color: inherit;
    width: 124px;
    min-height: 44px;
    background: transparent;
    border: 0;
    border-radius: 6px;
    text-align: center;
    padding: 0 23px 0 6px;
    font: 530 13px/1.2 var(--site-font);
    cursor: pointer;
  }
  .looks option { color: var(--text); background: var(--bg); }
  .looks label::before {
    content: '';
    position: absolute;
    inset: 7px 0;
    border: 1px solid color-mix(in srgb, currentColor 32%, transparent);
    background: color-mix(in srgb, var(--bg) 42%, transparent);
    border-radius: 16px;
    pointer-events: none;
    z-index: -1;
  }
  .looks select:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  @media (hover: hover) {
    .looks button:hover { color: var(--red); }
    .looks label:hover::before { border-color: currentColor; }
  }
  @media (max-width: 970px) and (min-width: 701px), (max-width: 380px) {
    .looks button { display: none; }
    .offer-compare { gap: 12px; }
  }
  @media (max-width: 425px), (min-width: 701px) and (max-width: 825px) {
    .offer-compare { gap: 13px; }
    .offer-compare button { gap: 5px; font-size: 12px; }
    .offer-compare b { min-width: 46px; height: 24px; padding: 0 5px; }
    .looks select { width: 113px; font-size: 12px; padding-right: 19px; }
    .looks label :global(svg) { right: 6px; }
  }
  @media (max-width: 360px) {
    .offer-compare { gap: 14px; }
    .offer-compare button { font-size: 11px; gap: 4px; }
    .offer-compare b { min-width: 42px; font-size: 10px; }
    .looks select { width: 110px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .looks button { transition: color 190ms; }
    .looks label::before { transition: border-color 190ms; }
  }
  @media (prefers-reduced-motion: no-preference) { b { transition: background-color 200ms; } }
</style>
