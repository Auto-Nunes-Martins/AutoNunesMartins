<script lang="ts">
  import { Printer, ArrowUpRight, Info } from 'lucide-svelte';
  import { registrationFormUrl, warrantyFormUrl } from '$lib/vehicles/registrationForm';

  let { printWarranty }: { printWarranty: () => void } = $props();
</script>

<div class="print-options" role="group" aria-label="Imprimir documentos">
  <h3><Printer size={15} aria-hidden="true" />Modelos para impressão</h3>
  <a href={registrationFormUrl} target="_blank" rel="noopener noreferrer"
    aria-label="Imprimir requerimento de registo automóvel">
    <span>Registo automóvel<small>PDF do IRN</small></span>
    <ArrowUpRight size={17} aria-hidden="true" />
  </a>
  <button type="button" aria-label="Imprimir garantia do stand" onclick={printWarranty}>
    <span>Garantia do stand<small>{warrantyFormUrl ? 'Pré-visualizar e imprimir' : 'PDF por configurar'}</small></span>
    {#if warrantyFormUrl}<Printer size={16} aria-hidden="true" />{:else}<Info size={16} aria-hidden="true" />{/if}
  </button>
</div>

<style>
  .print-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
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
    justify-content: space-between;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    text-align: left;
    text-decoration: none;
    color: var(--color-text);
    font: 550 13px/1.4 var(--font-sans);
    cursor: pointer;
  }
  @container (min-width: 681px) and (max-width: 890px) {
    .print-options { grid-template-columns: 1fr; }
  }
  @container (max-width: 335px) {
    .print-options { grid-template-columns: 1fr; }
  }
  @container (min-width: 336px) and (max-width: 400px) {
    :is(a, button) :global(svg) { display: none; }
    a, button { padding: 8px; }
  }
  small {
    display: block;
    margin-top: 2px;
    color: var(--color-text-muted);
    font: 400 12px/1.4 var(--font-sans);
  }
  :is(a, button) :global(svg) { flex-shrink: 0; color: var(--color-text-muted); }
  :is(a, button):is(:hover, :focus-visible) {
    border-color: var(--color-text-muted);
    background: color-mix(in srgb, var(--color-text) 5%, var(--color-bg-2));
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
  @media (prefers-reduced-motion: no-preference) {
    a, button { transition: background-color 200ms ease, border-color 200ms ease; }
    a :global(svg) { transition: translate 220ms var(--ease-brand); }
    a:hover :global(svg) { translate: 2px -2px; }
  }
</style>
