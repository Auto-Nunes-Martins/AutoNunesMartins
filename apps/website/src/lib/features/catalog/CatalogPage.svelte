<script lang="ts">
  import { stagedVehicles } from '$lib/features/catalog/stagedVehicles.svelte';
  import { photoGroup } from '$lib/features/catalog/photoGroup';
  import PreferredBrandImage from '$lib/components/PreferredBrandImage.svelte';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import type { Snippet } from 'svelte';
  import { tick, onDestroy } from 'svelte';
  import { page, navigating } from '$app/stores';
  import { goto, beforeNavigate } from '$app/navigation';
  import { ArrowLeft, ArrowRight, CarFront, ChevronDown, SlidersHorizontal, TriangleAlert, X } from 'lucide-svelte';
  import {
    hasCatalogSelection,
    publicCard,
    publicCatalogSeo,
    formatVehiclePrice,
    fuelLabels,
    type PublicCard,
    type PublicStock,
  } from '$lib/publicVehicles';
  import Select from '../ui/Select.svelte';
  import StockNotice from './StockNotice.svelte';
  import CatalogEditorial from './CatalogEditorial.svelte';
  import { catalogSummary } from '$lib/catalogIntro';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import { catalogSticky } from './catalogSticky';
  import { catalogInputErrors } from './catalogFilters';
  import { sortOptions, catalogUrl } from './catalog';
  import {
    canClearCatalog,
    catalogUiLabels as filterLabels,
    catalogUiParams,
    catalogYearOptions,
    splitCatalogParams,
  } from '$lib/catalogUiFilters';
  type FilterKey = keyof typeof filterLabels;

  let {
    card,
    stock,
    brandDirectory = { status: 'unavailable', brands: [] },
  }: {
    card: Snippet<[PublicCard, number]>;
    stock: PublicStock;
    brandDirectory?: PublicBrandDirectory;
  } = $props();
  const params = $derived($page.url.searchParams);
  let draftQuery = $state<string | null>(null);
  let updating = $state(false);
  let pendingPage = $state<number | null>(null);
  let resultsGrid = $state<HTMLDivElement>();
  let navigationError = $state('');
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let requestVersion = 0;
  const formParams = $derived(new URLSearchParams(draftQuery ?? params.toString()));
  const catalogQuery = $derived(splitCatalogParams(formParams));
  const canClear = $derived(canClearCatalog(catalogQuery.filters));
  const inputErrors = $derived(catalogInputErrors(catalogQuery.filters));
  const busy = $derived(updating || pendingPage !== null || !!$navigating);
  const results = $derived({
    ...stock.catalog,
    pages: stock.catalog.totalPages,
    items: stock.catalog.items.map(publicCard),
  });
  stagedVehicles(() => results.items, () => resultsGrid);
  // Only an applied, valid search can turn the notice into the empty result.
  const emptySearch = $derived(stock.status === 'ready' && results.total === 0 &&
    hasCatalogSelection(params) && (brandDirectory.status !== 'ready' || brandDirectory.brands.length > 0));
  const showNotice = $derived(stock.status === 'ready' && (results.items.length > 0 || emptySearch));
  const brands = $derived(stock.catalog.facets.brands.map((item) => item.value));
  const fuels = $derived(
    stock.catalog.facets.fuels.map((item) => ({
      value: item.value,
      label: fuelLabels[item.value as keyof typeof fuelLabels] ?? item.value,
    })),
  );
  const brand = $derived(formParams.get('marca') ?? '');
  const years = $derived(
    catalogYearOptions(
      $page.data.catalogYearRange ?? stock.catalog.facets.year,
      formParams.get('ano_min') ?? '',
    ),
  );
  const active = $derived(
    (Object.keys(filterLabels) as FilterKey[]).filter((key) => formParams.get(key)),
  );
  const seo = $derived(publicCatalogSeo(params, $page.url.origin, stock));
  const pageNumbers = $derived(
    Array.from(
      { length: Math.min(7, results.pages) },
      (_, i) => Math.max(1, Math.min(results.page - 3, results.pages - 6)) + i,
    ),
  );
  let filtersOpen = $state(false);
  let resultsHeading: HTMLHeadingElement;
  let filterToggle: HTMLButtonElement;
  let filterHeading: HTMLHeadingElement;
  function filterValue(key: FilterKey) {
    const value = formParams.get(key) ?? '';
    if (key === 'preco_max' && /^\d+(?:\.\d{1,2})?$/.test(value) && Number.isFinite(Number(value))) return formatVehiclePrice(value);
    if (key === 'combustivel') return fuelLabels[value as keyof typeof fuelLabels] ?? value;
    return value;
  }
  function resetDraft() {
    pendingPage = null;
    clearTimeout(debounce);
    requestVersion += 1;
    draftQuery = null;
    updating = false;
    navigationError = '';
  }
  beforeNavigate((navigation) => {
    // Back/forward and actual links win over unfinished typing; never replay a stale timer.
    if (navigation.type !== 'goto' || navigation.to?.url.pathname !== $page.url.pathname)
      resetDraft();
  });
  onDestroy(() => {
    clearTimeout(debounce);
    requestVersion += 1;
  });
  async function applyDraft() {
    clearTimeout(debounce);
    if (catalogInputErrors(formParams).length) {
      updating = false;
      return false;
    }
    if (draftQuery === null) return true;
    const query = draftQuery;
    if (catalogInputErrors(new URLSearchParams(query)).length) {
      updating = false;
      return false;
    }
    const version = ++requestVersion;
    updating = true;
    try {
      // Push committed searches so browser history can restore a previous selection.
      await goto(`/viaturas${query ? `?${query}` : ''}`, { noScroll: true, keepFocus: true });
      if (version === requestVersion && draftQuery === query) {
        draftQuery = null;
        updating = false;
      }
      return version === requestVersion;
    } catch {
      if (version === requestVersion) {
        updating = false;
        navigationError = 'Não foi possível atualizar a pesquisa. Tente novamente.';
      }
      return false;
    }
  }
  function update(key: string, value: string, delay = 0) {
    pendingPage = null;
    clearTimeout(debounce);
    requestVersion += 1;
    navigationError = '';
    const next = catalogUiParams(formParams, key, value);
    draftQuery = next.toString();
    updating = !catalogInputErrors(next).length;
    if (!updating) return;
    if (delay)
      debounce = setTimeout(() => {
        void applyDraft();
      }, delay);
    else void applyDraft();
  }
  function clear() {
    // The clear control disappears. Keep keyboard focus near the fields.
    if (document.activeElement?.matches('.filter-heading .clear, .active-filters .clear-all')) {
      const target = filterHeading.getClientRects().length ? filterHeading : filterToggle;
      target.focus({ preventScroll: true });
    }
    resetDraft();
    draftQuery = catalogQuery.extras.toString();
    void applyDraft();
  }
  async function showResults(smooth = false) {
    filtersOpen = false;
    await tick();
    resultsHeading.focus({ preventScroll: true });
    resultsHeading.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' });
  }
  function closeFilters(event: KeyboardEvent) {
    if (event.key === 'Escape' && filtersOpen) {
      filtersOpen = false;
      filterToggle.focus();
    }
  }
  async function changePage(event: MouseEvent) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    if (busy || inputErrors.length) return;
    resetDraft();
    const href = (event.currentTarget as HTMLAnchorElement).href;
    if (href === $page.url.href) return;
    const version = requestVersion;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    pendingPage = Number(new URL(href).searchParams.get('pagina') ?? 1);
    try {
      await goto(href, { noScroll: true, keepFocus: true });
      if (version === requestVersion) await showResults(!reduced);
    } catch {
      if (version === requestVersion)
        navigationError = 'Não foi possível mudar de página. Tente novamente.';
    } finally {
      if (version === requestVersion) pendingPage = null;
    }
  }
