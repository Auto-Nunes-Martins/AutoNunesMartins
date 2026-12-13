<script lang="ts">
  import { ArrowUpRight, ArrowDownRight, ChartNoAxesCombined } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatEUR } from '$lib/utils/format';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import InfoTip from '../common/InfoTip.svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import SalesChart from './SalesChart.svelte';
  import BestSellers from './BestSellers.svelte';
  import VatSummary from './VatSummary.svelte';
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
  const breakdown = [
    ['profit', 'Lucro das vendas'],
    ['expenses', 'Despesas operacionais'],
    ['result', 'Resultado após despesas'],
  ] as const;
  const maximum = $derived(
    Math.max(
      1,
      ...breakdown.map(([key]) => Math.max(Math.abs(current[key]), Math.abs(previous?.[key] ?? 0))),
    ),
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
    if (!base) return change ? 'Sem base de comparação' : 'Sem variação';
    return change ? pct.format(Math.abs((change / base) * 100)) + '%' : 'Sem variação';
  }
</script>

<section class="overview" aria-label="Resumo">
  <header>
    <h2>Resumo</h2>
    <div class="periods" role="group" aria-label="Período da dashboard" style:--index={periodIndex}>
      {#each periods as [key, label]}
        <button aria-pressed={report.period === key} onclick={() => onPeriod(key)}>{label}</button>
      {/each}
    </div>
  </header>
  <div class="panel">
    <div class="caption" aria-live="polite" aria-atomic="true">
      <ChartNoAxesCombined size={17} aria-hidden="true" />
      <b>{report.label}{report.period === 'last' ? '' : ' · em curso'}</b>
      {#if previous}<span>Comparação com {report.previousLabel}</span>{/if}
    </div>
    <div class="measures" role="group" aria-label="Indicador do gráfico">
      {#each metrics as [key, label]}
        {@const change = previous ? current[key] - previous[key] : 0}
        <button aria-pressed={metric === key} onclick={() => (metric = key)}>
          <span>{label}</span>
          <strong><Amount value={metricValue(key, current[key])} subtle /></strong>
          {#if previous}
            <small
              class:gain={change > 0 && !!previous[key]}
              class:loss={change < 0 && !!previous[key]}
            >
              {#if change && previous[key]}
                {#if change > 0}<ArrowUpRight size={15} /><span class="sr-only">Subida de </span>
                {:else}<ArrowDownRight size={15} /><span class="sr-only">Descida de </span>{/if}
              {/if}
              {delta(key)}
              {#if previous[key] && change}<span class="comparison"
                  >{metricValue(key, previous[key])}</span
                >{/if}
            </small>
          {/if}
        </button>
      {/each}
    </div>
    <div class="trends">
      <SalesChart {report} {metric} />
      <BestSellers {report} />
    </div>
  </div>
  <header class="finance-header">
    <h2>Finanças</h2>
    <span>{report.label}</span>
    <a href={crmPath('/financeiro' + report.query)}
      >Ver Finanças <ArrowUpRight size={16} aria-hidden="true" /></a
    >
  </header>
  <section class="panel" aria-label="Finanças">
    <div class="finance" class:with-vat={!!data.fiscalVat}>
      <div class="result">
        <h3>
          Resultado de gestão
          <InfoTip
            label="Como é calculado o resultado"
            text="Lucro das vendas menos despesas operacionais registadas no período. O lucro já inclui os custos das viaturas e as comissões líquidas."
            note="Exclui reembolsos por regularizar. O gráfico compara a dimensão dos montantes. Os valores negativos são assinalados a vermelho."
          />
        </h3>
        <div class="legend">
          <span>{report.label}</span>{#if previous}<span>{report.previousLabel}</span>{/if}
        </div>
        {#each breakdown as [key, label]}
          <div class="bridge">
            <div>{label}</div>
            <strong class:loss={current[key] < 0}
              ><Amount value={formatEUR(current[key])} subtle /></strong
            >
            <div class="tracks" aria-hidden="true">
              <i
                class:negative={current[key] < 0}
                style:width={(Math.abs(current[key]) * 100) / maximum + '%'}
              ></i>
              {#if previous}<i
                  class:negative={previous[key] < 0}
                  style:width={(Math.abs(previous[key]) * 100) / maximum + '%'}
                ></i>{/if}
            </div>
            {#if previous}<span class="prior"
                ><span class="sr-only">{report.previousLabel}</span>{formatEUR(previous[key])}</span
              >{/if}
          </div>
        {/each}
      </div>
      {#if data.fiscalVat}
        <VatSummary
          data={data.fiscalVat}
          selectedMonths={report.months}
          monthKeys={data.salesChart.monthKeys}
        />
      {/if}
    </div>
    <dl>
      <div>
        <dt>Preço médio de venda</dt>
        <dd>{formatEUR(current.ticket)}</dd>
      </div>
      <div>
        <dt>Lucro por viatura</dt>
        <dd>{formatEUR(current.unitProfit)}</dd>
      </div>
      <div>
        <dt>Margem das vendas</dt>
        <dd>{current.margin == null ? '—' : pct.format(current.margin) + '%'}</dd>
      </div>
      <div>
        <dt>Comissões líquidas</dt>
        <dd>{formatEUR(current.commission)}</dd>
      </div>
    </dl>
  </section>
</section>

<style>
  .overview {
    container: business / inline-size;
    min-width: 0;
    --space: clamp(16px, 2vw, 24px);
    --muted: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  header,
  .caption,
  h3,
  .legend,
  .legend span,
  small,
  a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    margin-bottom: 16px;
    flex-wrap: wrap;
    gap: 12px;
  }
  h2 {
    font: 700 21px/1.3 var(--font-sans);
    letter-spacing: -0.04em;
  }
  h3 {
    font: 650 16px/1.3 var(--font-sans);
    letter-spacing: -0.02em;
  }
  header > span,
  .caption span,
  .legend,
  dt,
  small,
  .prior {
    color: var(--muted);
    font: 500 12px/1.45 var(--font-sans);
  }
  a {
    font-size: 13px;
    font-weight: 600;
    margin-left: auto;
    padding: 8px;
    border-radius: 6px;
    color: var(--muted);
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
    color: var(--muted);
    border-radius: 6px;
  }
  button[aria-pressed='true'],
  button:hover {
    color: var(--color-text);
  }
  .panel {
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    overflow: hidden;
  }
  .caption {
    padding: 14px var(--space);
    font-size: 13px;
    background: linear-gradient(112deg, var(--color-bg-3), transparent 82%);
    flex-wrap: wrap;
  }
  .caption span {
    margin-left: auto;
  }
  .measures,
  dl {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-top: 1px solid var(--color-border);
    background: var(--color-control, var(--color-bg-0));
  }
  .measures button,
  dl div {
    display: grid;
    align-content: start;
    gap: 6px;
    min-width: 0;
    padding: 18px var(--space);
    text-align: left;
    overflow-wrap: anywhere;
    position: relative;
  }
  .measures button {
    font: 550 13px/1.35 var(--font-sans);
    color: var(--muted);
  }
  .measures button + button,
  dl div + div {
    border-inline-start: 1px solid var(--color-border);
  }
  .measures button::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: var(--space);
    right: var(--space);
    height: 3px;
    border-radius: 3px 3px 0 0;
    transform: scaleX(0);
    background: var(--color-red-soft);
  }
  .measures button:hover {
    background-color: var(--color-bg-2);
    color: var(--color-text);
  }
  .measures button[aria-pressed='true'] {
    background-color: var(--color-bg-3);
    color: var(--color-text);
  }
  .measures button[aria-pressed='true']::after {
    transform: scaleX(1);
  }
  .measures strong {
    font: 700 clamp(21px, 2.65cqi, 36px)/1.16 var(--font-display);
    letter-spacing: -0.015em;
    color: var(--color-text);
  }
  small {
    gap: 4px;
    flex-wrap: wrap;
  }
  .comparison {
    color: var(--muted);
    margin-left: 5px;
  }
  .measures small {
    min-height: 1.5em;
  }
  .measures strong {
    min-width: 0;
  }
  .gain {
    color: var(--color-success);
  }
  .loss {
    color: var(--color-danger);
  }
  .trends,
  .finance {
    display: grid;
    grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr);
  }
  .trends {
    border-top: 1px solid var(--color-border);
  }
  .trends > :global(* + *),
  .finance > :global(* + *) {
    border-left: 1px solid var(--color-border);
  }
  .finance-header {
    margin-top: 30px;
  }
  .finance {
    grid-template-columns: 1fr;
  }
  .finance.with-vat {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  }
  .result {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: start;
    min-width: 0;
    padding: var(--space);
    background: linear-gradient(120deg, var(--color-bg-2), transparent);
  }
  .legend {
    gap: 16px;
    flex-wrap: wrap;
    margin: 8px 0 20px;
  }
  .legend span::before {
    content: '';
    width: 10px;
    height: 7px;
    border-radius: 2px;
    background: var(--color-text);
  }
  .legend span + span::before {
    background: var(--color-text-muted);
  }
  .result h3,
  .legend,
  .bridge {
    grid-column: 1/-1;
  }
  .bridge {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-columns: subgrid;
    align-items: center;
    gap: 4px 18px;
    font-size: 13px;
    font-weight: 550;
    margin-top: 16px;
  }
  .bridge:last-child {
    padding-top: 16px;
    border-top: 1px solid var(--color-border);
  }
  .bridge strong,
  .prior {
    text-align: right;
  }
  .bridge strong {
    font-size: 16px;
  }
  .bridge:last-child strong {
    font-size: 20px;
    letter-spacing: -0.025em;
  }
  .tracks {
    display: grid;
    gap: 3px;
    max-width: 100%;
  }
  i {
    height: 6px;
    border-radius: 2px;
    background: var(--color-text);
  }
  i + i {
    height: 4px;
    background: var(--muted);
  }
  i.negative {
    background: var(--color-danger);
  }
  i + i.negative {
    opacity: 0.65;
  }
  dd {
    font: 650 clamp(16px, 1.7cqi, 24px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  button:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: -3px;
  }
  @container business (width < 1050px) {
    .comparison {
      display: none;
    }
  }
  @container business (width < 805px) {
    .trends,
    .finance.with-vat {
      grid-template-columns: minmax(0, 1fr);
    }
    .trends > :global(* + *),
    .finance > :global(* + *) {
      border-left: 0;
      border-top: 1px solid var(--color-border);
    }
    .measures,
    dl {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .measures button:nth-child(odd),
    dl div:nth-child(odd) {
      border-left: 0;
    }
    .measures button:nth-child(n + 3),
    dl div:nth-child(n + 3) {
      border-top: 1px solid var(--color-border);
    }
    .periods {
      width: 100%;
      margin-left: 0;
    }
    .periods button {
      padding: 4px;
      min-height: 44px;
    }
  }
  @container business (width < 510px) {
    .caption span {
      margin-left: 0;
      width: 100%;
    }
    .periods button {
      font-size: 12px;
      padding: 4px 1px;
    }
    .measures button,
    dl div {
      padding: 14px 11px;
    }
    .measures strong {
      font-size: clamp(16px, 5.25cqi, 22px);
    }
    .finance-header {
      gap: 6px;
    }
    .finance-header span {
      order: 3;
      flex-basis: 100%;
    }
    .legend {
      gap: 6px 12px;
    }
    .bridge {
      column-gap: 8px;
      font-size: 12px;
    }
    .bridge strong {
      font-size: 14px;
    }
    .bridge:last-child strong {
      font-size: 16px;
    }
    .bridge strong,
    .prior {
      max-width: 42cqi;
      overflow-wrap: anywhere;
    }
  }
  @container business (width < 335px) {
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
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    a {
      transition:
        background-color 180ms,
        color 180ms;
    }
    .periods::before,
    .measures button::after {
      transition: transform 300ms var(--ease-brand);
    }
    i {
      transition:
        width 340ms var(--ease-brand),
        background-color 180ms;
    }
  }
</style>
