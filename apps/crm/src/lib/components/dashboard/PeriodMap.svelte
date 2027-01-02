<script lang="ts">
  import {
    readingIndex,
    bucketQuery,
    metricValue,
    chartMoney,
    metrics,
    type Metric,
    type Performance,
  } from './performance';
  import { formatInt } from '$lib/utils/format';
  import { crmPath } from '$lib/paths';
  import { ArrowRight } from 'lucide-svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  let {
    report,
    metric,
    detailKey,
    active,
    onPick,
    onPreview,
  }: {
    report: Performance;
    metric: Metric;
    detailKey: string;
    active: number;
    onPick: (key: string) => void;
    onPreview: (key: string) => void;
  } = $props();
  const data = $derived(report.series);
  const title = $derived(metrics.find(([k]) => k === metric)![1]);
  const max = $derived(Math.max(0.001, ...data.map((r) => Math.abs(r[metric]))));
  const selected = $derived(readingIndex(report, metric, detailKey));
  const month = $derived(data[active]!);
  const offset = $derived(
    report.daily ? (new Date(data[0]!.key + 'T12:00:00Z').getUTCDay() + 6) % 7 : 0,
  );
  function step(e: KeyboardEvent, i: number) {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    const cell = e.currentTarget as HTMLButtonElement;
    const grid = cell.parentElement!;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const target = (
      {
        ArrowLeft: i - 1,
        ArrowRight: i + 1,
        ArrowUp: i - cols,
        ArrowDown: i + cols,
        Home: 0,
        End: data.length - 1,
      } as Record<string, number>
    )[e.key];
    if (target == null) return;
    e.preventDefault();
    grid.querySelectorAll('button')[Math.min(data.length - 1, Math.max(0, target))]?.focus();
  }
</script>

