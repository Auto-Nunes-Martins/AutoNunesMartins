<script lang="ts">
  import { onMount } from 'svelte';
  import Select from '../../ui/Select.svelte';
  import { brandLogo } from '$lib/brandLogos';
  import { ArrowUpRight, ChevronDown, Tag } from 'lucide-svelte';
  import { goto } from '$app/navigation';
  import { vehicleName, type PublicCatalog } from '$lib/publicVehicles';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import { heroSearchUrl } from './heroSearch';

  let { brands, models, sheet = false, onclose }: {
    sheet?: boolean;
    onclose?: () => void;
    brands: PublicBrandDirectory['brands'];
    models: PublicCatalog['facets']['models'];
  } = $props();
  const groups = $derived(brands.map(({ value }) => ({
    name: value,
    models: models.filter((model) => model.brand === value && model.count > 0),
  })));

  const prices = [5000, 7500, 10000, 12500, 15000, 17500, 20000, 25000, 30000, 35000, 40000, 50000, 60000, 75000, 100000, 125000, 150000];
  const euros = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });

  let ready = $state(false);
  let vehicle = $state('');
  let limit = $state('');
  const vehicles = $derived([
    { value: '', label: 'Marca ou modelo', model: '' },
    ...groups.flatMap((group) => [
      { value: group.name, label: group.name, model: '' },
      ...group.models.map((item) => ({
        value: group.name + ' ' + item.value,
        label: vehicleName(group.name, item.value),
        model: item.value,
        selection: item,
      })),
    ]),
  ]);
  const budgets = [
    { value: '', label: 'Preço máximo' },
    ...prices.map((p) => ({ value: String(p), label: euros.format(p) + ' €' })),
  ];
  onMount(() => { ready = true; });

  function search(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const query = String(fields.get('q') ?? '');
    const option = vehicles.find((entry) => entry.value === query);
    const selection = option && 'selection' in option ? option.selection : query;
    onclose?.();
    void goto(heroSearchUrl(selection, String(fields.get('preco_max') ?? ''), brands));
  }
</script>

