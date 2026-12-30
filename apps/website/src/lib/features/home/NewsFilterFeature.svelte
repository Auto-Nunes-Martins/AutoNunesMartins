<script lang="ts">
  import { LayoutGrid, RotateCcw } from 'lucide-svelte';
  import type { catalogBrandLinks } from '$lib/catalogBrandLinks';
  import BrandCatalogMenu from './BrandCatalogMenu.svelte';
  import { brandLogo } from '$lib/brandLogos';
  import { sortOptions } from '../catalog/catalog';
  import Select from '../ui/Select.svelte';

  let { brands, years, shortcuts, directory = [], active, reset, brand = $bindable(), order = $bindable(), year = $bindable() }: {
    brands: string[];
    years: number[];
    shortcuts: string[];
    directory?: ReturnType<typeof catalogBrandLinks>;
    active: boolean;
    reset: () => void;
    brand: string;
    order: string;
    year: string;
  } = $props();

  const priorities = Object.entries(sortOptions).map(([value,label]) => ({value, label}));
  const makes = $derived([{ value: '', label: 'Todas as marcas' },
    ...brands.map(value => ({ value, label: value }))]);
  const dates = $derived([{ value: '', label: 'Todos os anos' },
    ...years.map(value => ({ value: String(value), label: String(value) }))]);
</script>

