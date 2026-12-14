<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ArrowUpRight } from 'lucide-svelte';
  import BrandLogo from '../vehicle/BrandLogo.svelte';
  import type { Performance } from './performance';
  let { report }: { report: Performance } = $props();
</script>

<section class="ranking">
  <header>
    <h3>Modelos mais vendidos</h3>
    <span>{report.label}</span>
  </header>
  <div class="leaders">
    {#each report.sellers ?? [] as item (item.rank)}
      {@const share = report.current.count ? (100 * item.count) / report.current.count : 0}
      <a
        href={crmPath(
          '/viaturas?brand=' +
            encodeURIComponent(item.brand) +
            '&model=' +
            encodeURIComponent(item.model) +
            '&status=ALL',
        )}
        aria-label={item.brand + ' ' + item.model + ' · ' + item.count + ' vendas · Ver viaturas'}
      >
        <BrandLogo name={item.brand} size={30} />
        <div class="name">
          <strong>{item.brand} {item.model}</strong>
          <div class="rail"><i style:width={share + '%'}></i></div>
        </div>
        <div class="number">
          <strong>{item.count}</strong><span
            >{share.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%</span
          >
        </div>
      </a>
    {:else}
      <p>
        {report.current.count
          ? 'Classificação indisponível neste período.'
          : 'Ainda não há vendas neste período.'}
      </p>
    {/each}
  </div>
  <a class="link" href={crmPath('/vendas' + report.query)}
    >Ver vendas do período <ArrowUpRight size={16} /></a
  >
</section>

<style>
  .ranking {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: linear-gradient(135deg, var(--color-bg-2), transparent 65%), var(--color-bg-1);
  }
  header,
  a,
  p {
    padding-inline: 20px;
  }
  header {
    padding-block: 20px 12px;
  }
  h3 {
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -0.025em;
  }
  span,
  p {
    font: 500 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  .leaders {
    flex: 1;
    display: grid;
    align-content: space-evenly;
    padding-block: 8px;
  }
  a {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-block: 10px;
    font-size: 13px;
  }
  a:is(:hover, :focus-visible) {
    background-color: var(--color-interaction-hover);
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  strong {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 600;
  }
  .rail {
    height: 3px;
    margin-top: 8px;
    background: var(--color-border);
    border-radius: 3px;
    overflow: hidden;
  }
  i {
    display: block;
    height: 100%;
    background: var(--color-text-muted);
    border-radius: inherit;
  }
  a:first-child i {
    background: var(--color-red-soft);
  }
  .number {
    min-width: 52px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .number strong {
    font-size: 15px;
  }
  .link {
    min-height: 51px;
    justify-content: space-between;
    border-top: 1px solid var(--color-border);
    font-weight: 550;
    color: var(--color-text-muted);
  }
  @media (prefers-reduced-motion: no-preference) {
    a {
      transition: background-color 170ms;
    }
    i {
      transition: width 340ms var(--ease-brand);
    }
    .link :global(svg) {
      transition: translate 200ms var(--ease-brand);
    }
    .link:hover :global(svg) {
      translate: 2px -2px;
    }
  }
</style>
