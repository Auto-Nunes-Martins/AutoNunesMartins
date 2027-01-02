<script lang="ts">
  import {
    ArrowDownRight,
    ArrowRight,
    ArrowUpRight,
    ArrowDown,
    Minus,
    StepForward,
    StepBack,
  } from 'lucide-svelte';
  import { formatInt } from '$lib/utils/format';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { chartMoney, performanceFor } from './performance';
  import SelectionRail from './SelectionRail.svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';

  let {
    data,
    onInspect,
    metric = $bindable<Metric>('revenue'),
    pinned = $bindable(''),
  }: {
    data: DashboardPayload;
    metric?: Metric;
    pinned?: string;
    onInspect: (month: string, metric: Metric) => void;
  } = $props();
  const report = $derived(performanceFor(data, 'all'));
  const series = $derived(report.series);
  const measures = [
    ['revenue', 'Faturação'],
    ['count', 'Vendas'],
    ['profit', 'Lucro'],
    ['result', 'Resultado'],
  ] as const;

  type Metric = (typeof measures)[number][0];
  const label = $derived(measures.find((m) => m[0] === metric)![1]);
  const uid = $props.id();

  let hover = $state('');
  let tracking = $state(false);
  let origin: { x: number; y: number } | undefined;
  function scrub(event: PointerEvent) {
    const row = event.currentTarget as HTMLElement;
    if (!origin || !(event.target as Element).closest('button')?.hasPointerCapture(event.pointerId))
      return;
    if (!tracking) {
      const dx = Math.abs(event.clientX - origin.x),
        dy = Math.abs(event.clientY - origin.y);
      if (dx < 8 || dx < dy) return;
      tracking = true;
    }
    const rect = row.getBoundingClientRect();
    const next = Math.max(
      0,
      Math.min(
        series.length - 1,
        Math.floor(((event.clientX - rect.x) / rect.width) * series.length),
      ),
    );

    pin(next);
  }
  let blockClick = 0;
  function finish() {
    if (tracking) blockClick = performance.now() + 360;
    tracking = false;
    origin = undefined;
  }
  const selected = $derived(series.find((p) => p.key === pinned) ?? series.at(-1)!);
  const point = $derived(series.find((p) => p.key === hover) ?? selected);
  const index = $derived(series.indexOf(point));
  const delta = $derived(
    index > 0 ? Math.round((point[metric] - series[index - 1]![metric]) * 100) / 100 : null,
  );
  const format = (num: number) => (metric === 'count' ? formatInt(num) : chartMoney(num));
  const points = $derived.by(() => {
    const min = Math.min(0, ...series.map((row) => row[metric]));
    const max = Math.max(0, ...series.map((row) => row[metric]));
    const y = (value: number) => 210 - ((value - min) / (max - min || 1)) * 180;
    return {
      zero: y(0),
      values: series.map((row, i) => ({
        x: ((i + 0.5) * 1200) / series.length,
        y: y(row[metric]),
      })),
    };
  });
  // Each contour is a projection of exactly the same observations. Flat tangents
  // at the samples prevent a spike at a month boundary implying an extra sale.
  const path = $derived(
    points.values.reduce((line, p, i, arr) => {
      if (!i) return 'M' + p.x + ',' + p.y;
      const prev = arr[i - 1]!;
      const reach = (p.x - prev.x) * 0.46;
      return (
        line +
        ' C' +
        (prev.x + reach) +
        ' ' +
        prev.y +
        ' ' +
        (p.x - reach) +
        ' ' +
        p.y +
        ' ' +
        p.x +
        ' ' +
        p.y
      );
    }, ''),
  );
  const peak = $derived(series.reduce((best, row) => (row[metric] >= best[metric] ? row : best)));
  const average = $derived(series.reduce((total, row) => total + row[metric], 0) / series.length);
  const position = $derived(series.indexOf(selected));
  function pin(i: number) {
    hover = '';
    pinned = series[i]?.key ?? selected.key;
  }
  const pointer = $derived(points.values[index]!);
  function jump(event: KeyboardEvent, i: number) {
    const target = (
      { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: series.length - 1 } as Record<
        string,
        number
      >
    )[event.key];
    if (target == null || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(series.length - 1, target));
    (event.currentTarget as HTMLElement).parentElement
      ?.querySelectorAll('button')
      [next]?.focus({ preventScroll: true });
  }