<div class="home-basic-filters" class:directory={directory.length > 0}>
  {#if shortcuts.length}
    <div class="brand-shortcuts" role="group" aria-label="Filtrar por marca">
      {#each shortcuts as name (name)}
        {@const logo = brandLogo(name)}
        <button type="button" aria-label={name} title={name} aria-pressed={brand === name}
          onclick={() => brand = brand === name ? '' : name}>
          {#if logo}
            <img width="34" height="25" alt="" src={logo} loading="lazy"
              onerror={e => e.currentTarget.setAttribute('hidden', '')} />
          {/if}
          <span>{name}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if directory.length}
    <BrandCatalogMenu links={directory} />
  {:else}
  <Select id="home-brand" showBrandLogos label="Marca" value={brand} options={makes}
    onChange={value => brand = value} menuStyle="makes">
    {#snippet optionContent(index)}
      {@const make = makes[index]}
      {@const logo = make?.value && brandLogo(make.value)}
      <span class="symbol">
        {#if !make?.value}
          <LayoutGrid size={17} aria-hidden="true" />
        {:else if logo}
          <img width="22" height="18" src={logo} alt="" onerror={e => e.currentTarget.setAttribute('hidden', '')} />
        {:else}
          <span aria-hidden="true">{make.label.slice(0, 1)}</span>
        {/if}
      </span>
      <span class="option">{make?.label}</span>
    {/snippet}
  </Select>
  {/if}
  <div class="more">
    <div class="criteria">
      <Select id="home-year" label="Ano mínimo" value={year} options={dates}
        onChange={value => year = value} menuStyle="years" />
      <div class="order">
        <Select id="home-sort" label="Ordenar por" value={order} options={priorities}
          onChange={value => order = value} menuStyle="sort" />
      </div>
      <div class="reset" class:expanded={active} inert={!active} aria-hidden={!active}>
          <button type="button" class="home-clear" onclick={event => {
            if (event.detail === 0) document.getElementById('home-brand')?.focus({ preventScroll: true });
            reset();
          }}>
            <RotateCcw size={15} aria-hidden="true" /> Limpar filtros
          </button>
      </div>
    </div>
  </div>
</div>

<style>
  .home-basic-filters {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    --gap: 18px;
    gap: var(--gap) 12px;
    min-width: 0;
  }
  .more, .criteria { display: contents; }
  @media (scripting: none) {
    .directory > :global(:not(details)) { display: none; }
    .directory > :global(details) { grid-column: 1 / -1; }
  }
  @media (min-width: 701px) and (max-width: 1100px) {
    .home-basic-filters.directory { align-items: end; grid-column: 1 / -1; }
  }
  @media (max-width: 700px) and (scripting: enabled) {
    .home-basic-filters.directory { --gap: 10px; padding-bottom: 18px; grid-column: 1 / -1; }
    .directory > :global(details) { grid-column: 1 / -1; }
    .directory .order { grid-column: auto; }
    /* Brand links stay in the flow. Only the optional fields unfold. */
    .directory .more {
      display: grid;
      grid-column: 1 / -1;
      grid-template-rows: 0fr;
      margin-top: calc(-1 * var(--gap));
      visibility: hidden;
      opacity: 0;
      pointer-events: none;
    }
    .directory .criteria {
      min-height: 0;
      overflow: clip;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 12px;
      align-items: end;
    }
    .criteria > :global(.site-select), .criteria .order { margin-top: 16px; }
    :global(#news-options.expanded) .directory .more {
      grid-template-rows: 1fr;
      visibility: visible;
      opacity: 1;
      pointer-events: auto;
    }
    :global(#news-options.expanded) .criteria:has(:global(.select-list)), .criteria:focus-within { overflow: visible; }
    @media (prefers-reduced-motion: no-preference) {
      .directory .more {
        transition: grid-template-rows 360ms cubic-bezier(.25,.65,.25,1), opacity 180ms ease, visibility 360ms;
      }
      :global(#news-options.expanded) .directory .more { transition-delay: 0ms, 75ms, 0ms; }
    }
  }
  /* Atalhos alone pairs a native link disclosure with the two local selects. */
  .directory {
    --menu-paper: #19191c;
    --menu-line: color-mix(in srgb, var(--text) 20%, transparent);
    --menu-active: color-mix(in srgb, var(--text) 36%, transparent);
    --menu-hover: color-mix(in srgb, var(--text) 7%, transparent);
    --menu-shadow: 0 10px 24px -8px #0007;
    --menu-font: 13px;
    --menu-inset: 11px;
  }
  :global(html[data-theme='light']) .directory {
    --menu-paper: #fbfbf9;
    --site-panel-bg: #fdfdfb;
    --menu-shadow: 0 10px 24px -8px #15151930;
  }
  :global(#news-options) .directory :global(:is(summary, .select-trigger)) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    box-sizing: border-box;
    gap: 5px;
    padding: 9px var(--menu-inset);
    min-height: 44px;
    border: 1px solid var(--menu-line);
    border-radius: 9px;
    background: var(--site-panel-bg);
    color: var(--text);
    font: 480 var(--menu-font)/1.35 var(--site-font);
    letter-spacing: -.018em;
  }
  :global(#news-options) .directory :global(:is(summary, .select-trigger) > svg) {
    flex-shrink: 0;
    color: var(--muted);
    transform: none;
  }
  :global(#news-options) .directory :global(:is(details[open] summary, .open .select-trigger)) {
    background: var(--menu-paper);
    border-color: var(--menu-active);
  }
  :global(#news-options) .directory :global(:is(details[open] summary, .open .select-trigger) > svg) {
    color: var(--text);
    transform: rotate(180deg);
  }
  :global(#news-options) .directory :global(:is(details ul, .select-list)) {
    box-sizing: border-box;
    padding: 5px;
    gap: 2px 8px;
    color: var(--text);
    background: var(--menu-paper);
    border: 1px solid var(--menu-line);
    border-radius: 9px;
    box-shadow: var(--menu-shadow);
    scrollbar-width: thin;
    scrollbar-color: var(--menu-active) transparent;
    overscroll-behavior: auto;
  }
  :global(#news-options) .directory :global(:is(details:not(.above) ul, .select-list:not(.above))) {
    top: calc(100% + 6px);
  }
  :global(#news-options) .directory :global(.select-list.above) {
    bottom: calc(44px + 6px);
  }
  :global(#news-options) .directory :global(:is(details a, .select-list button)) {
    box-sizing: border-box;
    min-height: 42px;
    padding: 7px 8px;
    gap: 5px;
    border: 0;
    border-radius: 5px;
    color: var(--text);
    font: 460 var(--menu-font)/1.35 var(--site-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.018em;
    background: transparent;
    box-shadow: none;
    outline: none;
  }
  :global(#news-options) .directory :global(.select-list button > span) { transform: none; }
  :global(#news-options) .directory :global(.select-list button[aria-selected='true']) {
    font-weight: 580;
    background: var(--menu-hover);
  }
  :global(#news-options) .directory :global(:is(summary, .select-trigger):focus-visible) {
    outline: 2px solid var(--red);
    outline-offset: 2px;
  }
  :global(#news-options) .directory :global(:is(details a:focus-visible, .select-list:not(:has(button:hover)) button.highlighted:not([aria-selected='true']))) {
    background: var(--menu-hover);
    outline: 1px solid var(--muted);
    outline-offset: -1px;
  }
  @media (hover: hover) {
    :global(#news-options) .directory :global(:is(summary, .select-trigger):hover) {
      border-color: var(--menu-active);
    }
    :global(#news-options) .directory :global(:is(details a, .select-list button):hover) {
      background: var(--menu-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    :global(#news-options) .directory :global(:is(summary, .select-trigger, details a, .select-list button)) {
      transition: background-color 150ms, border-color 150ms;
    }
    :global(#news-options) .directory :global(:is(summary, .select-trigger) > svg) {
      transition: transform 210ms cubic-bezier(.22,.7,.25,1), color 140ms;
    }
  }
  @media (max-width: 700px) {
    .directory { --menu-font: clamp(12px, 3.35vw, 13px); --menu-inset: 8px; }
    :global(#news-options) .directory :global(:is(details a, .select-list button)) {
      min-height: 44px;
      padding-inline: 6px;
    }
  }
  .symbol {
    display: grid;
    place-items: center;
    width: 23px;
    flex-shrink: 0;
    color: var(--muted);
  }
  .option { flex: 1; }
  .order { min-width: 0; }
  .reset {
    grid-column: 1 / -1;
    height: 0;
    overflow: clip;
    opacity: 0;
    visibility: hidden;
  }
  .reset.expanded {
    height: 44px;
    opacity: 1;
    visibility: visible;
  }
  .home-clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    color: var(--muted);
    gap: 7px;
    font: 510 13px/1.2 var(--site-font);
    letter-spacing: -.015em;
    min-height: 44px;
    padding: 0;
    border: 0;
    cursor: pointer;
  }
  .brand-shortcuts {
    display: grid;
    gap: 6px;
    grid-template-columns: repeat(3, minmax(0,1fr));
    grid-column: 1/-1;
  }
  .brand-shortcuts button {
    display: grid;
    place-items: center;
    align-content: center;
    min-height: 50px;
    border-radius: 8px;
    background: var(--site-panel-bg);
    border: 1px solid var(--line);
    color: var(--text);
    font: 500 11px/1.2 var(--site-font);
    padding: 5px;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
  img { object-fit: contain; max-width: 100%; }
  .brand-shortcuts img:not([hidden]) + span { display: none; }
  :global(html[data-theme='dark']) img { filter: invert(1); }
  .brand-shortcuts button[aria-pressed='true'] {
    border-color: var(--red);
    background-color: color-mix(in srgb, var(--red) 6%, var(--site-panel-bg));
  }
  button.home-clear:focus-visible { outline-offset: -2px; }
  button:focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    .brand-shortcuts button[aria-pressed='false']:hover { border-color: var(--muted); }
    .home-clear:hover { color: var(--text); }
  }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 140ms, border-color 170ms, background-color 170ms; }
    .reset {
      transition: height 290ms cubic-bezier(.22,.7,.25,1),
        opacity 140ms, visibility 0s 290ms;
    }
    .reset.expanded { transition-delay: 0s, 90ms, 0s; }
    .home-clear { transition: transform 290ms cubic-bezier(.22,.7,.25,1),color 140ms; }
    .reset:not(.expanded) .home-clear { transform: translateY(-8px); }
  }
  @media (max-width: 1100px) {
    .brand-shortcuts { grid-template-columns: repeat(6,minmax(0,1fr)); }
    .home-basic-filters { grid-template-columns: repeat(3,minmax(0, 1fr)); --gap: 12px; }
  }
  @media (max-width: 700px) {
    .home-basic-filters { grid-template-columns: repeat(2, minmax(0,1fr)); --gap: 14px; padding-bottom: 22px; }
    .order { grid-column: 1 / -1; }
    .reset { text-align: center; }
    .brand-shortcuts button { min-height: 44px; padding-inline: 3px; }
  }
  /* A missing logo must leave room for the name, including compound makes. */
  .brand-shortcuts:has(:global(img[hidden]), :global(span:only-child)) {
    grid-template-columns: repeat(auto-fit, minmax(min(88px, 100%), 1fr));
  }
  .brand-shortcuts button:has(:global(img[hidden]), :global(span:only-child)) {
    letter-spacing: -.02em;
    padding-inline: 2px;
  }
</style>