<form class:sheet action="/viaturas" method="get" role="search" aria-label="Pesquisar viaturas" onsubmit={search}>
  <div class="filters">
    {#if ready}
      <div class="query">
        <Select id={sheet ? "filter-vehicle" : "showcase-vehicle"} label="Marca ou modelo" hideLabel name="q" value={vehicle}
          heroSearch={sheet ? 'sheet' : 'inline'} options={vehicles} onChange={(v) => vehicle = v} boundary={sheet ? "dialog" : "[data-home-hero]"} placement="below">
          {#snippet optionContent(i)}
            {@const item = vehicles[i]!}
            {#if !item.value}
              <span class="reset">Todas as marcas</span>
            {:else if 'selection' in item && item.selection}
              {@const make = item.selection.brand}
              <span class="model"><span>{make}</span> <b>{item.label.slice(make.length).trimStart()}</b></span>
            {:else}
              {@const logo = brandLogo(item.value)}
              <span class="brand">
                <span class="logo">{#if logo}<img src={logo} alt="" width="29" height="22" />{/if}</span>
                <span>{item.label}<span class="sr"> Todos os modelos</span></span>
              </span>
            {/if}
          {/snippet}
        </Select>
      </div>
      <div class="budget">
        <Select id={sheet ? "filter-price" : "showcase-price"} label="Preço máximo" hideLabel name="preco_max" value={limit}
          heroSearch={sheet ? 'sheet' : 'inline'} options={budgets} onChange={(v) => limit = v} boundary={sheet ? "dialog" : "[data-home-hero]"} placement="below">
          {#snippet optionContent(i)}
            {#if i === 0}<span class="reset">Sem limite</span>
            {:else}<span class="amount"><small>Até</small> {budgets[i]!.label}</span>{/if}
          {/snippet}
        </Select>
      </div>
    {:else}
    <label class="query">
      <select name="q" aria-label="Marca ou modelo">
        <option value="">Marca ou modelo</option>
        {#each groups as group (group.name)}
          <optgroup label={group.name}>
            <option value={group.name}>Todos os {group.name}</option>
            {#each group.models as model}
              <option value={group.name + ' ' + model.value}>{group.name} {model.value}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
      <ChevronDown size={18} aria-hidden="true" />
    </label>
    <label class="budget">
      <select name="preco_max" aria-label="Preço máximo">
        <option value="">Preço máximo</option>
        {#each prices as price}
          <option value={price}>{euros.format(price)} €</option>
        {/each}
      </select>
      <ChevronDown size={18} aria-hidden="true" />
    </label>
    {/if}
  </div>
  <div class="actions">
    <button type="submit">Ver viaturas <ArrowUpRight size={20} aria-hidden="true" /></button>
    <a class="deals" onclick={onclose} href="#campanhas"><Tag size={17} aria-hidden="true" /> Ver campanhas</a>
  </div>
</form>

<style>
  form {
    width: min(100%, 638px);
    margin-top: clamp(24px, 2.7vw, 44px);
    font-size: clamp(14px, 2.67cqi, 17px);
    color: #fff;
    --field-height: clamp(50px, 9.5cqi, 62px);
  }
  .filters {
    display: grid;
    grid-template-columns: minmax(0, 1.27fr) minmax(0, 1fr);
    gap: clamp(8px, .75vw, 14px);
  }
  label {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
    height: var(--field-height);
    background: rgb(13 14 16 / 79%);
    border: 1px solid #ffffff4d;

    border-radius: 6px;
    transition: background 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
  }
  label:hover { background: #191a1dec; border-color: #ffffff99; }
  label:focus-within { border-color: #fff; box-shadow: inset 0 0 0 1px #ffffff80; background: #151619; }
  label :global(svg) { position: absolute; pointer-events: none; right: 15px; }
  select {
    margin: 0;
    width: 100%;
    height: 100%;
    min-width: 0;
    border: 0;
    outline: none;
    color: inherit;
    background: transparent;
    font: inherit;
    font-weight: 450;
    letter-spacing: -.025em;
    appearance: none;
    color-scheme: dark;
  }
  select { text-overflow: ellipsis; padding: 0 35px 0 16px; cursor: pointer; }
  optgroup, option { color: white; background: #161719; }
  .filters { --site-gray-surface: #151619; }
  .filters > div { min-width: 0; }
  .filters :global(.select-trigger) {
    background: #101113eb;
    border: 1px solid #ffffff50;
    height: var(--field-height);
    padding: 0 clamp(10px,1.1vw,18px);
    border-radius: 6px;
    font: inherit;
    font-weight: 500;
    letter-spacing: -.025em;
    color: white;
    gap: 6px;
  }
  .filters :global(.select-trigger svg) { color: #d3d4d7; }
  .filters :global(.open .select-trigger), .filters :global(.select-trigger:focus-visible) {
    background: #1b1c20;
    border-color: #ffffffa6;
  }
  .filters :global(.open .select-trigger svg) { color: #fff; }
  .filters :global(.select-trigger:focus-visible) { outline: 2px solid #fff; outline-offset: 3px; }
  .filters :global(.site-select) { gap: 0; }
  .filters :global(.site-select:has(.select-list)) { z-index: 29; }
  .filters :global(.site-select.open) { z-index: 30; }
  .filters :global(.site-select:not(.open) .select-list button) { pointer-events: none; }
  .filters :global(.site-select .select-list) {
    top: calc(100% + 7px);
    width: 100%;
    --menu-paper: #17181b;
    /* The lower edge fades only while there are more options below. */
    background:
      linear-gradient(var(--menu-paper), var(--menu-paper)) bottom / 100% 12px no-repeat local,
      linear-gradient(transparent, #0007) bottom / 100% 8px no-repeat scroll,
      var(--menu-paper);
    color: #fafafa;
    border: 1px solid #ffffff36;
    border-radius: 9px;
    padding: 5px;
    scrollbar-width: thin;
    scrollbar-color: #55575d transparent;
    box-shadow: 0 16px 38px #0005, 0 3px 8px #0003;
    scroll-padding-block: 5px;
    transform-origin: center top;
  }
  .filters .budget :global(.select-list) { left: auto; right: 0; width: max(100%, 185px); }
  .filters :global(.select-list button) {
    position: relative;
    color: #f5f5f6;
    font: 475 15px/1.26 var(--site-font);
    letter-spacing: -.02em;
    padding: 8px 30px 8px 11px;
    border-radius: 5px;
    min-height: 44px;
    box-shadow: none;
  }
  .filters :global(.select-list button svg) {
    position: absolute;
    right: 9px;
    color: #ff626b;
    stroke-width: 2.4;
  }
  .filters :global(.select-list button[aria-selected=true]) { background: #ffffff0c; }
  .filters :global(.select-list button.highlighted:not([aria-selected=true])) {
    background: #ffffff18;
    box-shadow: inset 2px 0 #f32635;
  }
  .query :global(.select-list button.highlighted:not([aria-selected=true])) { box-shadow: none; }
  .query :global(.select-list button):has(.brand) { border-radius: 6px; }
  .query :global(.select-list button):has(.brand)::before {
    content: '';
    position: absolute;
    inset: 0 10px auto;
    border-top: 1px solid #ffffff13;
  }
  .brand, .amount { display: flex; align-items: center; flex: 1; min-width: 0; }
  .brand { gap: 11px; font-weight: 630; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .brand > span:last-child { min-width: 0; overflow-wrap: anywhere; }
  .logo { width: 29px; flex: none; display: inline-flex; align-items: center; justify-content: center; }
  .logo img { object-fit: contain; filter: brightness(0) invert(1); }
  .amount small { color: #b7bac2; font-size: 12px; font-weight: 430; letter-spacing: -.012em; }
  .model b { display: inline-block; font-weight: 540; max-width: 100%; }
  .model { padding-left: 40px; line-height: 1.35; }
  .model span { font-size: .94em; color: #b9bbc1; font-weight: 430; margin-right: 1px; }
  .amount { justify-content: space-between; font-variant-numeric: tabular-nums; gap: 8px; }
  .reset { font-size: 14px; color: #e2e3e7; }
  @media (hover: hover) {
    .filters :global(.select-trigger:hover) { background: #1b1c20; border-color: #ffffffa6; }
    .filters :global(.select-list button:hover) { background: #ffffff17; }
    .query :global(.select-list button:hover) { background: #ffffff1b; box-shadow: none; }
    .query :global(.select-list:hover button.highlighted:not(:hover):not([aria-selected=true])) { background: transparent; }
  }
  @media (prefers-reduced-motion: no-preference) {
    /* Keep fractional text and icon positions on the same composited layer
       through the final transform frame. The list unmounts after its outro. */
    form:not(.sheet) .filters :global(.select-list) { will-change: transform, opacity; }
    .filters :global(.select-trigger) { transition: background-color 180ms ease, border-color 180ms ease; }
    .filters :global(.select-trigger svg) { transition: transform 210ms cubic-bezier(.2,.7,.25,1), color 180ms; }
    .filters :global(.select-list button) { transition: background-color 130ms ease; }
  }
  @media (prefers-reduced-motion: reduce) {
    .filters :global(.select-trigger), .filters :global(.select-trigger svg) { transition: none; }
  }
  @media (max-width: 380px), (min-width: 701px) and (max-width: 850px) {
    .filters :global(.select-trigger) { padding-inline: 8px; font-size: 13px; gap: 3px; }
  }
  @media (max-width: 354px) {
    .filters { grid-template-columns: 1.14fr 1fr; }
    .filters :global(.select-trigger) { font-size: 12px; padding-inline: 5px; }
  }
  .actions { display: flex; gap: clamp(16px,2.4vw,40px); margin-top: clamp(14px, 2.8cqi, 24px); align-items: center; }
  form .actions button, form .deals {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    min-height: 46px;
    cursor: pointer;
    letter-spacing: -.025em;
    border: none;
    white-space: nowrap;
    font-weight: 600;
  }
  form .actions button {
    background: var(--red, #e30613);
    border-radius: 7px;
    color: #fff;
    padding: 0 clamp(20px,1.8vw,32px);
    height: var(--field-height);
    gap: clamp(24px,3vw,54px);
    font-size: 1.04em;
    transition: background 160ms ease;
  }
  @media (701px <= width <= 1000px) and (aspect-ratio > 4/5) {
    .filters .budget :global(.site-select .select-list) { width: 100%; }
    .filters :global(.select-list button) { padding-inline: 7px 21px; font-size: 13px; }
    .filters :global(.select-list button svg) { right: 4px; }
    .brand { gap: 7px; }
    .model { padding-left: 0; }
  }
  form .actions button:hover { background: #c80612; }
  form .deals { gap: 9px; text-shadow: 0 1px 5px #000; }
  form .deals:hover { text-decoration: underline; text-underline-offset: 5px; }
  :global(main:not(:has(#campanhas))) form .deals { display: none; }
  @media (prefers-reduced-motion: no-preference) {
    button :global(svg) { transition: transform 200ms ease; }
    button:is(:hover, :focus-visible) :global(svg) { transform: translate(2px,-2px); }
  }
  @media (max-width: 1000px) {
    label :global(svg) { right: 8px; width: 15px; }
    select { padding-inline: 10px 23px; }
    form { font-size: 13px; --field-height: 46px; }
    form .actions button { gap: 14px; padding-inline: 16px; }
    .actions { gap: 18px; margin-top: 12px; }
  }
  @media (max-width: 700px) {
    form { width: 100%; margin-top: 20px; font-size: 14px; }
    select { font-size: 14px; }
  }
  @media (max-width: 380px), (min-width: 701px) and (max-width: 810px) {
    select { font-size: 13px; }
    .filters { grid-template-columns: 1.1fr 1fr; gap: 7px; }
    .actions { gap: 13px; }
    form .actions button { padding-inline: 13px; gap: 10px; }
    form .deals { gap: 6px; font-size: 13px; }
  }
  @media (forced-colors: active) {
    label:focus-within { outline: 2px solid Highlight; }
  }
  @media (max-width: 700px), (701px <= width <= 1000px) and (max-aspect-ratio: 4/5) {
    form { width: 100%; --field-height: clamp(48px, 10cqi, 60px); font-size: clamp(14px, 3.9cqi, 17px); }
    .actions { display: grid; grid-template-columns: minmax(0, 1.27fr) minmax(0, 1fr); gap: 8px; }
    .actions:not(:has(.deals)), :global(main:not(:has(#campanhas))) .actions { grid-template-columns: 1fr; }
    form .actions button { gap: 12px; }
    form .deals { font-size: clamp(12px, 3.7cqi, 16px); gap: 6px; }
  }
  @media (701px <= width <= 1000px) and (max-aspect-ratio: 4/5) {
    .filters { grid-template-columns: minmax(0, 1.27fr) minmax(0, 1fr); gap: 8px; }
    .filters :global(.select-trigger) { font-size: 16px; padding-inline: 14px; }
  }
  @media (max-width: 380px) {
    .actions { grid-template-columns: 1.1fr 1fr; gap: 7px; }
    form .actions button { gap: 8px; padding-inline: 8px; }
  }
  @media (max-width: 700px) {
    form:not(.sheet) { display: none; }
    .sheet { margin-top: 12px; font-size: 16px; color: var(--ink); }
    .sheet .filters { --site-gray-surface: var(--control); }
    .sheet .deals { color: inherit; text-shadow: none; }
    .sheet .filters, .sheet .actions { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .sheet .filters :global(.site-select .select-trigger) {
      font-size: 16px;
      min-height: 52px;
      padding-inline: 16px;
      border-radius: 9px;
      border-color: var(--edge);
      background: var(--control);
      color: var(--ink);
    }
    .sheet .filters :global(.select-trigger svg) { color: inherit; }
    .sheet .filters :global(.open .select-trigger) { border-color: currentColor; }
    .sheet .filters :global(.select-trigger:focus-visible) { outline-color: currentColor; }
    :global(html[data-theme='light']) .sheet .filters :global(.site-select .select-list) {
      --menu-paper: #fff;
      border-color: var(--edge);
    }
    :global(html[data-theme='light']) .sheet .filters :global(.select-list button) { color: var(--ink); }
    :global(html[data-theme='light']) .sheet .filters :global(.select-list button:is([aria-selected=true],.highlighted,:hover)) { background: var(--soft); }
    :global(html[data-theme='light']) .sheet .filters :global(.select-list button):has(.brand)::before { border-color: var(--soft); }
    :global(html[data-theme='light']) .sheet .logo img { filter: brightness(0); }
    :global(html[data-theme='light']) .sheet :is(.reset,.model span,.amount small) { color: #56565c; }
    .sheet .filters :global(.site-select .select-list) {
      position: relative;
      top: auto;
      width: 100%;
      max-height: 232px !important;
      margin-top: 8px;
      --menu-paper: #111215;
      box-shadow: none;
      border-color: #ffffff30;
    }
    @media (max-height: 631px) {
      .sheet .filters :global(.site-select .select-list) { max-height: 188px !important; }
    }
    @media (max-height: 584px) {
      .sheet .filters :global(.site-select .select-list) { max-height: 144px !important; }
    }
    .sheet .actions { margin-top: 24px; gap: 6px; }
    .sheet .actions button { height: 52px; justify-content: space-between; padding-inline: 18px; border-radius: 9px; }
    .sheet .deals { font-size: 14px; }
  }
</style>
