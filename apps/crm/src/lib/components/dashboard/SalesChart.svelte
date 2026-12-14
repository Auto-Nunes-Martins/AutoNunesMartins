<script lang="ts">
  import { ChartColumn, ChartSpline, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { salesChartGeometry } from './salesChartGeometry';
  import { metrics, metricValue, type Metric, type Performance } from './performance';

  let { report, metric }: { report: Performance; metric: Metric } = $props();
  const id = $props.id();
  let bars = $state(false);
  let picked = $state('');
  let hover = $state('');
  const series = $derived(report.series);
  let compare = $state(true);
  const values = $derived(series.map((row) => row[metric]));
  const former = $derived(
    compare ? series.flatMap((row) => (row.comparison ? [row.comparison[metric]] : [])) : [],
  );
  const chart = $derived(salesChartGeometry(values, former));
  const reference = $derived(salesChartGeometry(former, values));
  const selected = $derived.by(() => {
    const index = series.findIndex((row) => row.key === picked);
    return index >= 0 ? index : series.length - 1;
  });
  const active = $derived(
    hover && series.some((row) => row.key === hover)
      ? series.findIndex((row) => row.key === hover)
      : selected,
  );
  const row = $derived(series[active]!);
  const metricLabel = $derived(metrics.find(([key]) => key === metric)![1]);
  const floor = $derived(chart.ticks.at(-1)!);
  const zero = $derived((-floor * 100) / (chart.ceiling - floor));
  const empty = $derived(series.every((point) => point[metric] === 0));
  const scale = $derived(Math.max(Math.abs(floor), chart.ceiling));
  const divisor = $derived(scale >= 1000000 ? 1000000 : scale >= 1000 ? 1000 : 1);
  function axis(n: number) {
    if (!n) return '0';
    return (
      (n / divisor).toLocaleString('pt-PT', { maximumFractionDigits: 3 }) +
      (divisor === 1000000 ? ' M' : divisor === 1000 ? ' k' : '')
    );
  }
  function select(index: number) {
    hover = '';
    picked = series[Math.max(0, Math.min(series.length - 1, index))]!.key;
  }
  function pointAt(event: PointerEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    const rect = event.currentTarget.getBoundingClientRect();
    const i = Math.floor(((event.clientX - rect.left) / rect.width) * series.length);
    if (event.buttons === 1) select(i);
    else if (event.pointerType === 'mouse') hover = series[i]?.key ?? '';
  }
  function move(event: KeyboardEvent) {
    const target = (
      {
        ArrowLeft: selected - 1,
        ArrowDown: selected - 1,
        ArrowRight: selected + 1,
        ArrowUp: selected + 1,
        Home: 0,
        End: series.length - 1,
      } as Record<string, number>
    )[event.key];
    if (typeof target === 'number') {
      event.preventDefault();
      select(target);
    }
  }
</script>

<section class="chart" aria-label="Evolução de {metricLabel.toLowerCase()}">
  <header>
    <div>
      <h3>Evolução · {metricLabel}</h3>
      <span
        >{report.daily ? 'Por dia' : 'Por mês'}{metric === 'count' ? ' · viaturas' : ' · €'}</span
      >
    </div>
    <div class="modes" role="group" aria-label="Tipo de gráfico">
      <button aria-pressed={!bars} aria-label="Linhas" title="Linhas" onclick={() => (bars = false)}
        ><ChartSpline size={17} /></button
      >
      <button aria-pressed={bars} aria-label="Barras" title="Barras" onclick={() => (bars = true)}
        ><ChartColumn size={17} /></button
      >
    </div>
  </header>
  <div class="key">
    <span>{report.label}</span>
    {#if report.previous}
      <button
        aria-pressed={compare}
        aria-label="Comparar com {report.previousLabel}"
        onclick={() => (compare = !compare)}
      >
        {report.previousLabel}
      </button>
    {/if}
  </div>
  <div class="plot" class:daily={report.daily} class:dense={series.length > 8}>
    {#each chart.ticks as tick, i}
      <div
        class="rule"
        class:baseline={tick === 0}
        style:top={(100 * i) / (chart.ticks.length - 1) + '%'}
      >
        <span>{axis(tick)}</span>
      </div>
    {/each}
    {#if empty && !former.some(Boolean)}
      <div class="empty">
        {metric === 'count' ? 'Sem vendas neste período' : 'Sem valores nesta série'}
      </div>
    {/if}
    <svg
      class="curve reference"
      class:hidden-line={!former.some(Boolean)}
      viewBox="0 0 1000 176"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d={reference.line}
        transform={'scale(' + former.length / series.length + ' 1)'}
        fill="none"
        stroke="currentColor"
        stroke-dasharray="4 5"
        stroke-width="1.6"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <svg
      class="curve"
      class:hidden-line={bars || empty}
      viewBox="0 0 1000 176"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient {id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity=".29" />
          <stop offset="100%" stop-color="currentColor" stop-opacity=".015" />
        </linearGradient>
      </defs>
      <path d={chart.area} fill={'url(#' + id + ')'} />
      <path
        d={chart.line}
        stroke="currentColor"
        stroke-width="2.4"
        fill="none"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <div
      class="columns"
      role="slider"
      tabindex="0"
      aria-label={report.daily ? 'Dia' : 'Mês'}
      aria-valuemin={1}
      aria-valuemax={series.length}
      aria-valuenow={selected + 1}
      aria-valuetext={series[selected]!.title +
        ' · ' +
        metricValue(metric, series[selected]![metric])}
      onpointerdown={(e) => {
        if (e.button === 0) {
          e.currentTarget.focus({ preventScroll: true });
          pointAt(e);
        }
      }}
      onpointermove={pointAt}
      onkeydown={move}
      onpointerleave={() => (hover = '')}
      onblur={() => (hover = '')}
    >
      {#each chart.points as point, i}
        {@const datum = series[i]!}
        <div aria-hidden="true" class:current={i === active}>
          <span
            class="column"
            class:visible={bars}
            style:bottom={Math.min(point.percent, zero) + '%'}
            style:height={Math.abs(point.percent - zero) + '%'}
          ></span>
          <span class="dot" class:faded={bars || empty} style:bottom={point.percent + '%'}></span>
          <span class="tick">{datum.label}</span>
        </div>
      {/each}
    </div>
    <div
      class="readout"
      class:over={!!hover && !empty}
      aria-hidden="true"
      style:left={'clamp(68px,' + ((active + 0.5) * 100) / series.length + '%,100% - 68px)'}
      class:lower={chart.points[active]!.percent > 55}
    >
      {row.title} <b>{metricValue(metric, row[metric])}</b>
    </div>
  </div>
  <footer>
    <button aria-label="Ponto anterior" disabled={active === 0} onclick={() => select(active - 1)}
      ><ChevronLeft size={17} /></button
    >
    <div aria-live="polite" aria-atomic="true">
      <span>{row.title}</span>
      <strong
        >{metricValue(metric, row[metric])}{metric === 'count'
          ? row.count === 1
            ? ' venda'
            : ' vendas'
          : ''}</strong
      >
      <span class="secondary"
        >{compare && row.comparison
          ? 'Anterior · ' + metricValue(metric, row.comparison[metric])
          : metric === 'count'
            ? metricValue('revenue', row.revenue)
            : row.count + (row.count === 1 ? ' venda' : ' vendas')}</span
      >
    </div>
    <button
      aria-label="Ponto seguinte"
      disabled={active === series.length - 1}
      onclick={() => select(active + 1)}><ChevronRight size={17} /></button
    >
  </footer>
</section>

<style>
  .chart {
    container: trend / inline-size;
    min-width: 0;
    background: var(--color-bg-1);
    font-variant-numeric: tabular-nums;
  }
  header,
  footer,
  footer div,
  .modes {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  header {
    padding: 18px 22px 0;
  }
  h3 {
    font: 650 17px/1.35 var(--font-sans);
    letter-spacing: -0.025em;
  }
  header span,
  footer span {
    color: var(--color-text-muted);
    font: 500 12px/1.5 var(--font-sans);
  }
  .modes {
    background: var(--color-control, var(--color-bg-0));
    gap: 2px;
    padding: 3px;
    border-radius: 7px;
  }
  header button,
  footer button {
    height: 34px;
    width: 40px;
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    border-radius: 5px;
  }
  button:enabled:hover {
    color: var(--color-text);
  }
  :is(header, footer) button:enabled:hover {
    background: var(--color-interaction-hover);
  }
  .modes button[aria-pressed='true'] {
    background: var(--color-bg-3);
    color: var(--color-text);
    box-shadow: inset 0 0 0 1px var(--color-border);
  }
  button:disabled {
    opacity: 0.32;
  }
  .chart {
    display: flex;
    flex-direction: column;
    justify-content: center;
    background: linear-gradient(155deg, var(--color-bg-2), transparent 65%), var(--color-bg-1);
  }
  .reference {
    color: var(--color-text-muted);
    opacity: 0.66;
  }
  .key {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
    margin: 6px 18px;
    font: 550 12px/1.35 var(--font-sans);
    min-height: 36px;
  }
  .key span,
  .key button {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px;
  }
  .key span::before,
  .key button::before {
    content: '';
    width: 18px;
    border-top: 2px solid var(--color-red-soft);
  }
  .key button {
    color: var(--color-text-muted);
    border-radius: 4px;
    min-height: 34px;
  }
  .key button::before {
    border-top: 2px dashed currentColor;
  }
  .key button[aria-pressed='false'] {
    text-decoration: line-through;
  }
  .key button:hover {
    background: var(--color-interaction-hover);
  }
  .columns {
    touch-action: pan-y;
  }
  .readout {
    position: absolute;
    top: 3%;
    translate: -50% 0;
    opacity: 0;
    pointer-events: none;
    border-radius: 6px;
    border: 1px solid var(--color-border-strong);
    background: var(--color-bg-0);
    box-shadow: 0 6px 16px #0002;
    font: 500 11px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    text-align: center;
    padding: 6px 12px;
    width: 144px;
  }
  .readout b {
    display: block;
    color: var(--color-text);
    font-size: 13px;
  }
  .readout.lower {
    top: auto;
    bottom: 3%;
  }
  .readout.over {
    opacity: 1;
  }
  .columns:focus-visible {
    outline: 1px solid var(--color-text-muted);
    outline-offset: 6px;
  }
  .plot {
    position: relative;
    margin: 18px 22px 48px 65px;
    height: clamp(155px, 27cqi, 222px);
    flex: 1 0 auto;
    color: var(--color-red-soft);
  }
  .curve,
  .columns,
  .empty {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .empty {
    display: grid;
    place-items: center;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .rule {
    position: absolute;
    width: 100%;
    border-top: 1px dashed var(--color-border);
  }
  .rule.baseline {
    border-top-style: solid;
    border-color: var(--color-border-strong);
  }
  .rule span,
  .tick {
    position: absolute;
    color: var(--color-text-muted);
    font: 500 11px/1.3 var(--font-sans);
    white-space: nowrap;
  }
  .rule span {
    right: calc(100% + 10px);
    transform: translateY(-50%);
  }
  .columns {
    display: flex;
  }
  .columns > div {
    position: relative;
    flex: 1;
    min-width: 0;
    cursor: crosshair;
  }
  .columns > div::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 50%;
    border-left: 1px dashed var(--color-border-strong);
    opacity: 0;
  }
  .columns > div.current::before {
    opacity: 1;
  }
  .column,
  .dot,
  .tick {
    left: 50%;
    translate: -50% 0;
  }
  .column,
  .dot {
    position: absolute;
    background: var(--color-red-soft);
  }
  .column {
    width: min(55%, 40px);
    opacity: 0;
    border-radius: 3px;
  }
  .column.visible {
    opacity: 0.74;
  }
  .current .column.visible {
    opacity: 1;
  }
  .dot {
    height: 8px;
    width: 8px;
    border-radius: 50%;
    translate: -50% 50%;
    border: 2px solid var(--color-bg-1);
  }
  .daily .dot {
    width: 6px;
    height: 6px;
    border-width: 1px;
  }
  .current .dot {
    width: 11px;
    height: 11px;
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--color-red-soft) 18%, transparent);
    border-color: var(--color-bg-1);
  }
  .faded,
  .hidden-line {
    opacity: 0;
  }
  .tick {
    top: calc(100% + 12px);
  }
  .daily div:not(:nth-child(4n + 1)) .tick {
    display: none;
  }
  .current .tick {
    color: var(--color-text);
    font-weight: 700;
  }
  footer {
    border-top: 1px solid var(--color-border);
    padding: 8px 12px;
    background: var(--color-control, var(--color-bg-0));
    font-size: 13px;
  }
  footer div {
    gap: 18px;
    flex-wrap: wrap;
    justify-content: center;
    text-align: center;
    min-width: 0;
  }
  footer strong {
    overflow-wrap: anywhere;
  }
  @container trend (max-width:510px) {
    .plot {
      margin-inline: 53px 14px;
    }
    .key {
      margin-inline: 10px;
      gap: 3px;
      font-size: 11px;
    }
    .key button,
    .key span {
      gap: 4px;
    }
    .key span::before,
    .key button::before {
      width: 12px;
    }
    .dense:not(.daily) div:nth-child(even) .tick,
    .daily div:not(:nth-child(8n + 1)) .tick {
      display: none;
    }
    footer {
      padding: 6px;
      gap: 2px;
    }
    footer div {
      gap: 2px;
      flex-direction: column;
    }
    header {
      padding: 14px 14px 0;
    }
  }
  @media (pointer: coarse) {
    header button,
    footer button {
      height: 42px;
      width: 42px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    .dot,
    .column,
    .curve,
    button::before,
    .tick {
      transition:
        opacity 180ms,
        background-color 180ms,
        color 180ms,
        box-shadow 180ms,
        bottom 300ms var(--ease-brand),
        height 300ms var(--ease-brand),
        width 200ms var(--ease-brand);
    }
    path {
      transition: d 300ms var(--ease-brand);
    }
    .readout {
      transition:
        opacity 160ms,
        left 155ms var(--ease-brand);
    }
    .columns > div::before {
      transition: opacity 140ms;
    }
  }
</style>