</script>

<svelte:window onkeydown={closeFilters} />

{#if !seo.noindex}
  <PreferredBrandImage canonical={seo.canonical} />
{/if}

<SocialMetadata
  title={seo.title}
  description={seo.description}
  canonical={seo.canonical}
/>

<svelte:head>
  <title>{seo.title}</title>
  <meta name="description" content={seo.description} />
  <link rel="canonical" href={seo.canonical} />
  <meta name="robots" content={seo.noindex ? 'noindex, follow' : 'index, follow'} />
</svelte:head>

{#snippet filterChips(desktop: boolean)}
  {#if active.length}
    <div class="active-filters" class:desktop-chips={desktop} class:mobile-chips={!desktop} role="group" aria-label="Filtros selecionados">
      {#each active as key}
        <button onclick={() => update(key, '')} aria-label={`Remover filtro ${filterLabels[key]}: ${filterValue(key)}`}>
          <span>{#if key === 'preco_max'}Até {filterValue(key)}{:else if key === 'ano_min'}Desde {filterValue(key)}{:else if !desktop && ['marca', 'modelo'].includes(key)}{filterValue(key)}{:else}{filterLabels[key]}: {filterValue(key)}{/if}</span>
          <X size={13} aria-hidden="true" />
        </button>
      {/each}
      <button class="clear-all" onclick={clear}>Limpar filtros</button>
    </div>
  {/if}
{/snippet}

<main class="catalog" id="inicio">
  <div class="catalog-intro">
    <div>
      <p class="eyebrow">Catálogo de viaturas</p>
      <h1>{#if emptySearch}A sua pesquisa{:else if seo.label && seo.heading.endsWith(seo.label)}{seo.heading.slice(0, -seo.label.length)}<em>{seo.label}</em>{:else}{seo.heading}{/if}<span aria-hidden="true">.</span></h1>
      {#if !emptySearch}<p class="intro-count">{catalogSummary(params, stock, seo.label)}</p>{/if}
    </div>
    {#if results.items.length}
      <p>Guarde os seus favoritos e compare até três viaturas lado a lado.</p>
    {/if}
  </div>
  <p class="sr-only" role="status" aria-atomic="true">
    {#if busy}A atualizar resultados…
    {:else if stock.status === 'unavailable'}Não foi possível consultar os resultados.
    {:else if stock.status === 'invalid'}Os filtros precisam de ser corrigidos.
    {:else if !results.items.length}Sem resultados.
    {:else}Resultados atualizados. Página {results.page}.{/if}
  </p>
  <div class="catalog-layout" class:sortable={results.items.length > 0}>
    <aside class="catalog-filters" aria-label="Filtros de viaturas">
      <div class="filter-sticky" use:catalogSticky>
        <button
          class="filter-toggle"
          bind:this={filterToggle}
          aria-expanded={filtersOpen}
          aria-controls="catalog-filter-panel"
          onclick={() => (filtersOpen = !filtersOpen)}
        >
          <SlidersHorizontal size={17} aria-hidden="true" /> Filtros {active.length
            ? `(${active.length})`
            : ''}<ChevronDown size={15} aria-hidden="true" />
        </button>
        <div id="catalog-filter-panel" class:expanded={filtersOpen}>
          <div class="filter-content">
          <form
            action="/viaturas"
            method="GET"
            onsubmit={async (event) => {
              event.preventDefault();
              if (await applyDraft()) await showResults();
            }}
          >
            <div class="filter-heading">
              <h2 tabindex="-1" bind:this={filterHeading}>O que procura?</h2>
              {#if canClear}
                <a class="native-option clear" href={'/viaturas' + (catalogQuery.extras.size ? '?' + catalogQuery.extras : '')}>Limpar</a>
                <button type="button" class="clear" onclick={clear}>Limpar</button>
              {/if}
            </div>
            <label class="search-field"
              >Pesquisar<input
                name="q"
                type="search"
                placeholder="Marca, modelo ou versão"
                maxlength="120"
                value={formParams.get('q') ?? ''}
                oninput={(event) => update('q', event.currentTarget.value, 300)}
              /></label
            >
            {@render filterChips(true)}
            <Select
              id="catalog-brand"
              menuStyle="list"
              nativeFallback
              showBrandLogos
              label="Marca"
              name="marca"
              value={brand}
              disabled={busy}
              options={[
                {
                  value: '',
                  label: brands.length ? 'Todas as marcas' : 'Sem marcas para estes filtros',
                },
                ...brands.map((value) => ({ value, label: value })),
              ]}
              onChange={(value) => update('marca', value)}
            />
            <label
              >Preço máximo (€)<input
                name="preco_max"
                type="number"
                inputmode="decimal"
                min="0"
                max="9999999999.99"
                step="0.01"
                placeholder="Sem limite"
                value={formParams.get('preco_max') ?? ''}
                aria-describedby={inputErrors.length ? 'catalog-input-errors' : undefined}
                oninput={(event) => update('preco_max', event.currentTarget.value, 300)}
              /></label
            >
            <Select
              id="catalog-year"
              menuStyle="years"
              nativeFallback
              label="Ano mínimo"
              name="ano_min"
              value={formParams.get('ano_min') ?? ''}
              disabled={busy}
              options={[{ value: '', label: 'Todos os anos' }, ...years]}
              onChange={(value) => update('ano_min', value)}
            />
            {#if inputErrors.length}<div id="catalog-input-errors" class="range-note" role="alert">
                {#each inputErrors as error}<p>{error}</p>{/each}
                <p>Corrija os campos para atualizar os resultados.</p>
              </div>{/if}
            {#if navigationError}<p class="range-note" role="alert">{navigationError}</p>{/if}
            <Select
              id="catalog-fuel"
              menuStyle="list"
              nativeFallback
              label="Combustível"
              name="combustivel"
              value={formParams.get('combustivel') ?? ''}
              disabled={busy}
              options={[{ value: '', label: 'Todos' }, ...fuels]}
              onChange={(value) => update('combustivel', value)}
            />
            {#if seo.model}
              <label class="native-option">Modelo
                <select name="modelo">
                  <option value="">Qualquer modelo</option>
                  <option selected value={seo.model}>{seo.brand} {seo.model}</option>
                </select>
              </label>
            {/if}
            <label class="native-option">Ordenar por
              <select name="ordem">
                {#each Object.entries(sortOptions) as [key, label]}
                  <option value={key === 'relevancia' ? '' : key} selected={key === (params.get('ordem') ?? 'relevancia')}>{label}</option>
                {/each}
              </select>
            </label>
            <button class="apply-filters" type="submit" disabled={busy || inputErrors.length > 0}
              >{busy ? 'A atualizar…' : 'Ver resultados'}<ArrowRight
                size={16}
                aria-hidden="true"
              /></button
            >
          </form>
          </div>
        </div>
      </div>
    </aside>
    <section class="catalog-results" aria-labelledby="catalog-results-heading" aria-busy={busy}>
      <div class="results-toolbar" class:empty-search={emptySearch}>
        <div>
          <h2 id="catalog-results-heading" bind:this={resultsHeading} tabindex="-1">
            {#if emptySearch}Aviso de entrada{:else if results.items.length}Resultados<span>.</span>{:else}Resultados da pesquisa{/if}
          </h2>
        </div>
        {#if results.items.length}<div class="sort-label">
          <Select
            id="catalog-sort"
              menuStyle="sort"
            label="Ordenar por"
            name="ordem"
            value={formParams.get('ordem') ?? 'relevancia'}
            disabled={busy}
            options={Object.entries(sortOptions).map(([value, label]) => ({ value, label }))}
            onChange={(value) => update('ordem', value)}
            subtle
          />
        </div>{/if}
      </div>
      {@render filterChips(false)}
      <div class="result-frame">
      <div use:photoGroup class="catalog-grid" bind:this={resultsGrid}>
        {#each results.items as vehicle, index (vehicle.id)}{@render card(
            vehicle,
            index,
          )}{:else}{#if !emptySearch}<div class="empty-state" class:unavailable={stock.status === 'unavailable'}>
            <span class="empty-symbol" aria-hidden="true">
              {#if stock.status === 'unavailable'}<TriangleAlert size={22} />
              {:else if active.length || stock.status === 'invalid'}<SlidersHorizontal size={22} />
              {:else}<CarFront size={22} />{/if}
            </span>
            <h3>
              {stock.status === 'unavailable'
                ? 'Catálogo temporariamente indisponível.'
                : stock.status === 'invalid'
                  ? 'Verifique os filtros da pesquisa.'
                  : results.total
                    ? 'Esta página não tem viaturas.'
                    : 'Ainda não há viaturas publicadas.'}
            </h3>
            <p>
              {stock.status === 'unavailable'
                ? 'Não foi possível consultar o stock. Tente novamente mais tarde.'
                : stock.status === 'invalid'
                  ? 'Use valores válidos e intervalos em que o mínimo não excede o máximo.'
                  : results.total
                    ? 'Volte à primeira página para consultar as viaturas.'
                    : 'Volte mais tarde para conhecer as novidades do stand.'}
            </p>
            {#if stock.status !== 'unavailable' && (active.length || stock.status === 'invalid' || results.total)}
              <a class="empty-reset" href="/viaturas" onclick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); clear(); } }}>
                {active.length || stock.status === 'invalid' ? 'Limpar filtros' : 'Voltar à primeira página'} <ArrowRight size={16} aria-hidden="true" />
              </a>
            {/if}
          </div>{/if}{/each}
      </div>
      </div>
      {#snippet pagination()}
      {#if results.total}<nav class="pagination" aria-label="Paginação de viaturas" data-sveltekit-preload-data="hover">
          {#if results.page > 1}<a
              href={catalogUrl(params, 'pagina', String(results.page - 1))}
              aria-label="Página anterior"
              onclick={changePage}
              ><ArrowLeft size={16} aria-hidden="true" /><span>Anterior</span></a
            >{:else}<span class="disabled" aria-disabled="true"
              ><ArrowLeft size={16} aria-hidden="true" /><span>Anterior</span></span
            >{/if}
          <div>
            {#each pageNumbers as number}<a
                href={catalogUrl(params, 'pagina', String(number))}
                aria-label={`Página ${number}`}
                class:pending={pendingPage === number && number !== results.page}
                aria-current={number === results.page ? 'page' : undefined}
                onclick={changePage}>{number}</a
              >{/each}
          </div>
          {#if results.page < results.pages}<a
              href={catalogUrl(params, 'pagina', String(results.page + 1))}
              aria-label="Página seguinte"
              onclick={changePage}
              ><span>Seguinte</span><ArrowRight size={16} aria-hidden="true" /></a
            >{:else}<span class="disabled" aria-disabled="true"
              ><span>Seguinte</span><ArrowRight size={16} aria-hidden="true" /></span
            >{/if}
        </nav>{/if}
      {/snippet}
      {#if results.pages > 1}{@render pagination()}{/if}
      {#if showNotice}
        <StockNotice {params} brands={brandDirectory.brands.length ? brandDirectory.brands : stock.catalog.facets.brands}
          priceSuggestion={$page.data.priceSuggestion}
          models={stock.catalog.facets.models} blocked={busy || draftQuery !== null} empty={emptySearch} />
      {/if}
    </section>
  </div>
  <CatalogEditorial {params} {stock} {brandDirectory} {emptySearch} />
</main>

<style>
  .catalog {
    --catalog-heading-gap: 14px;
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin: auto;
    padding: var(--site-space-page-start) 0 var(--site-space-section);
  }
  * {
    box-sizing: border-box;
  }
  h1,
  h2,
  h3,
  p {
    margin: 0;
  }
  button,
  input {
    font: inherit;
    color: inherit;
  }
  button,
  a {
    -webkit-tap-highlight-color: transparent;
  }
  button {
    cursor: pointer;
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  button:focus-visible,
  a:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .eyebrow {
    font: var(--site-eyebrow);
    display: flex;
    align-items: center;
    text-transform: uppercase;
    letter-spacing: .1em;
    color: var(--muted);
  }
  .catalog-intro {
    display: flex;
    justify-content: space-between;
    align-items: end;
    gap: 32px;
    padding-bottom: var(--site-space-heading);
    border-bottom: 1px solid var(--line);
  }
  h1 {
    font-family: inherit;
    /* A page title keeps a continuous scale across the stacked-filter breakpoint. */
    font-size: var(--site-page-size);
    font-weight: var(--site-heading-weight);
    line-height: var(--site-heading-leading);
    letter-spacing: var(--site-heading-track);
    margin-top: 14px;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  h1 em {
    font-style: italic;
    font-weight: inherit;
  }
  h1 span {
    color: var(--red);
  }
  .catalog-intro > div {
    min-width: 0;
  }
  .intro-count {
    margin-top: 14px;
    color: var(--muted);
    font-size: var(--site-type-reading);
    line-height: var(--site-leading-reading);
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }
  .catalog-intro > p {
    color: var(--muted);
    font-size: 14px;
    line-height: var(--site-leading-reading);
    flex: 0 0 29ch;
    text-wrap: balance;
  }
  @media (max-width: 1000px) {
    .catalog-intro > p { display: none; }
  }
  .catalog-layout {
    --filter-heading-height: 44px;
    --filter-heading-space: 4px;
    --filter-row-gap: 18px;
    --search-label-height: 18px;
    --search-label-gap: 8px;
    --card-start: calc(var(--filter-heading-height) + var(--filter-heading-space) + var(--filter-row-gap) + var(--search-label-height) + var(--search-label-gap));
    display: grid;
    grid-template-columns: 248px minmax(0, 1fr);
    gap: 0 48px;
    padding-top: 36px;
  }
  .catalog-filters {
    min-width: 0;
    min-height: 0;
  }
  .filter-sticky {
    min-width: 0;
    position: relative;
    top: var(--catalog-filter-shift, 0px);
    transition: none;
  }
  .filter-sticky:global(.native-sticky) {
    position: sticky;
    top: calc(var(--nav-visible-height, 0px) + 24px);
    transform: none;
  }
  .catalog-results { min-width: 0; }
  .filter-toggle {
    display: none;
  }
  form {
    display: grid;
    gap: var(--filter-row-gap);
  }
  .filter-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--filter-heading-height);
    margin-bottom: var(--filter-heading-space);
  }
  .filter-heading h2 {
    line-height: 1.25;
    font-size: 20px;
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-subheading-track);
  }
  .clear {
    font-weight: 500;
    border: 0;
    background: none;
    color: var(--muted);
    font-size: 12px;
    min-height: 44px;
  }
  label {
    display: grid;
    gap: 8px;
    font-size: 12px;
    min-width: 0;
  }
  #inicio .catalog-layout {
    --control-paper: #19191c;
    --control-line: color-mix(in srgb, var(--text) 22%, transparent);
    --control-hover: color-mix(in srgb, var(--text) 7%, transparent);
    --control-edge: color-mix(in srgb, var(--text) 46%, transparent);
    --menu-shadow: 0 10px 24px -8px #0007;
  }
  :global(html[data-theme='light']) #inicio .catalog-layout { --control-paper: #fbfbf9; --site-panel-bg: #fdfdfb; --menu-shadow: 0 10px 24px -8px #15151930; }
  #inicio .catalog-layout :global(label) {
    font: 520 13px/18px var(--site-font);
    letter-spacing: -.012em;
    color: var(--muted);
  }
  #inicio .catalog-layout :global(:is(input:not([type=hidden], [hidden]), .select-trigger)), #inicio .filter-toggle {
    box-sizing: border-box;
    background: var(--site-panel-bg);
    color: var(--text);
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--control-line);
    border-radius: 9px;
    font: 470 14px/1.35 var(--site-font);
    letter-spacing: -.018em;
    gap: 7px;
  }
  #inicio .catalog-layout :global(input::placeholder) { color: var(--muted); opacity: 1; }
  #inicio .catalog-layout :global(:is(input:focus, .open .select-trigger)), #inicio .filter-toggle[aria-expanded=true] {
    border-color: var(--control-edge);
    background: var(--control-paper);
  }
  #inicio .filter-toggle:global([data-held]) {
    background: color-mix(in srgb, var(--text) 13%, var(--bg));
    border-color: var(--control-edge);
    transition: none;
  }
  #inicio .catalog-layout :global(input:focus) {
    outline: none;
    box-shadow: inset 0 0 0 1px var(--control-edge);
  }
  #inicio .catalog-layout :global(button:focus-visible) { outline: 2px solid var(--red); outline-offset: 3px; }
  /* The news menus float 6px from the field, including when opening upwards. */
  #inicio .catalog-layout :global(.refined .select-list:not(.above)) { top: calc(100% + 6px); }
  #inicio .catalog-layout :global(.refined .select-list.above) { bottom: calc(44px + 6px); }
  #inicio .catalog-layout :global(.refined .select-list button) { min-height: 42px; font-size: 13px; }
  #inicio .catalog-layout :global(.make input) { padding-right: 45px; }
  #inicio .catalog-layout :global(.make .select-list button) { justify-content: flex-start; }
  #inicio .catalog-layout :global(.make .select-list button:not([aria-selected=true]):hover) { background: var(--control-hover); }
  #inicio .catalog-layout :global(.refined .select-list button > span) { transform: none; }
  #inicio .catalog-layout :global(.refined:not(.open):has(.select-list)) { z-index: 29; }
  #inicio .catalog-layout :global(.open .select-trigger > svg) { color: var(--text); }
  #inicio .catalog-layout :global(.select-list) {
    background: var(--control-paper);
    border: 1px solid var(--control-line);
    border-radius: 9px;
    scrollbar-width: thin;
    scrollbar-color: var(--control-edge) transparent;
    overscroll-behavior: auto;
    box-shadow: var(--menu-shadow);
  }
  #inicio .catalog-layout :global(.select-list button) {
    padding: 7px 8px;
    gap: 6px;
    color: var(--text);
    background: transparent;
    box-shadow: none;
    border-radius: 5px;
    font: 460 14px/1.35 var(--site-font);
    letter-spacing: -.015em;
  }
  #inicio .catalog-layout :global(.select-list button[aria-selected=true]) {
    background: var(--control-hover);
    font-weight: 580;
  }
  #inicio .catalog-layout :global(.select-list:not(:has(button:hover)) button.highlighted:not([aria-selected=true])) {
    box-shadow: inset 0 0 0 1px var(--control-edge);
    background: var(--control-hover);
  }
  .clear { padding-inline: 8px; margin-right: -8px; text-decoration: none; }
  .clear:hover, .clear-all:hover { color: var(--text); text-decoration: underline; text-underline-offset: 4px; }
  .search-field { gap: var(--search-label-gap); line-height: var(--search-label-height); }
  @media (hover: hover) {
    #inicio .catalog-layout :global(:is(input, .select-trigger):hover), #inicio .filter-toggle:hover,
    .active-filters button:hover { border-color: var(--control-edge); }
    #inicio .catalog-layout :global(.select-list button:hover) { background: var(--control-hover); }
  }
  @media (max-width: 800px) {
    #inicio .catalog-layout :global(input:not([type=hidden])) { font-size: 16px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    #inicio .catalog-layout :global(:is(input, .select-trigger, .select-list button)), #inicio .filter-toggle, .active-filters button {
      transition: background-color 200ms, border-color 200ms, color 180ms;
    }
  }
  .range-note {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.7;
  }
  .range-note {
    color: var(--text);
    border-left: 2px solid var(--red);
    padding-left: 10px;
  }
  .apply-filters {
    min-height: 46px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: var(--text);
    color: var(--bg);
    border: 0;
    border-radius: 9px;
    padding: 12px 16px;
    font: 540 14px/1.35 var(--site-font);
  }
  .results-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    margin-bottom: 28px;
  }
  .results-toolbar h2 {
    line-height: 1.2;
    font-size: clamp(23px, 2.2vw, 32px);
    letter-spacing: -0.04em;
    font-weight: var(--site-heading-weight);
    scroll-margin-top: calc(var(--nav-visible-height, 76px) + 22px);
  }
  .results-toolbar h2 span {
    color: var(--red);
  }
  .sort-label {
    width: 200px;
    flex-shrink: 0;
    font-size: 11px;
    color: var(--muted);
  }
  .active-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 20px;
  }
  .desktop-chips { margin: 0; }
  .mobile-chips { display: none; }
  .active-filters button {
    line-height: 1.35;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--line);
    background: transparent;
    border-radius: 8px;
    padding: 8px 10px;
    min-height: 36px;
    font-size: var(--site-caption-size);
    max-width: 100%;
    overflow-wrap: anywhere;
    text-align: left;
  }
  .active-filters .clear-all {
    border: 0;
    text-decoration: underline;
    color: var(--muted);
  }
  .catalog-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 40px 24px;
  }
  .empty-state {
    --empty-accent: var(--red);
    grid-column: 1/-1;
    min-height: 308px;
    padding: clamp(24px, 4vw, 40px);
    border: 1px solid var(--line);
    border-radius: 6px;
    background: linear-gradient(115deg, color-mix(in srgb, var(--empty-accent) 6%, transparent), transparent 76%);
  }
  .results-toolbar.empty-search { position: relative; margin: 0; height: 0; min-height: 0; }
  .empty-search h2 {
    position: absolute;
    top: 0;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    overflow: hidden;
    scroll-margin-top: calc(var(--nav-visible-height, 76px) + 22px);
  }
  .native-option { display: none; }
  @media (scripting: none) {
    #inicio :is(.active-filters, .desktop-chips, .filter-toggle, .sort-label, .filter-heading button) { display: none; }
    #inicio #catalog-filter-panel { display: block; }
    .native-option { display: grid; align-items: center; }
    #catalog-filter-panel :global(select) {
      min-width: 0;
      width: 100%;
      padding-inline: 9px;
      min-height: 46px;
      font: 16px var(--site-font);
      border-radius: 7px;
      background: var(--control-paper);
      color: var(--text);
      border: 1px solid var(--control-line);
    }
    #catalog-filter-panel :global(select:focus-visible) { outline: 2px solid var(--red); }
  }
  .empty-state.unavailable { --empty-accent: light-dark(#805000, #e8b052); }
  .empty-symbol {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 6px;
    color: var(--empty-accent);
    background: color-mix(in srgb, currentColor 11%, transparent);
  }
  .empty-state h3 {
    font-size: clamp(23px, 2.2vw, 32px);
    line-height: 1.15;
    letter-spacing: -0.04em;
    font-weight: var(--site-heading-weight);
    margin: 12px 0;
  }
  .empty-state p {
    color: var(--muted);
    max-width: 40ch;
    font-size: 14px;
    line-height: 1.7;
  }
  .empty-state .empty-reset {
    display: inline-flex;
    align-items: center;
    gap: 24px;
    min-height: 44px;
    border: 0;
    border-bottom: 1px solid var(--line);
    padding: 8px 0;
    margin-top: 20px;
    background: transparent;
  }
  .empty-state .empty-reset {
    position: relative;
  }
  .empty-state .empty-reset::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px;
    height: 1px;
    background: var(--red);
    clip-path: inset(0 100% 0 0);
    pointer-events: none;
  }
  .apply-filters:not(:disabled):focus-visible {
    background: var(--red);
    color: #fff;
  }
  .empty-state .empty-reset:focus-visible::after {
    clip-path: inset(0);
  }
  @media (hover: hover) {
    .apply-filters:not(:disabled):hover {
      background: var(--red);
      color: #fff;
    }
    .empty-state .empty-reset:hover::after {
      clip-path: inset(0);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .apply-filters {
      transition:
        background-color 320ms ease,
        color 320ms ease;
    }
    .empty-state .empty-reset::after {
      transition: clip-path 420ms ease;
    }
    .apply-filters :global(svg),
    .empty-state .empty-reset :global(svg) {
      transition: transform 220ms ease;
    }
    .apply-filters:not(:disabled):focus-visible :global(svg),
    .empty-state .empty-reset:focus-visible :global(svg) {
      transform: translateX(3px);
    }
    @media (hover: hover) {
      .apply-filters:not(:disabled):hover :global(svg),
      .empty-state .empty-reset:hover :global(svg) {
        transform: translateX(3px);
      }
    }
  }
  .pagination {
    font-variant-numeric: tabular-nums;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid var(--line);
    padding-top: 24px;
    margin-top: 36px;
    gap: 8px;
    font-size: var(--site-label-size);
  }
  .pagination div {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    min-width: 0;
    gap: 8px;
  }
  .pagination a,
  .pagination > span {
    min-width: 44px;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .pagination > a,
  .pagination > span {
    flex-shrink: 0;
  }
  .pagination a {
    border-radius: 8px;
  }
  .pagination > a {
    padding-inline: 10px;
  }
  .pagination div a {
    position: relative;
    isolation: isolate;
    border-radius: 50%;
    aspect-ratio: 1;
    color: var(--text);
  }
  .pagination div a::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    z-index: -1;
    background: var(--text);
    opacity: 0;
    transform: scale(.56);
  }
  .pagination div a[aria-current] { color: var(--bg); }
  .pagination div a[aria-current]::before { transform: none; opacity: 1; }
  .pagination div a.pending { box-shadow: inset 0 0 0 1px var(--muted); }
  .pagination div a:is(.pending, :focus-visible):not([aria-current])::before {
    transform: none;
    opacity: .16;
  }
  @media (hover: hover) {
    .pagination > a:hover { background-color: var(--surface); }
    .pagination div a:not([aria-current],.pending):hover::before {
      transform: none;
      opacity: .09;
    }
  }
  /* Compress only the disc. Its number and 44px hit area stay still. */
  .pagination div a:global([data-held]):not([aria-current])::before {
    opacity: .24;
  }
  @media (prefers-reduced-motion: no-preference) {
    .pagination > a { transition: background-color 140ms; }
    .pagination div a { transition: color 100ms; }
    .pagination div a:global([data-held]):not([aria-current])::before {
      transform: scale(.84);
      transition-duration: 65ms, 90ms;
    }
    .pagination div a::before {
      transition: opacity 115ms, transform 180ms cubic-bezier(.2,.7,.25,1);
    }
  }
  .disabled {
    color: var(--muted);
    opacity: 0.5;
  }
  @media (min-width: 801px) {
    .results-toolbar {
      align-items: flex-start;
      min-height: var(--card-start);
      margin-bottom: 0;
    }
    .sort-label { width: 200px; }
  }
  @media (max-width: 1200px) {
    .catalog-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 1100px) {
    .catalog-layout {
      column-gap: 28px;
      grid-template-columns: 218px minmax(0, 1fr);
    }
  }
  @media (max-width: 800px) {
    .filter-sticky {
      transform: none;
    }
    .catalog { padding-top: 22px; }
    .catalog-intro { padding-bottom: 16px; }
    .catalog-intro > div { width: 100%; }
    h1 { margin-top: 10px; }
    .intro-count { margin-top: 10px; font-size: 15px; line-height: 1.48; }
    .catalog-layout {
      position: relative;
      grid-template-columns: minmax(0, 1fr);
      padding-top: 14px;
      gap: 14px;
    }
    .desktop-chips { display: none; }
    .mobile-chips { display: flex; gap: 6px; margin-bottom: 14px; }
    .active-filters button { padding: 6px 9px; gap: 5px; }
    .results-toolbar { margin: 0; }
    #catalog-results-heading, .sort-label :global(label) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    #catalog-results-heading { scroll-margin-top: calc(var(--nav-visible-height, 76px) + 75px); }
    .filter-toggle { display: flex; align-items: center; }
    #inicio .sortable .filter-toggle { width: calc(42% - 5px); }
    .filter-toggle :global(svg:last-child) { margin-left: auto; flex: none; }
    .filter-toggle[aria-expanded='true'] :global(svg:last-child) { transform: rotate(180deg); }
    .sort-label {
      position: absolute;
      right: 0;
      top: 14px;
      width: calc(58% - 5px);
    }
    #inicio .sort-label :global(.select-trigger) { justify-content: space-between; }
    #inicio .catalog-layout :global(.refined .select-list button) { min-height: 44px; padding-inline: 6px; }
    #inicio .sort-label :global(.select-value > span) { white-space: nowrap; }
    #inicio .sort-label :global(.select-list) {
      width: max(100%, 184px);
      right: 0;
      left: auto;
    }
    @media (scripting: enabled) {
      /* WebKit can repeatedly anchor to the translating header while the
         keyboard is in this panel, moving the focused field off screen. */
      :global(html:has(#catalog-filter-panel.expanded)) { overflow-anchor: none; }
      #catalog-filter-panel {
        display: grid;
        grid-template-rows: 0fr;
        opacity: 0;
        visibility: hidden;
      }
      .filter-content { min-height: 0; overflow: clip; }
      #catalog-filter-panel.expanded {
        grid-template-rows: 1fr;
        opacity: 1;
        visibility: visible;
      }
      #catalog-filter-panel.expanded .filter-content { overflow: visible; }
      #catalog-filter-panel:not(.expanded) { pointer-events: none; }
      .filter-content form { padding: 16px 0 24px; border-bottom: 1px solid var(--line); }
      @media (prefers-reduced-motion: no-preference) {
        .filter-toggle :global(svg:last-child) { transition: transform 210ms cubic-bezier(.22,.7,.25,1); }
        #catalog-filter-panel {
          transition: grid-template-rows 230ms cubic-bezier(.22,.7,.25,1), opacity 135ms, visibility 0s 230ms;
        }
        #catalog-filter-panel.expanded { transition-delay: 0ms, 10ms, 0ms; }
        .filter-content { transition: overflow 0s 230ms allow-discrete; }
        #catalog-filter-panel:not(.expanded) .filter-content { transition: none; }
      }
    }
    form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 20px;
    }
    .filter-heading,
    .range-note,
    .apply-filters {
      grid-column: 1/-1;
    }
  }
  @media (max-width: 365px) {
    #inicio .filter-toggle, #inicio .sort-label :global(.select-trigger) {
      padding-inline: 8px;
      font-size: 13px;
      gap: 4px;
    }
    #inicio .sortable .filter-toggle { width: calc(39% - 5px); }
    .sort-label { width: calc(61% - 5px); }
    .filter-toggle :global(svg:first-child) { display: none; }
  }
  @media (max-width: 540px) {
    form {
      grid-template-columns: minmax(0, 1fr);
    }
    .catalog-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 32px;
    }
    .pagination > a > span,
    .pagination > .disabled > span {
      display: none;
    }
  }
</style>
