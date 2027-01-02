<script lang="ts">
  import { X, MousePointer2 } from 'lucide-svelte';
  import { salesChartGeometry } from './salesChartGeometry';
  import { readingIndex, chartMoney, metrics, metricValue, type Metric, type Performance } from './performance';
  let {
    report,
    metric,
    detailKey,
    mode,
    active,
    onPreview,
    onPick,
  }: {
    report: Performance;
    metric: Metric;
    detailKey: string;
    mode: 'Combinado' | 'Linhas' | 'Barras';
    active: number;
    onPreview: (key: string) => void;
    onPick: (key: string) => void;
  } = $props();

  const shadeId = $props.id();
  const series = $derived(report.series);
  let compare = $state(false);
  let cumulative = $state(false);
  function points(amounts: number[]) {
    if (!cumulative) return amounts;
    let cents = 0;
    return amounts.map((n) => {
      cents += Math.round(n * 100);
      return cents / 100;
    });
  }
  const formatPoint = (value: number) =>
    metric === 'count' ? metricValue('count', value) : chartMoney(value);
  let plotWidth = $state(600);
  // Keep the first and last dates visible and space out the intermediate ticks.
  const tickIndexes = $derived.by(() => {
    const last = series.length - 1;
    const intervals = Math.max(1, Math.min(last, Math.floor(plotWidth / (report.daily ? 38 : 46))));
    return new Set(
      Array.from({ length: intervals + 1 }, (_, i) => Math.round((i * last) / intervals)),
    );
  });
  let readoutWidth = $state(96);
  const values = $derived(points(series.map((row) => row[metric])));
  const former = $derived(
    compare
      ? points(series.flatMap((row) => (row.comparison ? [row.comparison[metric]] : [])))
      : [],
  );
  const chart = $derived(salesChartGeometry(values, former, 60));
  const reference = $derived(salesChartGeometry(former, values, 60));
  const selected = $derived(readingIndex(report, metric, detailKey));

  const row = $derived(series[active]!);
  const empty = $derived(!values.some(Boolean));
  const metricLabel = $derived(metrics.find(([key]) => key === metric)![1]);
  const floor = $derived(chart.ticks.at(-1)!);
  const zero = $derived((-floor * 100) / (chart.ceiling - floor));
  const value = $derived(report.current[metric]);
  const previous = $derived(report.previous?.[metric]);
  const change = $derived(
    previous ? Math.round(((value - previous) * 1000) / Math.abs(previous)) / 10 : null,
  );
  const pct = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });
  function axis(n: number) {
    const scale = Math.max(Math.abs(floor), chart.ceiling);
    if (metric === 'count') return metricValue(metric, n);
    if (n && scale >= 1000000) return (n / 1000000).toLocaleString('pt-PT') + ' M €';
    return chartMoney(n);
  }
  function select(index: number) {
    onPreview('');
    onPick(series[Math.max(0, Math.min(series.length - 1, index))]!.key);
  }
  let touchStart: { x: number; y: number } | null = null;
  function pointAt(event: PointerEvent & { currentTarget: EventTarget & HTMLDivElement }) {
    const rect = event.currentTarget.getBoundingClientRect();
    const i = Math.floor(((event.clientX - rect.left) / rect.width) * series.length);
    if (event.buttons === 1 || event.type === 'pointerup') select(i);
    else if (event.pointerType === 'mouse') onPreview(series[i]?.key ?? '');
  }
  function move(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onPick('');
      return;
    }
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
  <div class="guide">
    <button
      class="cumulative"
      role="switch"
      aria-checked={cumulative}
      aria-label="Acumulado"
      title="Somar desde o início do período"
      onclick={() => (cumulative = !cumulative)}
    >
      <i aria-hidden="true"></i>Acumulado
    </button>
    {#if detailKey}
      <button
        onclick={() => {
          onPreview('');
          onPick('');
        }}
        aria-label="Limpar seleção do gráfico"
      >
        {series[selected]!.title}
        <X size={14} aria-hidden="true" />
      </button>
    {:else}
      <span
        ><MousePointer2 size={14} aria-hidden="true" />Seleciona {report.daily
          ? 'um dia'
          : 'um mês'} para ver o detalhe</span
      >
    {/if}
  </div>
  <div
    class="plot"
    data-draw
    class:daily={report.daily}
    bind:clientWidth={plotWidth}
    style:--position={((active + 0.5) * 100) / series.length + '%'}
  >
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
        {metric === 'count' ? 'Sem vendas neste período' : 'Sem valores neste período'}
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
          stroke-width="1.5"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <svg
        class="curve"
        class:hidden-line={mode === 'Barras' || empty}
        viewBox="0 0 1000 176"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shadeId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="currentColor" stop-opacity="0.39" />
            <stop offset="100%" stop-color="currentColor" stop-opacity="0.006" />
          </linearGradient>
        </defs>
        <path
          d={chart.area}
          fill={'url(#' + shadeId + ')'}
          opacity={mode === 'Linhas' ? 1 : 0.72}
        />
        <path
          d={chart.line}
          stroke="currentColor"
          stroke-width="2.35"
          stroke-linecap="round"
          stroke-linejoin="round"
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
        (cumulative ? 'acumulado · ' : '') +
        metricValue(metric, values[selected]!)}
      onpointerdown={(e) => {
        if (e.button === 0) {
          e.currentTarget.focus({ preventScroll: true });
          if (e.pointerType === 'touch') touchStart = { x: e.clientX, y: e.clientY };
          else {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointAt(e);
          }
        }
      }}
      onpointermove={(e) => {
        if (
          touchStart &&
          Math.abs(e.clientX - touchStart.x) <= Math.max(9, Math.abs(e.clientY - touchStart.y))
        )
          return;
        pointAt(e);
      }}
      onpointerup={(e) => {
        if (touchStart && Math.abs(e.clientY - touchStart.y) < 12) pointAt(e);
        touchStart = null;
      }}
      onpointercancel={() => (touchStart = null)}
      onkeydown={move}
      onpointerleave={() => onPreview('')}
      onblur={() => onPreview('')}
    >
      {#each chart.points as dot, i}
        <div aria-hidden="true" class:current={i === active} style:left={i*100/series.length+'%'} style:width={100/series.length+'%'}>
          <span
            class="column"
            class:negative={dot.value < 0}
            class:hidden-line={mode === 'Linhas'}
            style:bottom={Math.min(dot.percent, zero) + '%'}
            style:height={Math.abs(dot.percent - zero) + '%'}
          ></span>
          <span
            class="dot"
            class:hidden-line={mode === 'Barras' || empty}
            style:bottom={dot.percent + '%'}
          ></span>
          {#if tickIndexes.has(i)}<span class="tick">{series[i]!.label}</span>{/if}
        </div>
      {/each}
    </div>
    {#if !empty}
      <div class="cursor" aria-hidden="true"></div>
      <div
        class="readout"
        bind:offsetWidth={readoutWidth}
        style:--half={readoutWidth / 2 + 'px'}
        aria-hidden="true"
      >
        {#if cumulative || report.daily || series.length > 8}<span
            >{cumulative ? 'Até ' : ''}{row.title} ·
          </span>{/if}
        <b>{formatPoint(values[active]!)}</b>
      </div>
    {/if}
  </div>
  <footer>
    <div class="key">
      <span>{report.label}</span>
      {#if report.previous}
        <button
          aria-pressed={compare}
          aria-label="Comparar com {report.previousLabel}"
          title={'Comparar com ' + report.previousLabel}
          onclick={() => (compare = !compare)}
          >{compare ? report.previousLabel : 'Comparar'}{#if compare && former[active] != null}<span
              >· {formatPoint(former[active]!)}</span
            >{/if}</button
        >
      {/if}
    </div>
    {#if report.partial}
        <small class="partial">Período em curso · {report.partial}</small>
      {:else if change != null}<div
        class="total"
        title={report.previous
          ? report.previousLabel + ' · ' + metricValue(metric, report.previous[metric])
          : undefined}
      >
        <small>vs. {report.previousLabel}</small>
        <span class:loss={change < 0} class:positive={change > 0}
          >{change > 0 ? '+' : ''}{pct.format(change)}%<span class="sr-only">
            em relação a {report.previousLabel}</span
          ></span
        >
      </div>{/if}
  </footer>
</section>

<style>
  .chart {
    min-width: 0;
    container: trend/inline-size;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .guide,
  .guide span,
  .guide button {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font: 460 12px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .guide {
    justify-content: space-between;
    min-height: 38px;
    gap: 4px;
  }
  .guide button {
    background: var(--color-bg-2);
    border-radius: var(--radius-btn);
    padding: 0 10px;
    min-height: 44px;
    color: var(--color-text);
    box-shadow: none;
  }
  .guide button:hover {
    background: var(--color-bg-3);
  }
  .guide .cumulative {
    background: transparent;
    padding-inline: 0 6px;
  }
  .cumulative i {
    width: 29px;
    height: 16px;
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
    background: var(--color-bg-2);
    border-radius: 20px;
    position: relative;
  }
  .cumulative i::before {
    content: '';
    position: absolute;
    inset: 3px auto auto 3px;
    width: 10px;
    height: 10px;
    background: var(--color-text-muted);
    border-radius: 50%;
  }
  .cumulative[aria-checked='true'] i {
    background: var(--color-red-soft);
  }
  .cumulative[aria-checked='true'] i::before {
    translate: 13px 0;
    background: white;
  }
  @media (prefers-reduced-motion: no-preference) {
    .cumulative i,
    .cumulative i::before {
      transition:
        translate 0.38s var(--ease-brand),
        background 0.28s;
    }
  }
  @container trend (width<425px) {
    .guide span {
      font-size: 11px;
      max-width: 48%;
      text-align: right;
      justify-content: end;
    }
    .guide span :global(svg) {
      display: none;
    }
    .guide button {
      min-height: 40px;
    }
    .guide {
      min-height: 40px;
    }
  }
  .plot {
    position: relative;
    margin: 48px 6px 38px 80px;
    flex: 1 0 auto;
    height: clamp(180px, 27cqi, 304px);
    color: var(--color-text);
  }
  .rule {
    position: absolute;
    width: 100%;
    border-top: 1px dashed var(--line);
  }
  .baseline {
    border-top: 1px solid var(--color-border-strong);
  }
  .rule span,
  .tick {
    position: absolute;
    font: 440 11px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    white-space: nowrap;
  }
  .rule span {
    right: calc(100% + 12px);
    translate: 0 -50%;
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
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .curve {
    z-index: 1;
    pointer-events: none;
  }
  .curve:not(.reference) {
    color: var(--color-red-soft);
  }
  .curve:not(.reference) path:last-child {
    filter: drop-shadow(0 3px 4px color-mix(in srgb, var(--color-red-soft) 30%, transparent));
  }
  .reference {
    color: var(--color-text-muted);
    opacity: 0.85;
  }
  .columns {
    touch-action: pan-y;
    display: flex;
    cursor: crosshair;
  }
  .columns:focus-visible {
    outline: 1px solid var(--color-text-muted);
    outline-offset: 6px;
  }
  .columns > div {
    position: absolute;
    top:0;
    height:100%;
    min-width: 0;
  }
  .column,
  .dot,
  .tick {
    position: absolute;
    left: 50%;
    translate: -50% 0;
  }
  .column {
    width: min(55%, 76px);
    border-radius: 6px 6px 1px 1px;
    background: linear-gradient(
      to bottom,
      currentColor,
      color-mix(in srgb, currentColor 23%, transparent)
    );
    opacity: 0.23;
  }
  .column.negative {
    border-radius: 0 0 3px 3px;
    color: var(--color-danger);
    opacity: 0.6;
    background: linear-gradient(
      to top,
      currentColor,
      color-mix(in srgb, currentColor 36%, transparent)
    );
  }
  .current .column {
    opacity: .8;
    color: var(--action-edge);
  }
  .current .negative {
    color:var(--color-danger);
    opacity: 0.82;
  }
  .dot {
    height: 7px;
    width: 7px;
    background: var(--color-bg-0);
    border: 1.7px solid var(--color-red-soft);
    border-radius: 50%;
    translate: -50% 50%;
    z-index: 2;
  }
  .daily .dot {
    height: 4px;
    width: 4px;
  }
  .current .dot {
    scale: 1.55;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-red-soft) 19%, transparent);
    color: var(--color-red-soft);
    background: var(--color-bg-0);
    border: 1.75px solid currentColor;
  }
  .tick {
    top: calc(100% + 11px);
  }
  .current .tick {
    color: var(--color-text);
    font-weight: 620;
  }

  .hidden-line,
  .column.hidden-line,
  .current .hidden-line {
    opacity: 0;
  }
  .readout {
    position: absolute;
    z-index: 3;
    left: clamp(var(--half), var(--position), 100% - var(--half));
    bottom: calc(100% + 13px);
    translate: -50% 0;
    width: max-content;
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
    padding: 4px 9px;
    border: 1px solid var(--color-border-strong);
    box-shadow: none;
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--color-bg-0) 96%, transparent);
    font: 480 12px/1.45 var(--font-sans);
    pointer-events: none;
    text-align: center;
  }
  .readout b {
    font:615 14px/1.25 var(--font-numeric);font-variant-numeric:tabular-nums;white-space:nowrap;
  }
  .readout span {
    font-size: 11px;
    color: var(--color-text-muted);
  }
  .cursor {
    position: absolute;
    left: var(--position);
    width: 1px;
    bottom: 0;
    height: calc(100% + 13px);
    background: linear-gradient(
      to bottom,
      var(--color-red-soft),
      color-mix(in srgb, var(--color-red-soft) 28%, transparent)
    );
    pointer-events: none;
  }
  footer,
  .key,
  .key button,
  .key > span,
  .total {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 450 12px/1.4 var(--font-sans);
  }
  footer {
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 12px;
    min-height: 40px;
  }
  .key {
    gap: 16px;
  }
  .key button,
  .key > span {
    gap: 6px;
    min-height: 40px;
    box-shadow: none;
  }
  .key button {
    color: var(--color-text-muted);
    border-bottom: 1px solid transparent;
  }
  .key button[aria-pressed='true'],
  .key button:hover {
    color: var(--color-text);
  }
  .key button[aria-pressed='true'] {
    border-bottom-color: currentColor;
  }
  .key > span::before,
  .key button::before {
    content: '';
    width: 16px;
    border-top: 2px solid var(--color-red-soft);
  }
  .key button::before {
    border-top: 1.5px dashed currentColor;
  }
  .key button {
    flex-wrap: wrap;
    justify-content: center;
    row-gap: 2px;
  }
  .total {
    min-height: 36px;
    flex-wrap: wrap;
    gap: 3px 8px;
  }
  .partial{font-size:12px;line-height:1.4;color:var(--color-text-muted);font-weight:550}
  .total small {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .total > span {
    font-weight: 600;
  }
  .total > span {
    color: var(--color-text-muted);
  }
  .total .positive {
    color: var(--color-success);
  }
  .total .loss {
    color: var(--color-danger);
  }
  @container trend (width<660px) {
    .key > span {
      white-space: nowrap;
    }
    .key button {
      font-size: 11px;
    }
  }
  @container trend (width<485px) {
    footer {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
    .key,
    .total {
      justify-content: space-between;
    }

    .total {
      min-height: 28px;
    }
  }
  @container trend (width<520px) {
    .plot {
      margin-inline: 71px 9px;
    }

    .key {
      gap: 12px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .column,
    .dot,
    .curve,
    .tick,
    .cursor,
    .readout,
    .guide button,
    .key button {
      transition:
        opacity 270ms,
        scale 290ms var(--ease-brand),
        box-shadow 280ms,
        background-color 230ms,
        color 180ms,
        border-color 180ms,
        left 180ms var(--ease-brand),
        bottom 550ms var(--ease-brand),
        height 550ms var(--ease-brand);
    }
    .curve {
      animation: draw-in 670ms var(--ease-brand);
    }
    .columns > div {transition:width 550ms var(--ease-brand),left 550ms var(--ease-brand);}
    path {
      transition:
        d 550ms var(--ease-brand),
        transform 550ms var(--ease-brand),
        opacity 350ms;
    }
    .column {
      animation: rise 570ms var(--ease-brand);
      transform-origin: bottom;
    }
    .negative {
      transform-origin: top;
    }
    @keyframes draw-in {
      from {
        clip-path: inset(-8px 100% -8px -8px);
      }
      to {
        clip-path: inset(-8px);
      }
    }
    @keyframes rise {
      from {
        transform: scaleY(0);
      }
    }
  }
</style>
