<script lang="ts">
  import { ArrowUpRight, ArrowDownRight, Wallet, CarFront, TrendingUp, Scale } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatEUR } from '$lib/utils/format';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import FinanceSummary from './FinanceSummary.svelte';
  import { salesChartGeometry } from './salesChartGeometry';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import SalesChart from './SalesChart.svelte';
  import BestSellers from './BestSellers.svelte';

  import {
    metrics,
    metricValue,
    periods,
    type Performance,
    type Period,
    type Metric,
  } from './performance';

  let {
    report,
    data,
    onPeriod,
  }: {
    report: Performance;
    data: DashboardPayload;
    onPeriod: (period: Period) => void;
  } = $props();
  let metric = $state<Metric>('revenue');
  const current = $derived(report.current);
  const previous = $derived(report.previous);

  const icons = { revenue: Wallet, count: CarFront, profit: TrendingUp, result: Scale };
  const spark = $derived(
    metrics.map(([key]) => salesChartGeometry(report.series.map((row) => row[key]))),
  );
  const periodIndex = $derived(periods.findIndex(([p]) => p === report.period));
  const pct = new Intl.NumberFormat('pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  function delta(key: Metric) {
    if (!previous) return null;
    const base = previous[key];
    const change = Math.round((current[key] - base) * 100) / 100;
    if (!base) return change ? 'Sem base anterior' : 'Sem variação';
    return change ? pct.format(Math.abs((change / base) * 100)) + '%' : 'Sem variação';
  }
</script>