<section class="period-map" aria-label={'Calendário de ' + title.toLowerCase()} data-draw>
  <div class="top">
    <strong
      >{month.title} <span>·</span>
      <Amount value={metricValue(metric, month[metric])} subtle /></strong
    >
    <a href={crmPath('/vendas' + bucketQuery(month.key))}
      >Ver vendas <ArrowRight size={14} aria-hidden="true" /></a
    >
  </div>
  <div
    class="tiles"
    class:short={report.daily && data.length + offset <= 14}
    class:days={report.daily}
    class:few={!report.daily && data.length <= 6}
    role="group"
    aria-label={'Selecionar ' + (report.daily ? 'dia' : 'mês')}
  >
    {#if report.daily}
      {#each ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as dow}<span aria-hidden="true"
          >{dow}</span
        >{/each}
      {#each Array(offset) as _}<span aria-hidden="true"></span>{/each}
    {/if}
    {#each data as row, i (row.key)}
      {@const value = row[metric]}
      {@const amount = Math.abs(value) / max}
      <button
        style:--n={i}
        style:--strength={amount}
        class:changed={!!value}
        class:loss={value < 0}
        class:active={active === i}
        aria-pressed={detailKey === row.key}
        aria-label={row.title + ' · ' + title + ' ' + metricValue(metric, value)}
        tabindex={i === selected ? 0 : -1}
        title={row.title + ' · ' + metricValue(metric, value)}
        onpointermove={(e) => {
          if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) onPreview(row.key);
        }}
        onpointerleave={() => onPreview('')}
        onfocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) onPreview(row.key);
        }}
        onblur={() => onPreview('')}
        onclick={() => onPick(row.key)}
        onkeydown={(e) => step(e, i)}
      >
        <span>{report.daily ? row.label : row.title}</span>
        {#if !report.daily}<b>{metric === 'count' ? formatInt(value) : chartMoney(value)}</b>{/if}
        {#if report.daily && value}<small aria-hidden="true"
            >{value < 0 ? '−' : metric === 'count' ? formatInt(value) : '•'}</small
          >{/if}
        <i aria-hidden="true"></i>
      </button>
    {/each}
  </div>
  <div class="key">
    <span>Menor</span><i></i><span>Maior</span>{#if report.daily && metric !== 'count'}<span
        >• Com movimento</span
      >{/if}{#if data.some((r) => r[metric] < 0)}<span class="negative">Negativo</span>{/if}
  </div>
</section>

<style>
  .period-map {
    container: period-map / inline-size;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    --hue: var(--graphic-a);
    --negative: var(--color-danger);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
    flex: 1;
  }
  .tiles.few {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .tiles.days {
    grid-template-columns: repeat(7, minmax(0, 1fr));
    font-size: 11px;
    color: var(--color-text-muted);
    grid-template-rows: auto;
  }
  .tiles.days {
    align-content: start;
    grid-auto-rows: minmax(44px, 1fr);
    grid-template-rows: 20px;
  }
  .tiles.days.short {
    flex: none;
    grid-auto-rows: minmax(60px, 1fr);
  }
  .tiles > span {
    text-align: center;
  }
  .top,
  .key,
  a {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }
  .top {
    justify-content: space-between;
  }
  .top strong {
    font: 620 clamp(15px, 3cqi, 23px)/1.24 var(--font-display);
    letter-spacing: -0.03em;
  }
  .top strong > span {
    color: var(--color-text-muted);
  }
  a,
  .key {
    font: 520 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  a {
    min-height: 38px;
  }
  a:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .key {
    font-size: 12px;
    gap: 10px;
  }
  .key i {
    border-radius: 4px;
  }
  .tiles.days button.active {
    box-shadow: inset 0 0 0 1.6px var(--color-text);
  }
  .tiles.days button[aria-pressed='true']::after {
    top: 5px;
    right: 5px;
    width: 4px;
    height: 4px;
  }
  .key i {
    width: 80px;
    height: 7px;
    background: linear-gradient(to right, var(--color-bg-2), var(--hue));
  }
  .negative {
    margin-left: 7px;
  }
  .negative::before {
    display: inline-block;
    content: '';
    width: 8px;
    height: 8px;
    margin-right: 6px;
    background: var(--negative);
  }
  button {
    --tone: var(--hue);
    box-shadow: none;
    background: color-mix(in srgb, var(--tone) calc(var(--strength) * 24%), var(--color-bg-2));
    border-radius: 11px;
    display: grid;
    align-content: center;
    justify-items: start;
    gap: 7px;
    padding: 12px;
    position: relative;
    min-height: 72px;
    min-width: 0;
    overflow: hidden;
    text-align: left;
  }
  button.loss {
    --tone: var(--negative);
    background:
      repeating-linear-gradient(
        130deg,
        color-mix(in srgb, var(--negative) 12%, transparent) 0 3px,
        transparent 3px 6px
      ),
      var(--color-bg-2);
  }
  .tiles.days .changed span {
    font-weight: 770;
  }
  .tiles.days button {
    padding: 4px 1px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 2px;
  }
  .tiles.days button small {
    display: block;
    color: var(--color-text);
    font: 650 12px/1 var(--font-numeric);
  }
  .tiles button:not(.changed) i {
    display: none;
  }
  .tiles .changed i {
    height: 4px;
    scale: max(0.13, var(--strength)) 1;
  }
  .tiles.days.short button {
    min-height: 60px;
  }
  .tiles.days.short button small {
    font-size: 14px;
  }
  .tiles.days.short button span {
    font-size: 14px;
  }
  button:is(.active, :focus-visible) {
    box-shadow: inset 0 0 0 1px var(--color-text);
  }
  button[aria-pressed='true']::after {
    content: '';
    position: absolute;
    top: 8px;
    right: 8px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--color-text);
  }
  button:focus-visible {
    outline-offset: -2px;
  }
  button span {
    color: var(--color-text);
    font: 500 13px/1.2 var(--font-sans);
  }
  button b {
    font: 670 clamp(13px, 2.4cqi, 22px)/1.26 var(--font-display);
    letter-spacing: -0.024em;
    max-width: 100%;
    overflow-wrap: anywhere;
    white-space: normal;
  }
  button i {
    position: absolute;
    inset: auto 0 0;
    background: var(--tone);
    height: 3px;
    scale: var(--strength) 1;
    transform-origin: left;
  }
  .days button {
    min-height: 44px;
    justify-items: center;
    padding: 6px 2px;
    text-align: center;
  }
  @container period-map (width < 560px) {
    .tiles:not(.days) {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .tiles {
      gap: 4px;
    }
    button {
      padding: 9px 7px;
      min-height: 64px;
    }
    .tiles button[aria-pressed='true']::after {
      width: 4px;
      height: 4px;
      top: 4px;
      right: 4px;
    }
    .top strong {
      font-size: 16px;
    }
  }
  @container period-map (width < 405px) {
    .tiles:not(.days) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .top {
      gap: 0 6px;
    }
    .top strong {
      font-size: 14px;
    }
    a {
      font-size: 12px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .period-map:not([data-waiting]) button {
      animation: rise 0.52s var(--ease-brand) calc(var(--n) * 13ms) backwards;
    }
    button {
      transition:
        background-color 0.42s,
        box-shadow 0.25s;
    }
    button i {
      transition:
        scale 0.55s var(--ease-brand),
        background-color 0.3s;
    }
    a {
      transition: color 0.32s;
    }
    @keyframes rise {
      from {
        translate: 0 5px;
        opacity: 0;
      }
    }
  }
</style>
