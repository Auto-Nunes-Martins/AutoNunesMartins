<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';
  import CampaignDeadline from './CampaignDeadline.svelte';
  import type { CampaignLook } from './campaignLooks';

  let { look, price, previous, saving, deadline, parts, date }: {
    look: CampaignLook;
    price: string;
    previous: string;
    saving: string;
    deadline: string;
    parts: { value: number; label: string }[];
    date: string;
  } = $props();
</script>

<div class="offer-footer" data-card={look}>
  <div class="offer-amount">
    {#if saving}
      <div class="previous">
        {#if look === 'dupla'}<span aria-hidden="true">Antes</span>{/if}
        <s><span class="sr-only">Preço anterior </span>{previous}</s>
        {#if look === 'bilhete'}
          <span class="ticket" aria-hidden="true">−{saving}</span>
        {/if}
        <span class="sr-only">Poupa {saving}. Agora </span>
      </div>
    {/if}
    <div class="current">
      {#if look === 'dupla' && saving}<span aria-hidden="true">Agora</span>{/if}
      <strong class:long={price.length > 10}>{price}</strong>
    </div>
  </div>
  <div class="timing">
    <CampaignDeadline {deadline} {date} {parts} />
  </div>
  <span class="open-offer">Ver oferta <ArrowUpRight size={19} aria-hidden="true" /></span>
</div>

<style>
  .offer-footer {
    --edge: clamp(13px,5.6cqi,23px);
    display: grid;
    grid-template-columns: minmax(0,1fr) max-content;
    grid-template-areas: 'amount link' 'clock clock';
    box-sizing: border-box;
    min-height: clamp(143px,calc(26cqi + 72px),182px);
    align-content: center;
    align-items: center;
    padding: clamp(13px,5.3cqi,21px) var(--edge);
    gap: clamp(12px,4.7cqi,18px) 6px;
    font: 480 14px/1.2 var(--site-font);
    letter-spacing: -.026em;
    background: var(--deal-paper);
    color: var(--deal-ink);
  }
  .offer-amount {
    grid-area: amount;
    display: grid;
    justify-items: start;
    gap: 5px;
    min-width: 0;
  }
  .previous {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px clamp(6px,3cqi,12px);
    color: var(--deal-soft);
  }
  .offer-amount s {
    font-size: clamp(14px,5cqi,17px);
    text-decoration-color: color-mix(in srgb, var(--deal-ink) 70%, transparent);
    text-decoration-thickness: 1px;
    white-space: nowrap;
  }
  .current { min-width: 0; }
  .offer-amount strong {
    display: block;
    font: 620 clamp(25px,10.6cqi,41px)/1.03 var(--site-font);
    letter-spacing: -.052em;
    overflow-wrap: anywhere;
  }
  .offer-amount strong.long { font-size: clamp(19px,7.6cqi,27px); }
  .open-offer {
    grid-area: link;
    justify-self: end;
    display: inline-flex;
    gap: clamp(6px,3cqi,13px);
    font-size: clamp(12px,4.35cqi,15px);
    font-weight: 530;
    align-items: center;
  }
  .open-offer :global(svg) {
    flex: none;
    background: var(--deal-ink);
    color: var(--deal-paper);
    width: clamp(31px,11cqi,40px);
    height: clamp(31px,11cqi,40px);
    padding: 7px;
    box-sizing: border-box;
    border-radius: 50%;
  }
  .timing {
    grid-area: clock;
    padding-top: clamp(11px,4.4cqi,17px);
    border-top: 1px solid var(--deal-hairline);
  }
  /* Reprise of the savings ticket, adjacent to the crossed-out price. */
  .ticket {
    position: relative;
    padding: 4px 8px 4px 14px;
    mask-image:
      radial-gradient(circle at 0 50%, transparent 2.5px, #000 3px),
      radial-gradient(circle at 100% 50%, transparent 2.5px, #000 3px);
    mask-composite: intersect;
    background: #cb0918;
    border-radius: 3px;
    color: white;
    font: 600 clamp(11px,3.8cqi,14px)/1.05 var(--site-font);
    white-space: nowrap;
  }
  .ticket::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 8px;
    border-left: 1px dashed #ffffffab;
  }
  [data-card='bilhete'] .open-offer { align-self: end; }
  [data-card='dupla'] {
    grid-template-areas: 'amount amount' 'clock link';
    row-gap: 10px;
  }
  [data-card='dupla'] .offer-amount {
    grid-template-columns: auto auto;
    align-items: start;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--deal-hairline);
  }
  [data-card='dupla'] .previous, [data-card='dupla'] .current {
    display: grid;
    align-content: space-between;
    align-self: stretch;
    gap: 6px;
    color: var(--deal-soft);
    font-size: 12px;
  }
  [data-card='dupla'] .current:not(:only-child) { text-align: right; }
  [data-card='dupla'] .current strong { color: var(--deal-ink); }
  [data-card='dupla'] .previous s { font-size: clamp(17px,6.45cqi,24px); }
  [data-card='dupla'] .timing { padding: 0; border: 0; }
  [data-card='dupla'] .open-offer { gap: 4px; }
  [data-card='dupla'] .open-offer :global(svg) {
    width: 20px;
    height: 20px;
    padding: 0;
    color: var(--red);
    background: none;
  }
  @container (max-width: 278px) {
    .open-offer { font-size: 12px; gap: 6px; }
    .offer-amount strong { font-size: 24px; }
    [data-card='bilhete'] .offer-amount { display: contents; }
    [data-card='bilhete'] {
      grid-template-areas: 'before before' 'amount link' 'clock clock';
      row-gap: 8px;
    }
    [data-card='bilhete'] .previous { grid-area: before; }
    [data-card='bilhete'] .current { grid-area: amount; }
  }
  @container (max-width: 283px) {
    [data-card='dupla'] {
      grid-template-areas: 'amount amount' 'clock clock';
    }
    [data-card='dupla'] .open-offer {
      grid-area: clock;
      align-self: start;
      margin-top: -3px;
      font-size: 12px;
    }
  }
  :global(.campaign-link:focus-visible) .open-offer :global(svg) { background: var(--red); color: #fff; }
  @media (hover: hover) {
    :global(.campaign-link:hover) .open-offer :global(svg) { background: var(--red); color: #fff; }
    :global(.campaign-link:hover) [data-card='dupla'] .open-offer :global(svg) { background: none; color: var(--deal-ink); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .open-offer :global(svg) { transition: background-color 420ms ease, color 250ms, rotate 320ms; }
    :global(.campaign-link:focus-visible) .open-offer :global(svg) { rotate: 45deg; }
    @media (hover: hover) {
      :global(.campaign-link:hover) .open-offer :global(svg) { rotate: 45deg; }
    }
  }
</style>