<section class="overview" id="resumo" tabindex="-1" aria-label="Resumo">
  <header>
    <div>
      <h2>Resumo</h2>
      <p>{report.label}{report.period === 'last' ? '' : ' · em curso'}</p>
    </div>
    <div class="periods" role="group" aria-label="Período da dashboard" style:--index={periodIndex}>
      {#each periods as [key, label]}
        <button aria-pressed={report.period === key} onclick={() => onPeriod(key)}>{label}</button>
      {/each}
    </div>
  </header>
  <div class="measures" role="group" aria-label="Indicador do gráfico">
    {#each metrics as [key, label], i}
      {@const Icon = icons[key]}
      {@const change = previous ? current[key] - previous[key] : 0}
      <button
        aria-pressed={metric === key}
        onclick={() => (metric = key)}
        aria-controls="sales-trend"
        title={previous
          ? report.previousLabel + ' · ' + metricValue(key, previous[key])
          : undefined}
      >
        <span class="label"><Icon size={16} aria-hidden="true" />{label}</span>
        <strong><Amount value={metricValue(key, current[key])} subtle /></strong>
        <span class="base">
          {#if previous}
            <small
              class:gain={change > 0 && !!previous[key]}
              class:loss={change < 0 && !!previous[key]}
            >
              {#if change && previous[key]}
                {#if change > 0}<ArrowUpRight size={15} /><span class="sr-only">Subida de </span>
                {:else}<ArrowDownRight size={15} /><span class="sr-only">Descida de </span>{/if}
              {/if}{delta(key)}
            </small>
            <span class="sr-only"
              >em relação a {report.previousLabel}, {metricValue(key, previous[key])}</span
            >
          {/if}
          {#if report.series.length > 1}
            <svg
              class="spark"
              viewBox="0 -12 1000 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d={spark[i]!.line}
                stroke="currentColor"
                fill="none"
                vector-effect="non-scaling-stroke"
                stroke-width="1.7"
              />
            </svg>
          {/if}
        </span>
      </button>
    {/each}
  </div>
  <div class="trends">
    <div class="surface" id="sales-trend"><SalesChart {report} {metric} /></div>
    <div class="surface"><BestSellers {report} /></div>
  </div>
</section>
<section class="overview" id="financas" tabindex="-1" aria-label="Finanças">
  <header>
    <div>
      <h2>Finanças</h2>
      <p>{report.label}</p>
    </div>
    <a href={crmPath('/financeiro' + report.query)}>Ver despesas <ArrowUpRight size={16} /></a>
  </header>
  <FinanceSummary {report} {data} />
</section>

<style>
  .overview {
    container: business / inline-size;
    min-width: 0;
    display: grid;
    gap: var(--dash-gap);
    font-variant-numeric: tabular-nums;
  }
  header,
  .label,
  .base,
  small,
  a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px;
  }
  p,
  small {
    font: 500 12px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  p {
    margin-top: 3px;
  }
  a {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-muted);
    padding: 10px;
    border-radius: 6px;
  }
  a:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .periods {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    margin-left: auto;
    background: var(--color-control, var(--color-bg-0));
    border-radius: 8px;
    box-shadow: 0 0 0 1px var(--color-border);
    padding: 3px;
    position: relative;
  }
  .periods::before {
    content: '';
    position: absolute;
    inset: 3px auto 3px 3px;
    width: calc((100% - 6px) / 5);
    transform: translateX(calc(100% * var(--index)));
    background: var(--color-bg-3);
    border: 1px solid var(--color-border-strong);
    border-radius: 6px;
  }
  .periods button {
    position: relative;
    min-height: 36px;
    padding: 4px 13px;
    font: 550 13px/1.3 var(--font-sans);
    color: var(--color-text-muted);
    border-radius: 6px;
  }
  button[aria-pressed='true'],
  button:hover {
    color: var(--color-text);
  }

  .periods button {
    box-shadow: none;
  }
  .measures,
  .trends {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--dash-gap);
  }
  .measures button,
  .surface {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    min-width: 0;
    overflow: hidden;
  }
  .surface {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .measures button {
    position: relative;
    display: grid;
    grid-template-rows: auto 1fr auto;
    gap: 12px;
    padding: clamp(16px, 1.6cqi, 23px);
    text-align: left;
    color: var(--color-text-muted);
    font: 550 14px/1.35 var(--font-sans);
    box-shadow: none;
    background-image: linear-gradient(115deg, var(--color-bg-2), transparent 90%);
  }
  .measures button:hover {
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
  .measures button[aria-pressed='true'] {
    color: var(--color-text);
    background-color: var(--color-bg-3);
    border-color: var(--color-border-strong);
  }
  .measures button::before {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 2px;
    transform: scaleX(0);
    opacity: 0;
    background: var(--color-red-soft);
  }
  .measures button[aria-pressed='true']::before {
    opacity: 1;
    transform: scaleX(1);
  }
  .measures button[aria-pressed='true'] :is(.spark, .label) {
    color: var(--color-text);
  }
  .measures button[aria-pressed='true'] .spark {
    color: var(--color-red-soft);
  }
  strong {
    min-width: 0;
    overflow-wrap: anywhere;
    letter-spacing: -0.04em;
    font: 720 clamp(20px, 2.1cqi, 32px)/1.22 var(--font-sans);
    color: var(--color-text);
  }
  .base {
    min-height: 22px;
    justify-content: space-between;
  }
  .spark {
    width: 34%;
    height: 22px;
    opacity: 0.85;
  }
  small {
    font-weight: 600;
    gap: 3px;
  }
  .gain {
    color: var(--color-success);
  }
  .loss {
    color: var(--color-danger);
  }
  .trends {
    grid-template-columns: minmax(0, 1.9fr) minmax(310px, 1fr);
  }
  @container business (width < 940px) {
    .measures {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    strong {
      font-size: clamp(16px, 3cqi, 24px);
    }
  }
  @container business (width < 790px) {
    .trends {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container business (width < 705px) {
    .periods {
      width: 100%;
    }
    .periods button {
      padding: 5px 2px;
      font-size: 12px;
      min-height: 40px;
    }
  }
  @container business (width < 490px) {
    .measures {
      gap: 9px;
    }
    .measures button {
      padding: 13px 10px;
      gap: 7px;
      font-size: 12px;
    }
    .label {
      gap: 5px;
    }
    .label :global(svg) {
      display: none;
    }
    small {
      font-size: 11px;
    }
    .spark {
      height: 16px;
    }
  }
  @container business (width < 345px) {
    .periods {
      grid-template-columns: repeat(6, 1fr);
    }
    .periods button {
      grid-column: span 2;
    }
    .periods button:nth-child(-n + 2) {
      grid-column: span 3;
    }
    .periods::before {
      display: none;
    }
    .periods button[aria-pressed='true'] {
      background: var(--color-bg-3);
    }
    strong {
      font-size: 14px;
    }
    .spark {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    a,
    .spark {
      transition:
        color 190ms,
        background-color 220ms,
        border-color 220ms;
    }
    .periods::before,
    .measures button::before {
      transition:
        transform 300ms var(--ease-brand),
        opacity 200ms;
    }
    path {
      transition: d 340ms var(--ease-brand);
    }
    .measures button:active {
      background-color: var(--color-bg-3);
    }
  }
</style>
