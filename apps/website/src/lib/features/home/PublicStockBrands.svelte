<script lang="ts">
  import { disclosure } from '$lib/features/ui/disclosure';
  import { ChevronDown } from 'lucide-svelte';
  import { catalogBrandLinks, type PublicBrandDirectory } from '$lib/catalogBrandLinks';
  import { brandLogo } from '$lib/brandLogos';

  let { directory }: { directory: PublicBrandDirectory } = $props();
  let failedLogos = $state<string[]>([]);
  const links = $derived(directory.status === 'ready' ? catalogBrandLinks(directory.brands) : []);
</script>

{#if links.length}
  <details class="reading-disclosure" use:disclosure>
    <summary>
      Explorar o catálogo por marca
      <ChevronDown size={18} aria-hidden="true" />
    </summary>
    <div class="disclosure-body">
      <nav aria-label="Marcas do catálogo">
        {#each links as brand (brand.name)}
          {@const logo = failedLogos.includes(brand.name) ? undefined : brandLogo(brand.name)}
          <a href={brand.href}>
            <span>
              {#if logo}
                <img src={logo} alt="" width="34" height="25" loading="lazy"
                  onerror={() => (failedLogos = [...failedLogos, brand.name])} />
              {/if}
            </span>
            {brand.name}
            <small>{brand.count}<span class="sr-only"> {brand.count === 1 ? 'viatura' : 'viaturas'}</span></small>
          </a>
        {/each}
      </nav>
    </div>
  </details>
{/if}

<style>
  details { border-block: 1px solid var(--line); }
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 0;
    gap: 12px;
    list-style: none;
    cursor: pointer;
    font: 520 clamp(17px, 1.5vw, 23px)/1.3 var(--site-font);
    letter-spacing: -.035em;
  }
  nav {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(224px, 100%), 1fr));
    column-gap: 22px;
    padding-bottom: 12px;
  }
  a {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    min-height: 52px;
    border-top: 1px solid var(--line);
    color: var(--text);
    font-size: 15px;
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  img { object-fit: contain; display: block; filter: grayscale(1); }
  :global(html[data-theme='dark']) img { filter: grayscale(1) invert(1); }
  small { font-size: 14px; color: var(--muted); font-variant-numeric: tabular-nums; }
  :is(a, summary):focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    a:hover, summary:hover :global(svg) { color: var(--red); }
  }
  @media (prefers-reduced-motion: no-preference) {
    summary :global(svg) { transition: rotate 180ms; }
    a { transition: color 160ms; }
  }
</style>
