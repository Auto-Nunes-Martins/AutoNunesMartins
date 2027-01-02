<script lang="ts">
  import GrowingRegion from './GrowingRegion.svelte';
  import PeriodFocus from './PeriodFocus.svelte';
  import { tick } from 'svelte';
  import SalesSimulator from './SalesSimulator.svelte';
  import PeriodLedger from './PeriodLedger.svelte';
  import PeriodMap from './PeriodMap.svelte';
  import type { LayoutId } from './layouts';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import SelectionRail from './SelectionRail.svelte';
  import type { Snippet } from 'svelte';
  import {
    ArrowLeft,
    ArrowRight,
    ChartColumn,
    ChartSpline,
    ChartNoAxesCombined,
    Grid2X2,
    ListOrdered,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import FinanceSummary from './FinanceSummary.svelte';
  import SalesChart from './SalesChart.svelte';
  import ResultBridge from './ResultBridge.svelte';
  import {
    metrics,
    metricValue,
    readingIndex,
    chartMoney,
    periods,
    type Performance,
    type Period,
    type Metric,
  } from './performance';

  let {
    report,
    data,
    onPeriod,
    between,
    detailKey = $bindable(''),
    afterCosts = $bindable(false),
    view = 'original',
    metric = $bindable<Metric>('revenue'),
  }: {
    report: Performance;
    data: DashboardPayload;
    onPeriod: (period: Period) => void;
    between?: Snippet;
    detailKey?: string;
    afterCosts?: boolean;
    metric?: Metric;
    view?: LayoutId;
  } = $props();

  const modes = [
    ['Combinado', ChartNoAxesCombined],
    ['Linhas', ChartSpline],
    ['Barras', ChartColumn],
  ] as const;
  let mode = $state<(typeof modes)[number][0]>('Combinado');
  let tiled = $state(true);
  let tabular = $state(true);
  const ledger = $derived(view === 'agenda' && tabular);
  const calendar = $derived(view === 'pulso' && tiled);
  let hover = $state('');
  const detail = $derived(report.series.find((row) => row.key === detailKey));
  const point = $derived(
    (hover && report.series.find((row) => row.key === hover)) ||
      report.series[readingIndex(report, metric, detailKey)]!,
  );
  const position = $derived(report.series.indexOf(point));
  let returnTo = $state<{ selected: string; period: Period; label: string; zoom: Period }>();
  let section: HTMLElement;
  const dayScale = $derived(
    !report.daily &&
      !!data.analytics &&
      !!detail &&
      (detail.key === data.salesChart.monthKeys.at(-1)
        ? 'month'
        : detail.key === data.salesChart.monthKeys.at(-2)
          ? 'last'
          : undefined),
  );
  const showingDays = $derived(returnTo && report.period === returnTo.zoom);
  async function returnFocus(back = false) {
    await tick();
    const plot =
      section.querySelector<HTMLElement>(
        back
          ? '.history .return'
          : '.columns[role=slider], .tiles button[aria-pressed=true], .record button[aria-expanded=true]',
      ) ?? section.querySelector<HTMLElement>('.tiles button, .record button');
    (plot ?? section).focus({ preventScroll: true });
  }
  function zoom() {
    if (!dayScale || !detail) return;
    const target = dayScale;
    returnTo = { selected: detail.key, period: report.period, label: report.label, zoom: target };
    select('');
    onPeriod(target);
    void returnFocus(true);
    section.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  function previous() {
    if (!returnTo) return;
    onPeriod(returnTo.period);
    select(returnTo.selected);
    returnTo = undefined;
    void returnFocus();
  }
  function choosePeriod(next: Period) {
    returnTo = undefined;
    if (next !== report.period) {
      detailKey = '';
      hover = '';
    }
    onPeriod(next);
  }
  function select(key: string) {
    hover = '';
    detailKey = key;
  }
</script>

{#snippet periodPicker(name: string)}
  <div class="periods" role="group" aria-label={name}>
    <SelectionRail value={report.period} filled />
    {#each periods as [key, label]}
      <button aria-pressed={report.period === key} onclick={() => choosePeriod(key)}>{label}</button
      >
    {/each}
  </div>
{/snippet}

<section class="overview" bind:this={section} id="resumo" tabindex="-1" aria-label="Desempenho">
  <div class="controls">
    <header>
      <div class="summary-label">
        <h2>Desempenho</h2>
        {#if report.daily}<span>{report.partial ? 'Até ' + report.partial : report.label}</span
          >{/if}
      </div>
      {@render periodPicker('Período de desempenho')}
    </header>
    {#if report.taxReview}
      <a class="pending-vat" href={crmPath('/vendas' + report.query + '&vista=analise')}>
        <span
          >Lucro e resultado provisórios · IVA por apurar em {report.taxReview}
          {report.taxReview === 1 ? 'venda' : 'vendas'}</span
        >
        <ArrowRight size={15} aria-hidden="true" />
      </a>
    {/if}
    <GrowingRegion open={!!showingDays} clip>
      <div class="history">
        <button type="button" class="return" onclick={previous}
          ><ArrowLeft size={16} /> {returnTo?.label ?? 'Voltar aos meses'}</button
        >
        <span>{report.label} · por dia</span>
      </div>
    </GrowingRegion>
    <div class="tools" class:tabular={ledger}>
      {#if ledger}
        <div class="sheet-name">
          Movimentos {report.daily ? 'por dia' : 'por mês'} <span>{report.label}</span>
        </div>
      {:else}
        <div class="measures" role="group" aria-label="Indicador do gráfico">
          <SelectionRail value={metric} />
          {#each metrics as [key, label]}
            <button
              aria-pressed={metric === key}
              onclick={() => (metric = key)}
              aria-controls="sales-trend"
              title={label + ' · ' + metricValue(key, report.current[key])}
            >
              <span>{label}</span>
              <strong class:long={key !== 'count' && chartMoney(report.current[key]).length > 12}
                ><Amount
                  value={key === 'count'
                    ? metricValue(key, report.current[key])
                    : chartMoney(report.current[key])}
                  subtle
                /></strong
              >
            </button>
          {/each}
        </div>
      {/if}
      <div class="modes" role="group" aria-label="Tipo de gráfico">
        <SelectionRail value={ledger ? 'Tabela' : calendar ? 'Mapa' : mode} filled />
        {#if view === 'agenda'}
          <button
            aria-pressed={ledger}
            aria-label="Tabela"
            title="Tabela"
            onclick={() => {
              tabular = true;
              hover = '';
            }}><ListOrdered size={17} aria-hidden="true" /></button
          >
        {/if}
        {#if view === 'pulso'}
          <button
            aria-pressed={calendar}
            aria-label="Calendário"
            title="Calendário"
            onclick={() => {
              tiled = true;
              hover = '';
            }}><Grid2X2 size={17} aria-hidden="true" /></button
          >
        {/if}
        {#each modes as [name, Icon]}
          <button
            aria-pressed={!ledger && !calendar && mode === name}
            aria-label={name}
            title={name}
            onclick={() => {
              mode = name;
              if (view === 'agenda') tabular = false;
              if (view === 'pulso') tiled = false;
              hover = '';
            }}
          >
            <Icon size={17} aria-hidden="true" />
          </button>
        {/each}
      </div>
    </div>
  </div>
  <GrowingRegion>
    {#if ledger}
      <PeriodLedger {report} selected={detailKey} onPick={select} />
    {:else}
      <div id="sales-trend">
        {#if calendar}
          <PeriodMap
            {report}
            {metric}
            {detailKey}
            active={position}
            onPick={select}
            onPreview={(key) => (hover = key)}
          />
        {:else}
          <SalesChart
            {report}
            {metric}
            {mode}
            {detailKey}
            active={position}
            onPick={select}
            onPreview={(key) => (hover = key)}
          />
        {/if}
        <ResultBridge {point} {position} {report} onPick={select} />
      </div>
    {/if}
  </GrowingRegion>
  <PeriodFocus
    {detail}
    {report}
    {metric}
    onClose={() => {
      select('');
      void returnFocus();
    }}
    onZoom={zoom}
    canZoom={!!dayScale}
  />
</section>
{@render between?.()}
<section class="overview" id="financas" tabindex="-1" aria-label="Finanças">
  <header>
    <div class="heading">
      <h2>Finanças</h2>
      <p>
        {report.span}{#if report.partial}<span class="partial-label">Em curso</span>{/if}
      </p>
    </div>
    {@render periodPicker('Período das finanças')}
    <a href={crmPath('/financeiro' + report.query)}
      >Ver despesas <ArrowRight size={15} aria-hidden="true" /></a
    >
  </header>
  {#if view === 'cockpit'}<SalesSimulator {report} />{/if}
  <FinanceSummary bind:afterCosts {view} {report} {data} {detail} onSelect={select} />
</section>

<style>
  .partial-label {
    display: inline-block;
    font-size: 12px;
    color: var(--color-text-muted);
    margin-left: 10px;
  }
  .summary-label {
    display: flex;
    align-items: baseline;
    gap: 3px 12px;
    flex-wrap: wrap;
  }
  .summary-label span {
    white-space: nowrap;
    font: 565 12.5px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .history {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 24px;
    align-items: center;
    margin-block: 12px 2px;
    color: var(--color-text-muted);
    font: 500 13px/1.3 var(--font-sans);
  }
  .return {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding-inline: 0;
    color: var(--color-text);
    background: none;
    box-shadow: none;
    border: 0;
    font: 550 13px/1.3 var(--font-sans);
  }
  .return:hover {
    color: var(--color-red-soft);
  }
  @media (prefers-reduced-motion: no-preference) {
    .return :global(svg) {
      transition: translate 360ms var(--ease-brand);
    }
    .return:hover :global(svg) {
      translate: -3px 0;
    }
  }

  .overview {
    --line: var(--dash-line, var(--color-border));
    --gutter: clamp(20px, 2.4cqi, 42px);
    container: business / inline-size;
    min-width: 0;
    font-variant-numeric: tabular-nums;
    outline: none;
  }
  h2 {
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  header,
  .tools,
  .measures,
  .modes,
  a {
    display: flex;
    align-items: center;
  }
  header {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 20px;
    min-height: 42px;
  }
  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 16px;
  }
  header p {
    color: var(--color-text-muted);
    font-size: 13px;
    margin-right: auto;
  }
  header a,
  button {
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
    box-shadow: none;
    min-height: 42px;
  }
  a {
    gap: 6px;
  }
  #financas header {
    margin-bottom: 22px;
  }
  .periods {
    border: 0;
    background: var(--color-bg-2);
    border-radius: 17px;
    padding: 3px;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    position: relative;
    margin-left: auto;
  }
  .measures,
  .modes {
    position: relative;
  }
  .modes {
    gap: 3px;
  }
  .modes button,
  .periods button {
    position: relative;
  }
  .periods button {
    min-height: 44px;
    border-radius: 14px;
    padding-inline: 9px;
    position: relative;
  }
  button[aria-pressed='true'],
  button:hover,
  a:hover {
    color: var(--color-text);
  }
  .tools {
    border-bottom: 1px solid var(--line);
    margin-block: 12px clamp(18px, 2.1cqi, 32px);
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }
  .measures {
    gap: clamp(4px, 0.9cqi, 14px);
    flex: 1;
    max-width: min(100%, 960px);
    display: grid;
    grid-template-columns: 1.18fr 0.62fr 1fr 1fr;
  }
  .measures button {
    display: grid;
    gap: 6px;
    min-width: 0;
    justify-items: start;
    padding: 13px clamp(4px, 1.2cqi, 20px) 15px;
    position: relative;
    border-radius: var(--radius-btn) var(--radius-btn) 0 0;
    text-align: left;
  }
  .measures button[aria-pressed='true'] {
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--color-red-soft) 10%, transparent),
      transparent
    );
  }
  .measures button::before {
    content: '';
    pointer-events: none;
    position: absolute;
    inset: 0;
    opacity: 0;
    background: radial-gradient(
      ellipse at var(--beam-x, 50%) var(--beam-y, 50%),
      color-mix(in srgb, var(--color-text) 9%, transparent),
      transparent 70%
    );
  }
  .measures button:hover::before {
    opacity: 1;
  }
  .measures button:hover {
    background-color: var(--color-interaction-hover);
  }
  .measures > :global(span) {
    background: var(--color-red-soft);
  }
  .measures strong {
    font: 635 clamp(18px, 2.15cqi, 31px)/1.18 var(--font-numeric);
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    min-width: 0;
  }
  .measures button[aria-pressed='false'] strong {
    color: color-mix(in srgb, var(--color-text) 69%, var(--color-text-muted));
  }
  @container business (width < 790px) {
    .measures {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .measures button {
      padding: 8px 10px 12px;
    }
    .measures strong {
      font-size: clamp(16px, 4.6cqi, 23px);
    }
  }
  @container business (width < 365px) {
    .measures button {
      padding-inline: 6px;
    }
    .measures strong {
      font-size: clamp(16px, 5.25cqi, 19px);
    }
  }
  .modes {
    padding: 3px;
    border: 0;
    border-radius: 17px;
    background: var(--color-bg-2);
  }
  .modes button {
    display: grid;
    place-items: center;
    width: 44px;
    min-height: 44px;
    border-radius: var(--radius-btn);
  }

  .modes button:hover:not([aria-pressed='true']),
  .periods button:hover:not([aria-pressed='true']) {
    background: var(--color-interaction-hover);
  }
  #sales-trend {
    display: grid;
    grid-template-columns: minmax(0, 1.74fr) minmax(343px, 1fr);
    gap: var(--gutter);
  }
  @container business (width < 930px) {
    #financas header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
    }
    #financas header a {
      grid-area: 1/2;
    }
    #financas .periods {
      grid-column: 1/-1;
      width: 100%;
    }
  }
  @container business (width < 839px) {
    #sales-trend {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container business (width < 720px) {
    .periods {
      width: 100%;
      border-bottom: 1px solid var(--line);
    }
    .periods button {
      padding-inline: 1px;
    }
  }
  @container business (width < 640px) {
    .periods {
      grid-template-columns: 18% 26% 17% 19% 20%;
    }

    .periods button {
      border-radius: var(--radius-btn);
      min-height: 44px;
    }

    .tools {
      display: contents;
    }
    .controls {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      row-gap: 10px;
      align-items: center;
      margin-bottom: 16px;
    }
    #resumo header {
      display: contents;
    }
    #resumo h2 {
      font-size: 16px;
      grid-row: 1;
      grid-column: 1;
    }
    .modes {
      justify-self: end;
      grid-column: 2;
      grid-row: 1;
    }
    .periods,
    .measures,
    #sales-trend {
      grid-column: 1/-1;
    }
    button {
      font-size: 12px;
    }
    .measures {
      gap: 6px;
      border-bottom: 1px solid var(--line);
      justify-content: space-between;
    }
    .heading {
      display: grid;
    }
  }
  @container business (width < 345px) {
    .modes button {
      width: 34px;
    }
    .periods {
      grid-template-columns: repeat(6, 1fr);
    }
    .periods button {
      grid-column: span 2;
    }
    .periods button:nth-of-type(-n + 2) {
      grid-column: span 3;
    }
  }
  @media (pointer: coarse) {
    .modes button {
      min-height: 42px;
      width: clamp(34px, 10cqi, 42px);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    a {
      transition:
        color 240ms,
        background-color 270ms;
    }

    .measures button::before {
      transition: opacity 280ms;
    }
    .modes :global(svg) {
      transition: scale 310ms var(--ease-brand);
    }
    .modes button:active :global(svg) {
      scale: 0.86;
    }
    a :global(svg) {
      transition: translate 180ms var(--ease-brand);
    }
    a:hover :global(svg) {
      translate: 2px -2px;
    }
  }

  .tools.tabular {
    margin: 14px 0 0;
    padding-bottom: 12px;
  }
  .sheet-name {
    font: 530 14px/1.35 var(--font-sans);
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .sheet-name span {
    color: var(--color-text-muted);
    font-weight: 440;
  }
  @container business (width<640px) {
    .sheet-name {
      display: none;
    }
    .tabular .modes button {
      width: 34px;
    }
  }
  @container business (width<352px) {
    .controls:has(.modes button:nth-of-type(4)) .modes {
      grid-area: 3/1/4/-1;
      justify-self: start;
    }
    .controls:has(.modes button:nth-of-type(4)) .periods {
      grid-row: 2;
    }
  }
  .pending-vat {
    display: flex;
    width: fit-content;
    gap: 8px;
    align-items: center;
    font: 590 13px/1.45 var(--font-sans);
    color: var(--color-warning);
    min-height: 44px;
  }
  .pending-vat :global(svg) {
    flex: none;
  }
  .pending-vat:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .measures button {
    font-weight: 620;
  }
  .measures strong.long {
    font-size: clamp(15px, 1.8cqi, 23px);
  }
  .measures button:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  .periods button,
  .modes button {
    min-width: 44px;
    min-height: 44px;
    font-weight: 595;
  }
  .modes button {
    width: 44px;
  }
  .periods,
  .modes {
    gap: 0;
  }
  .periods :global(.rail),
  .modes :global(.rail) {
    border-radius: 14px;
  }
  .periods button[aria-pressed='true'] {
    font-weight: 700;
  }
  @container business (width<910px) {
    .measures strong.long {
      font-size: clamp(14px, 4cqi, 21px);
    }
    .measures:has(strong.long) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container business (width<640px) {
    .pending-vat {
      grid-column: 1/-1;
    }
    .periods {
      font-size: 12px;
    }
    .measures {
      align-items: stretch;
    }
    .measures button {
      align-content: space-between;
    }
  }
  @container business (width<355px) {
    .controls .summary-label {
      grid-column: 1/-1;
    }
    .controls:has(.modes button:nth-of-type(4)) .modes {
      grid-area: 3/1/4/-1;
      justify-self: start;
    }
    .controls:has(.modes button:nth-of-type(4)) .periods {
      grid-row: 2;
    }
  }
  @container business (width<287px) {
    .measures:has(strong.long) {
      grid-template-columns: 1fr;
    }
    .controls .modes {
      grid-area: 3/1/4/-1;
      justify-self: start;
    }
    .controls .periods {
      grid-row: 2;
    }
    .measures button {
      padding-inline: 3px;
    }
    .measures button span {
      font-size: 11.5px;
    }
  }
</style>
