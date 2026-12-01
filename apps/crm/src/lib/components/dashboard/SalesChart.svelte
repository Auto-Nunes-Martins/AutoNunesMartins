<script lang="ts">
  import { ChartColumn, ChartNoAxesCombined, Spline } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { SalesChartData } from '$lib/server/dashboard';
  import { salesChartGeometry } from './salesChartGeometry';

  let { data }: { data: SalesChartData } = $props();
  const chart = $derived(salesChartGeometry(data.sold));
  const gradientId = $props.id();
  let chartType = $state<'line' | 'bar'>('line');
  let selected = $state<number | null>(null);
  let hovered = $state<number | null>(null);
  const selectedIndex = $derived(
    selected !== null && selected < data.sold.length ? selected : data.sold.length - 1,
  );
  const activeIndex = $derived(
    hovered !== null && hovered < data.sold.length ? hovered : selectedIndex,
  );
  const activeMonth = $derived(data.months[activeIndex] ?? `Mês ${activeIndex + 1}`);
  const monthFormat = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const activePeriod = $derived.by(() => {
    const key = data.monthKeys[activeIndex];
    return key && /^\d{4}-(0[1-9]|1[0-2])$/.test(key)
      ? monthFormat.format(new Date(`${key}-01T00:00:00Z`))
      : activeMonth;
  });

  function moveSelection(event: KeyboardEvent, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = Math.min(data.sold.length - 1, index + 1);
    else if (event.key === 'ArrowLeft') next = Math.max(0, index - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = data.sold.length - 1;
    else return;
    event.preventDefault();
    selected = next;
    const container = (event.currentTarget as HTMLButtonElement).parentElement;
    container?.querySelectorAll('button')[next]?.focus();
  }
</script>

<Panel>
  <PanelHeader
    variant="dashboard"
    icon={ChartNoAxesCombined}
    iconClass="text-[var(--color-red)]"
    title="Vendas Mensais"
    meta="Últimos 12 meses"
  >
    {#snippet actions()}
      <div class="chart-mode" role="group" aria-label="Tipo de gráfico">
        <button type="button" aria-pressed={chartType === 'line'} onclick={() => (chartType = 'line')}>
          <Spline size={15} aria-hidden="true" /> Linhas
        </button>
        <button type="button" aria-pressed={chartType === 'bar'} onclick={() => (chartType = 'bar')}>
          <ChartColumn size={15} aria-hidden="true" /> Barras
        </button>
      </div>
    {/snippet}
  </PanelHeader>

  {#if data.sold.length === 0}
    <p class="empty">Sem vendas mensais disponíveis</p>
  {:else}
    <div class="chart-body">
      <div class="selection" aria-live="polite" aria-atomic="true">
        <strong class="selected-period">{activePeriod}</strong>
        <dl>
          <div>
            <dt>Viaturas vendidas</dt>
            <dd class="num-value">{formatInt(data.sold[activeIndex] ?? 0)}</dd>
          </div>
          <div>
            <dt>Faturação</dt>
            <dd class="num-value">{data.revenue[activeIndex] === undefined ? '—' : formatEUR(data.revenue[activeIndex])}</dd>
          </div>
        </dl>
      </div>
      <div
        class="chart-scroll"
        aria-label="Vendas por mês. Selecione um mês para consultar o total e a faturação."
      >
        <div class="plot" class:bar-plot={chartType === 'bar'} style={`--months: ${data.sold.length};`}>
          <div class="axis" aria-hidden="true">
            {#each chart.ticks as tick (tick)}<span>{tick}</span>{/each}
          </div>
          <svg
            class="data-layer"
            viewBox="0 0 1000 176"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--color-red)" stop-opacity=".26" />
                <stop offset="100%" stop-color="var(--color-red)" stop-opacity="0" />
              </linearGradient>
            </defs>
            {#each chart.ticks as tick, i (tick)}
              <line
                x1="0"
                x2="1000"
                y1={i * 176 / (chart.ticks.length - 1)}
                y2={i * 176 / (chart.ticks.length - 1)}
                stroke={tick === 0 ? 'var(--color-border-strong)' : 'var(--color-border)'}
                stroke-dasharray={tick === 0 ? undefined : '2 6'}
                vector-effect="non-scaling-stroke"
              />
            {/each}
            {#if chartType === 'line'}
              {#if chart.area}<path d={chart.area} fill={`url(#${gradientId})`} />{/if}
              {#if chart.points[activeIndex]}
                {@const x = chart.points[activeIndex].x}
                <line class="month-guide" x1={x} x2={x} y1="0" y2="176"
                  vector-effect="non-scaling-stroke" />
              {/if}
              <path class="sales-line" d={chart.line} fill="none" vector-effect="non-scaling-stroke" />
            {/if}
          </svg>
          <div class="months" role="group" aria-label="Vendas mensais">
            {#each chart.points as point, i (i)}
              {@const month = data.months[i] ?? `Mês ${i + 1}`}
              <button
                type="button"
                class="month"
                class:active={i === activeIndex}
                tabindex={i === selectedIndex ? 0 : -1}
                aria-pressed={i === selectedIndex}
                aria-label={`${month}: ${point.value} ${point.value === 1 ? 'viatura vendida' : 'viaturas vendidas'}${data.revenue[i] !== undefined ? `; faturação ${formatEUR(String(data.revenue[i]))}` : ''}`}
                onclick={() => {
                  selected = i;
                  hovered = null;
                }}
                onfocus={() => {
                  selected = i;
                  hovered = null;
                }}
                onpointerenter={(event) => {
                  if (event.pointerType === 'mouse') hovered = i;
                }}
                onpointerleave={() => (hovered = null)}
                onkeydown={(event) => moveSelection(event, i)}
              >
                <span class="bar-track" aria-hidden="true">
                  {#if chartType === 'bar'}
                    <span class="month-bar" class:zero={point.value === 0} style:--bar-height={point.percent + '%'}></span>
                    {#if i === activeIndex}
                      <span class="bar-value" style:--bar-height={point.percent + '%'}>{formatInt(point.value)}</span>
                    {/if}
                  {:else}
                    <span class="month-point" style:--point-position={100 - point.percent + '%'}></span>
                  {/if}
                </span>
                <span class="month-label" aria-hidden="true">{month}</span>
              </button>
            {/each}
          </div>
        </div>
      </div>
      {#if data.sold.every((value) => value === 0)}
        <p class="zero-note">Sem vendas registadas neste período.</p>
      {/if}
    </div>
  {/if}
  <details class="year-summary">
    <summary class="crm-text-disclosure">Ver totais do ano</summary>
    <dl class="totals">
      <div>
        <dt>Vendidos · ano atual</dt>
        <dd>{formatInt(data.ytdSold)} <span>un.</span></dd>
      </div>
      <div>
        <dt>Faturação · ano atual</dt>
        <dd>{formatEUR(data.ytdRevenue)}</dd>
      </div>
      <div>
        <dt>Margem média · ano atual</dt>
        <dd>{data.ytdAvgMarginPct !== null ? `${data.ytdAvgMarginPct.toFixed(1)}%` : '—'}</dd>
      </div>
      <div>
        <dt>Lucro das vendas · ano atual</dt>
        <dd>{formatEUR(data.ytdProfit)}</dd>
      </div>
      <div>
        <dt>Despesas operacionais · ano atual</dt>
        <dd>{formatEUR(data.ytdOperatingExpenses)}</dd>
      </div>
      <div>
        <dt>Resultado após despesas · ano atual</dt>
        <dd>{formatEUR(data.ytdResultAfterExpenses)}</dd>
      </div>
    </dl>
  </details>
</Panel>

<style>
  .chart-mode {
    display: flex;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-0);
  }
  .chart-mode button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 10px;
    min-height: 34px;
    border: 1px solid transparent;
    border-radius: calc(var(--radius-btn) - 2px);
    color: var(--color-text-muted);
    font: 550 12px/1.35 var(--font-sans);
  }
  .chart-mode button[aria-pressed='true'] {
    border-color: var(--color-border);
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  .chart-mode button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }
  @media (pointer: coarse) {
    .chart-mode button { min-height: 44px; }
  }
  .sales-line {
    stroke: var(--color-red);
    stroke-width: 3;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .month-guide {
    stroke: color-mix(in srgb, var(--color-red) 58%, var(--color-border));
    stroke-dasharray: 4 4;
  }
  .year-summary {
    padding: 14px 20px 16px;
    border-top: 1px solid var(--color-border);
  }
  .totals {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr));
    gap: 16px;
    margin: 16px 0 2px;
  }
  dt {
    color: var(--color-text-muted);
    font: 550 12px/1.45 var(--font-sans);
  }
  dd {
    margin: 7px 0 0;
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .totals > div:first-child dd {
    color: var(--color-red);
  }
  dd span {
    font-size: 12px;
    font-weight: 400;
    color: var(--color-text-faint);
    letter-spacing: 0;
  }
  .chart-body,
  .chart-scroll {
    background: var(--color-control, var(--color-bg-0));
  }
  .chart-body {
    padding: 16px 20px 20px;
  }
  .selection {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 18px;
    margin-bottom: 16px;
  }
  .selected-period {
    font: 650 15px/1.35 var(--font-sans);
  }
  .selected-period::first-letter { text-transform: uppercase; }
  .selection dl {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 20px;
    margin: 0;
  }
  .selection dd {
    margin-top: 2px;
    font-size: 19px;
  }
  .chart-scroll {
    overflow-x: auto;
    padding: 12px 10px 8px 4px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
  }
  .plot {
    --month-min: 25px;
    position: relative;
    height: 222px;
    min-width: calc(var(--months) * var(--month-min) + 32px);
  }
  .axis {
    position: absolute;
    width: 21px;
    top: 8px;
    bottom: 26px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    text-align: right;
  }
  .axis span {
    line-height: 0;
  }
  .data-layer {
    position: absolute;
    left: 32px;
    top: 8px;
    width: calc(100% - 32px);
    height: calc(100% - 34px);
    overflow: visible;
  }
  .months {
    position: absolute;
    inset: 0 0 0 32px;
    display: grid;
    grid-template-columns: repeat(var(--months), minmax(0, 1fr));
  }
  .month {
    position: relative;
    min-width: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
    padding: 0;
    cursor: pointer;
    border-radius: 2px;
    color: var(--color-text-muted);
    transition: background-color 140ms ease;
  }
  .month:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }
  @media (hover: hover) {
    .bar-plot .month:hover {
      background: color-mix(in srgb, var(--color-text-muted) 12%, transparent);
    }
  }
  .bar-plot .month:focus-visible {
    background: color-mix(in srgb, var(--color-text-muted) 12%, transparent);
  }
  .bar-track {
    position: absolute;
    left: 0;
    right: 0;
    top: 8px;
    bottom: 26px;
  }
  .month-point {
    position: absolute;
    top: var(--point-position);
    left: 50%;
    width: 7px;
    height: 7px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    border: 1.5px solid var(--color-red);
    background: var(--color-bg-1);
    transition: box-shadow 140ms ease, background-color 140ms ease;
  }
  .month.active .month-point {
    width: 10px;
    height: 10px;
    background: var(--color-red);
    border-color: var(--color-bg-1);
    box-shadow: 0 0 0 1px var(--color-red),
      0 0 0 5px color-mix(in oklab, var(--color-red) 22%, transparent);
  }
  .month-bar {
    position: absolute;
    left: 50%;
    width: min(79%, 64px);
    transform: translateX(-50%);
    bottom: 0;
    height: var(--bar-height);
    border-radius: 5px 5px 0 0;
    background: linear-gradient(180deg,
      var(--color-red),
      color-mix(in oklab, var(--color-red-deep, var(--color-red)) 80%, var(--color-bg-2)));
    transition: filter 140ms ease, box-shadow 140ms ease;
  }
  .month.active .month-bar:not(.zero) {
    filter: brightness(1.28);
    box-shadow: 0 0 13px color-mix(in oklab, var(--color-red) 42%, transparent);
  }
  .month-bar.zero {
    height: 1px;
    background: var(--color-border-strong);
  }
  .bar-value {
    position: absolute;
    left: 50%;
    bottom: min(calc(var(--bar-height) + 6px), calc(100% - 17px));
    transform: translateX(-50%);
    z-index: 1;
    color: var(--color-text);
    font: 650 12px/1.2 var(--font-sans);
    font-variant-numeric: tabular-nums;
    text-shadow: 0 1px 4px var(--color-bg-0);
    white-space: nowrap;
  }
  .month-label {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 18px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    font-size: 11px;
    line-height: 1;
    white-space: nowrap;
  }
  .month.active .month-label {
    color: var(--color-red);
    font-weight: 650;
  }
  .empty {
    margin: 0;
    padding: 50px 20px;
    text-align: center;
    color: var(--color-text-faint);
    font-size: 12px;
  }
  .zero-note {
    margin: 14px 0 0;
    color: var(--color-text-muted);
    font-size: 11px;
  }
  @media (max-width: 640px) {
    dd {
      font-size: clamp(16px, 4.8vw, 21px);
    }
    .plot {
      --month-min: 22px;
      height: 188px;
    }
    .chart-mode button { padding-inline: 8px; }
  }
</style>
