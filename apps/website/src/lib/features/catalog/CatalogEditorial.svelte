<script lang="ts">
  import { disclosure } from '$lib/features/ui/disclosure';
  import { ChevronDown } from 'lucide-svelte';
  import { ArrowUpRight } from 'lucide-svelte';
  import { catalogEditorial } from '$lib/catalogEditorial';
  import type { PublicStock } from '$lib/publicVehicles';
  import type { PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import CompareSelection from '../selection/CompareSelection.svelte';
  import { catalogQuestions } from '../ui/pageQuestions';
  import PublicStockBrands from '../home/PublicStockBrands.svelte';
  let {
    params,
    stock,
    brandDirectory,
    emptySearch = false,
  }: { params: URLSearchParams; stock: PublicStock; brandDirectory: PublicBrandDirectory; emptySearch?: boolean } =
    $props();
  const guide = $derived(catalogEditorial(params, stock));
</script>

{#if !emptySearch && guide.hasResults}
  <section class="catalog-editorial" aria-labelledby="catalog-editorial-heading">
    <div>
      <h2 id="catalog-editorial-heading">{guide.heading}</h2>
      <nav aria-label="Apoio à escolha">
        <CompareSelection candidates={stock.catalog.items.map((vehicle) => vehicle.slug)} />
        <a href="#contactos">Falar com a equipa <ArrowUpRight size={16} aria-hidden="true" /></a>
      </nav>
    </div>
    <div class="guide">
      {#each guide.guides as item}
        <details class="reading-disclosure" use:disclosure>
          <summary>{item.title} <ChevronDown size={18} aria-hidden="true" /></summary>
          <div class="disclosure-body">
            <p>{item.text}</p>
          </div>
        </details>
      {/each}
      {#if guide.vehicles.length}
        <details class="reading-disclosure" use:disclosure>
          <summary>{guide.pageLabel} <ChevronDown size={18} aria-hidden="true" /></summary>
          <div class="disclosure-body">
            <p>{guide.intro} {guide.price}</p>
            {#each guide.vehicles as vehicle}
              <a href={vehicle.href}>
                <span>{vehicle.label}<small>{vehicle.detail}</small></span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            {/each}
          </div>
        </details>
      {/if}
      <details class="reading-disclosure" use:disclosure>
        <summary>Filtros, favoritos e comparação <ChevronDown size={18} aria-hidden="true" /></summary>
        <div class="disclosure-body">
          {#each catalogQuestions as item}
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          {/each}
        </div>
      </details>
    </div>
  </section>
{/if}

<div class="catalog-brands"><PublicStockBrands directory={brandDirectory} /></div>

<style>
  .catalog-editorial, .catalog-brands { margin-top: clamp(36px, 5vw, 72px); }
  .catalog-editorial {
    display: grid;
    gap: 18px;
    padding-top: clamp(24px, 3.2vw, 48px);
    border-top: 1px solid var(--line);
  }
  h2 {
    margin: 0;
    max-width: 22ch;
    font: var(--site-heading-weight) clamp(26px, 2.45vw, 39px)/1.12 var(--site-font);
    letter-spacing: var(--site-heading-track);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  nav { display: flex; flex-wrap: wrap; column-gap: 22px; margin-top: 12px; }
  a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
    min-height: 42px;
    color: var(--text);
    text-decoration: none;
    font: 520 14px/1.45 var(--site-font);
    letter-spacing: -.018em;
    overflow-wrap: anywhere;
  }
  a :global(svg) { color: var(--red); flex: none; }
  details { border-bottom: 1px solid var(--line); }
  summary {
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 0;
    gap: 16px;
    cursor: pointer;
    font: 510 clamp(15px, 1.2vw, 18px)/1.4 var(--site-font);
    letter-spacing: -.025em;
  }
  p, small {
    display: block;
    margin: 0;
    max-width: 64ch;
    font-size: 15px;
    font-weight: 400;
    line-height: 1.6;
    color: var(--muted);
    letter-spacing: var(--site-copy-track);
  }
  p { padding-bottom: 16px; }
  h3 { margin: 0 0 6px; font: 550 15px/1.4 var(--site-font); }
  details a { padding-block: 9px; border-top: 1px solid var(--line); }
  small { font-size: 13px; }
  :is(a, summary):focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    a:hover, summary:hover::after { color: var(--red); }
  }
  @media (min-width: 801px) {
    .catalog-editorial { grid-template-columns: minmax(0, .9fr) minmax(0, 1fr); gap: 6vw; }
    .guide { margin-top: -12px; }
  }
</style>