</script>

<section class="pulse" aria-label="Evolução nos últimos doze meses">
  <div class="analysis">
    <header>
      <h2>Últimos 12 meses</h2>
      <div class="metrics" role="group" aria-label="Evolução mensal">
        <SelectionRail value={metric} />
        {#each measures as [key, title]}
          <button aria-pressed={metric === key} onclick={() => (metric = key)}>{title}</button>
        {/each}
      </div>
    </header>
    <div class="readout">
      <div>
        <span>{label} <i>/</i> {point.title}</span>
        <strong class:negative={point[metric] < 0}
          ><Amount value={format(point[metric])} subtle /></strong
        >
      </div>
      {#if report.partial && index === series.length - 1}
        <small class="partial">Mês em curso · {report.partial}</small>
      {:else if delta != null}
        <div class="change">
          <b class:negative={delta < 0} class:positive={delta > 0}>
            {#if delta > 0}<ArrowUpRight size={17} />{:else if delta < 0}<ArrowDownRight
                size={17}
              />{:else}<Minus size={16} />{/if}
            <span class="delta"><Amount value={format(Math.abs(delta))} subtle /></span>
          </b>
          <span>face a {series[index - 1]!.label}</span>
        </div>
      {/if}
    </div>
    <div class="references">
      <div>
        <span>Média mensal</span><strong
          ><Amount
            value={metric === 'count'
              ? average.toLocaleString('pt-PT', { maximumFractionDigits: 1 })
              : chartMoney(average)}
            subtle
          /></strong
        >
      </div>
      <button
        class="peak"
        onclick={() => pin(series.indexOf(peak))}
        aria-label={'Ver máximo em ' + peak.title}
      >
        <span>Máximo · {peak.title}<ArrowRight size={14} /></span>
        <strong><Amount value={format(peak[metric])} subtle /></strong>
      </button>
    </div>
  </div>
  <div class="landscape" data-draw>
    <svg aria-hidden="true" viewBox="0 0 1200 296" preserveAspectRatio="none">
      <defs>
        <linearGradient id={uid + '-wash'} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop stop-color="var(--graphic-b)" stop-opacity=".24" />
          <stop offset="1" stop-color="var(--graphic-a)" stop-opacity="0" />
        </linearGradient>
        <linearGradient id={uid + '-edge'}>
          <stop stop-color="var(--graphic-b)" />
          <stop offset=".58" stop-color="var(--color-red-soft)" />
          <stop offset="1" stop-color="var(--graphic-a)" />
        </linearGradient>
      </defs>
      {#each [30, 90, 150, 210] as y}<line
          x1="0"
          x2="1200"
          y1={y}
          y2={y}
          stroke="var(--color-border)"
          stroke-dasharray="3 7"
        />{/each}
      <path d={path + ' V296 H' + points.values[0]!.x + 'Z'} fill={'url(#' + uid + '-wash)'} />
      <g class="tide" fill="none" stroke={'url(#' + uid + '-edge)'}>
        {#each Array(30) as _, i}
          {@const depth = (i + 1) / 30}
          <path
            class="contour"
            d={path}
            transform={'translate(' +
              -68 * depth +
              ' ' +
              depth * 202 +
              ') scale(' +
              (1 + 0.113 * depth) +
              ' ' +
              (1 - 0.7 * depth) +
              ')'}
            opacity={0.62 * (1 - depth)}
          />
        {/each}
        {#each points.values as p}
          <path
            class="guide"
            d={'M' + p.x + ' ' + p.y + 'L' + (p.x * 1.113 - 68) + ' ' + (202 + p.y * 0.3)}
            stroke="var(--color-red-soft)"
            opacity=".18"
          />
        {/each}
      </g>
      {#if points.zero < 210}<line
          x1="0"
          x2="1200"
          y1={points.zero}
          y2={points.zero}
          stroke="currentColor"
          opacity=".58"
        />{/if}
      <path class="summit" d={path} stroke={'url(#' + uid + '-edge)'} pathLength="1" />
    </svg>
    <div
      aria-hidden="true"
      class="aim"
      style:left={pointer.x / 12 + '%'}
      style:top={pointer.y / 2.96 + '%'}
    >
      <i></i>
    </div>
    <div
      aria-hidden="true"
      class="legend"
      class:visible={!!hover || tracking}
      style:left={'clamp(82px,' + pointer.x / 12 + '%,100% - 82px)'}
      style:top={'max(12px,' + pointer.y / 2.96 + '% - 56px)'}
    >
      <span>{point.title}</span><b>{format(point[metric])}</b>
    </div>
    <div
      role="group"
      aria-label="Selecionar mês"
      class="months"
      onpointerdown={(e) => {
        if (e.pointerType !== 'mouse' && e.isPrimary) {
          blockClick = 0;
          (e.target as Element).closest('button')?.setPointerCapture(e.pointerId);
          origin = { x: e.clientX, y: e.clientY };
        }
      }}
      onpointermove={scrub}
      onpointerup={finish}
      onpointercancel={finish}
      onlostpointercapture={finish}
    >
      {#each series as row, i (row.key)}
        <button
          class:preview={row === point}
          aria-pressed={row === selected}
          tabindex={row === selected ? 0 : -1}
          aria-label={row.title + ' · ' + label + ' ' + format(row[metric])}
          onpointermove={(e) => {
            if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) hover = row.key;
          }}
          onpointerleave={() => (hover = '')}
          onfocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) {
              pinned = row.key;
              hover = '';
            }
          }}
          onkeydown={(e) => jump(e, i)}
          onclick={(e) => {
            if (!e.detail || performance.now() >= blockClick) pin(i);
          }}
        >
          <span>{row.label}</span>
        </button>
      {/each}
    </div>
  </div>
  <footer>
    <div class="steer">
      <button onclick={() => pin(position - 1)} aria-label="Mês anterior" disabled={!position}
        ><StepBack size={16} /></button
      >
      <button
        onclick={() => pin(position + 1)}
        aria-label="Mês seguinte"
        disabled={position === series.length - 1}><StepForward size={16} /></button
      >
      <span>{report.label}</span>
    </div>
    <button class="inspect" onclick={() => onInspect(selected.key, metric)} aria-controls="resumo"
      >{data.analytics && position >= series.length - 2 ? 'Analisar' : 'Destacar'}
      {selected.title}
      <ArrowDown size={16} /></button
    >
  </footer>
</section>

<style>
  .partial {
    font: 580 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .pulse {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 12px;
    font-variant-numeric: tabular-nums;
  }
  .analysis {
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    gap: clamp(16px, 1.6cqi, 26px);
  }
  .analysis header {
    gap: 5px 25px;
    justify-content: flex-start;
  }
  h2 {
    font: 530 14px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    letter-spacing: -0.01em;
  }
  .references {
    display: flex;
    align-items: center;
    gap: clamp(12px, 3.8cqi, 64px);
  }
  .references button,
  .references div {
    display: grid;
    gap: 6px;
    min-width: 0;
    justify-items: flex-start;
    align-items: start;
    text-align: left;
  }
  .references button {
    padding: 0 12px;
    border-left: 1px solid var(--dash-line);
    padding-inline-start: clamp(14px, 3cqi, 60px);
    border-radius: 0;
  }
  .references span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--color-text-muted);
    font: 500 13px/1.25 var(--font-sans);
  }
  .references strong {
    font: 630 clamp(17px, 1.6cqi, 30px)/1.2 var(--font-display);
    letter-spacing: -0.03em;
    color: var(--color-text);
  }
  .peak span :global(svg) {
    color: var(--color-red-soft);
  }
  .steer {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .steer button {
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
  }
  .steer button:disabled {
    opacity: 0.42;
    cursor: default;
  }
  .steer button:enabled:hover {
    background: var(--color-interaction-hover);
  }
  .steer span {
    margin-left: 10px;
  }
  .peak:hover strong,
  .inspect:hover {
    color: var(--color-red-soft);
  }
  header,
  .metrics,
  .readout,
  .change b,
  footer,
  .inspect {
    display: flex;
    align-items: center;
  }
  header,
  .readout,
  footer {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 16px;
  }
  .metrics {
    position: relative;
    gap: clamp(12px, 1.52cqi, 34px);
    border-bottom: 1px solid var(--dash-line);
  }
  button {
    font: 500 13px/1.3 var(--font-sans);
    min-height: 42px;
    box-shadow: none;
    background: none;
    color: var(--color-text-muted);
  }
  button:is(:hover, :focus-visible, [aria-pressed='true']) {
    color: var(--color-text);
  }
  button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
  .readout {
    align-items: end;
    justify-content: flex-start;
    gap: 8px 26px;
  }
  .readout i {
    color: var(--color-red-soft);
    font-style: normal;
    padding-inline: 5px;
  }
  .readout > div:first-child > span {
    font-size: clamp(14px, 1.1cqi, 19px);
    font-weight: 550;
  }
  .readout span,
  footer span {
    color: var(--color-text-muted);
    font: 500 12px/1.35 var(--font-sans);
  }
  .readout strong {
    display: block;
    font: 620 clamp(29px, 3.8cqi, 64px)/1.14 var(--font-numeric);
    letter-spacing: -0.02em;
    margin-top: 3px;
    white-space: nowrap;
  }
  .readout .change {
    text-align: right;
    padding-bottom: 3px;
  }
  .change b {
    justify-content: end;
    font: 600 clamp(14px, 2.5cqi, 19px)/1.3 var(--font-sans);
    gap: 4px;
  }
  .readout .change .delta {
    font: inherit;
    color: inherit;
    letter-spacing: -0.02em;
  }
  .negative {
    color: var(--color-danger);
  }
  .positive {
    color: var(--color-success);
  }
  .landscape {
    position: relative;
    height: clamp(220px, 24cqi, 460px);
    min-width: 0;
    isolation: isolate;
  }
  .landscape::before {
    content: '';
    position: absolute;
    inset: -1% -2% 5%;
    pointer-events: none;
    background: radial-gradient(
      ellipse at 68% 68%,
      color-mix(in srgb, var(--color-red) 13%, transparent),
      transparent 58%
    );
  }
  .tide {
    mask-image: linear-gradient(180deg, black 0%, black 58%, transparent 93%);
  }
  .guide {
    vector-effect: non-scaling-stroke;
  }

  .landscape svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .contour,
  .summit,
  line {
    vector-effect: non-scaling-stroke;
  }
  .contour,
  .summit {
    fill: none;
    stroke-width: 1;
  }
  .summit {
    stroke-width: 2.4;
    stroke-linecap: round;
    filter: drop-shadow(0 3px 4px #d818283a);
  }
  .aim {
    position: absolute;
    bottom: 26px;
    width: 1px;
    background: linear-gradient(var(--color-red-soft), transparent);
  }
  .aim i {
    display: block;
    width: 11px;
    height: 11px;
    border: 2px solid var(--color-bg-1);
    border-radius: 50%;
    background: var(--color-red-soft);
    box-shadow:
      0 0 0 5px color-mix(in srgb, var(--color-red-soft) 18%, transparent),
      0 0 28px var(--color-red);
    translate: -50% -50%;
  }
  .months {
    position: absolute;
    inset: 0;
    display: flex;
    touch-action: pan-y pinch-zoom;
    user-select: none;
  }
  .legend {
    pointer-events: none;
    position: absolute;
    z-index: 1;
    display: grid;
    justify-items: center;
    gap: 3px;
    translate: -50% -3px;
    opacity: 0;
    min-width: 102px;
    max-width: 164px;
    padding: 7px 12px;
    border: 1px solid var(--color-border-strong);
    background: color-mix(in srgb, var(--color-bg-elevated) 92%, transparent);
    backdrop-filter: blur(10px);
    box-shadow: 0 10px 24px #0001;
    border-radius: var(--radius-btn);
    font: 500 11px/1.2 var(--font-sans);
    color: var(--color-text-muted);
  }
  .legend b {
    font-size: 14px;
    color: var(--color-text);
    font-weight: 620;
  }
  .legend.visible,
  .landscape:has(button:focus-visible) .legend {
    opacity: 1;
    translate: -50% 0;
  }
  .months button {
    flex: 1;
    min-width: 0;
    display: grid;
    align-items: end;
    justify-items: center;
    font-size: clamp(11px, 2.4cqi, 14px);
    border-radius: 0;
  }
  .months button.preview {
    font-weight: 650;
    color: var(--color-text);
    background: linear-gradient(
      180deg,
      transparent 5%,
      color-mix(in srgb, var(--color-text) 4%, transparent),
      transparent 93%
    );
  }
  footer {
    padding-top: 6px;
    border-top: 1px solid var(--dash-line);
  }
  .inspect {
    gap: 10px;
    font-weight: 600;
    color: var(--color-text);
  }
  .inspect :global(svg) {
    color: var(--color-red-soft);
  }
  @container dashboard (width >= 790px) {
    .pulse {
      grid-template-columns: minmax(290px, 0.97fr) minmax(0, 1.5fr);
      gap: 14px clamp(18px, 2.5cqi, 42px);
    }
    .analysis {
      grid-column: 1;
      grid-row: 1;
      gap: 22px;
    }
    .landscape {
      grid-column: 2;
      grid-row: 1;
      align-self: stretch;
      height: auto;
      min-height: 250px;
    }
    footer {
      grid-column: 1/-1;
      grid-row: 2;
    }
    .references {
      gap: 12px;
    }
    .references button {
      padding-left: 12px;
      padding-right: 0;
    }
    .references strong {
      font-size: clamp(15px, 1.52cqi, 21px);
    }
    .metrics {
      flex-wrap: wrap;
    }
    .references span {
      font-size: 12px;
    }
    .analysis header {
      flex-wrap: wrap;
    }
  }
  @container dashboard (width<790px) {
    .analysis {
      gap: 14px;
    }
    .analysis header {
      width: 100%;
      justify-content: space-between;
    }
    .landscape {
      height: clamp(170px, 41cqi, 265px);
    }
  }
  @container dashboard (width<550px) {
    .steer span {
      display: none;
    }
    .references span {
      font-size: 12px;
    }
    .references button {
      padding-inline-end: 0;
    }
    .change b {
      font-size: 14px;
    }
    .readout strong {
      font-size: clamp(33px, 10.6cqi, 55px);
    }
    .readout {
      column-gap: 12px;
    }
    .analysis header {
      width: 100%;
    }
    .metrics {
      width: 100%;
      justify-content: space-between;
    }
  }
  @container dashboard (width<425px) {
    .change {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .readout {
      display: flex;
      gap: 5px 17px;
    }
    .readout .change {
      gap: 4px;
    }
    .readout .change span {
      font-size: 11px;
    }
    .readout .change b {
      font-size: 13px;
    }
    .references strong {
      font-size: 16px;
    }
    .references button {
      padding-left: 12px;
    }
    .months button {
      font-size: 11px;
    }
    .metrics {
      width: 100%;
      justify-content: space-between;
    }
    .months button:not(.preview):nth-child(even) span {
      visibility: hidden;
    }
    .months button:has(+ .preview:nth-child(even)) span {
      visibility: hidden;
    }
    .months .preview:nth-child(even) + button span {
      visibility: hidden;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .landscape path {
      transition: d 570ms var(--ease-brand);
    }
    .peak :global(svg),
    .peak strong {
      transition:
        translate 0.44s var(--ease-brand),
        color 0.3s;
    }
    .peak:hover :global(svg) {
      translate: 3px -3px;
    }
    .aim i::after {
      content: '';
      position: absolute;
      inset: -8px;
      border: 1px solid var(--color-red-soft);
      border-radius: 50%;
      animation: pulse 3.2s ease-out 3;
    }
    @keyframes pulse {
      0% {
        scale: 0.45;
        opacity: 0.6;
      }
      65%,
      100% {
        scale: 1.75;
        opacity: 0;
      }
    }

    .legend {
      transition:
        opacity 190ms,
        translate 0.32s var(--ease-brand),
        left 0.33s var(--ease-brand),
        top 0.36s var(--ease-brand);
    }
    .aim {
      transition:
        left 330ms var(--ease-brand),
        top 360ms var(--ease-brand);
    }
    button,
    .inspect :global(svg) {
      transition:
        color 0.25s,
        translate 0.32s var(--ease-brand);
    }
    .inspect:hover :global(svg) {
      translate: 0 3px;
    }
    .landscape:not([data-waiting]) .summit {
      stroke-dasharray: 1;
      animation: draw 1150ms var(--ease-brand) both;
    }
    .landscape:not([data-waiting]) .contour {
      animation: drift 960ms var(--ease-brand) both;
    }
    @keyframes draw {
      from {
        stroke-dashoffset: 1;
      }
    }
    @keyframes drift {
      from {
        opacity: 0;
        translate: 0 -16px;
      }
    }
  }
</style>
