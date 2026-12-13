<script lang="ts">
  import { Printer, ArrowUpRight, Info } from 'lucide-svelte';
  import { registrationFormUrl, warrantyFormUrl } from '$lib/vehicles/registrationForm';

  let { printWarranty, compact = false }: { printWarranty: () => void; compact?: boolean } = $props();
</script>

{#snippet paper(available: boolean)}
  <svg class="paper" class:empty={!available} viewBox="0 0 30 36" width="30" height="36" aria-hidden="true">
    <path d="M4 1h14l10 10v21a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z" />
    <path class="fold" d="M18 1v7a3 3 0 0 0 3 3h7" />
    {#if available}
      <text x="14.5" y="27" text-anchor="middle">PDF</text>
    {:else}
      <path d="M7 20h15M7 25h10" stroke-linecap="round" />
    {/if}
  </svg>
{/snippet}

<div class="print-options" class:compact role="group" aria-label="Imprimir documentos">
  <h3>{#if !compact}<Printer size={15} aria-hidden="true" />{/if}Modelos para impressão</h3>
  <a href={registrationFormUrl} target="_blank" rel="noopener noreferrer"
    aria-label="Imprimir requerimento de registo automóvel">
    {@render paper(true)}
    <span>Registo automóvel<small>Requerimento do IRN</small></span>
    <ArrowUpRight size={16} aria-hidden="true" />
  </a>
  <button type="button" class:unconfigured={!warrantyFormUrl} aria-haspopup="dialog"
    aria-label={warrantyFormUrl ? 'Imprimir garantia do stand' : 'Garantia do stand, modelo por configurar'} onclick={printWarranty}>
    {@render paper(!!warrantyFormUrl)}
    <span>Garantia do stand<small>{warrantyFormUrl ? 'Pré-visualizar e imprimir' : 'Por configurar'}</small></span>
    {#if warrantyFormUrl}<Printer size={16} aria-hidden="true" />{:else}<Info size={16} aria-hidden="true" />{/if}
  </button>
</div>

<style>
  .print-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 12px;
    min-width: 0;
    padding-inline-start: 20px;
    border-inline-start: 1px solid var(--color-border);
  }
  h3, a, button {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  h3 {
    grid-column: 1 / -1;
    margin: 0;
    font: 550 13px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  a, button {
    min-width: 0;
    min-height: 52px;
    width: 100%;
    gap: 10px;
    padding: 6px 8px;
    margin-inline-start: -8px;
    border: none;
    border-radius: var(--radius-btn);
    background: transparent;
    text-align: left;
    text-decoration: none;
    color: var(--color-text);
    font: 550 13px/1.4 var(--font-sans);
    cursor: pointer;
  }
  .unconfigured { color: var(--color-text-muted); }
  .paper {
    flex: none;
    fill: color-mix(in srgb, var(--color-text) 84%, var(--color-text-muted));
  }
  .paper .fold { fill: var(--color-text-muted); }
  .paper text {
    fill: var(--color-bg-0);
    font: 800 9px var(--font-sans);
    letter-spacing: -.025em;
  }
  .paper.empty, .paper.empty .fold {
    fill: none;
    stroke: var(--color-text-muted);
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
  a > :global(svg:last-child), button > :global(svg:last-child) {
    flex: none;
    margin-inline-start: auto;
    color: var(--color-text-muted);
  }
  @container (681px <= width <= 930px) or (max-width: 439px) {
    .print-options { grid-template-columns: 1fr; }
  }
  small {
    display: block;
    margin-top: 3px;
    color: var(--color-text-muted);
    font: 400 12px/1.4 var(--font-sans);
  }
  :is(a, button):is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
    color: var(--color-text);
  }
  :is(a, button):focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }
  @container (max-width: 680px) {
    .print-options {
      border-inline-start: 0;
      padding-inline-start: 0;
      border-top: 1px solid var(--color-border);
      padding-top: 16px;
    }
  }
  .print-options.compact {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    padding: 0;
    border: 0;
  }
  .compact h3 {
    font: 600 14px/20px var(--font-sans);
    color: var(--color-text);
    margin-bottom: 10px;
  }
  .compact :is(a, button) {
    position: relative;
    min-height: 62px;
    padding: 10px;
    margin-inline: -10px;
    width: calc(100% + 20px);
    gap: 13px;
    box-shadow: none;
    border-radius: var(--crm-field-radius);
  }
  .compact button::before {
    content: '';
    position: absolute;
    inset: 0 10px auto;
    height: 1px;
    background: var(--color-border);
  }
  .compact .paper { width: 26px; height: 32px; }
  .compact :is(a,button):is(:hover,:focus-visible) > :global(svg:last-child) { color: var(--color-text); }
  .compact :is(a,button):focus-visible { outline-offset: -2px; }
  .compact:has(:is(a,button):is(:hover,:focus-visible)) button::before { opacity: 0; }
  @media (prefers-reduced-motion: no-preference) {
    .compact button::before { transition: opacity 180ms ease; }
    a, button { transition: background-color 180ms ease, color 180ms ease; }
    .paper, a > :global(svg:last-child) { transition: translate 220ms var(--ease-brand); }
    a:hover > :global(svg:last-child) { translate: 2px -2px; }
    :is(a,button):not(.unconfigured):is(:hover,:focus-visible) .paper { translate: 0 -2px; }
  }
</style>
