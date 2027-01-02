<script lang="ts">
  import { ArrowRight, ArrowDown } from 'lucide-svelte';
  import { salesChartGeometry } from './salesChartGeometry';
  import { crmPath } from '$lib/paths';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { bucketQuery, chartMoney } from './performance';

  let { data, goTo }: { data: DashboardPayload; goTo: (id: string) => void } = $props();
  const kpis = $derived(data.kpis);
  const month = $derived(data.salesChart.monthKeys.at(-1)!);
  const salesLink = $derived(crmPath('/vendas' + bucketQuery(month)));
  const stock = $derived(data.analytics?.stock.reduce((n, row) => n + row.count, 0));
  const available = $derived(data.analytics?.stock.find((s) => s.status === 'AVAILABLE')?.count);
  const amount = $derived(chartMoney(Number(kpis.faturacaoMes.current)));
  const margin = $derived(kpis.margemMedia.current);
  const percentage = new Intl.NumberFormat('pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const shadeId = $props.id();
  const trend = $derived(salesChartGeometry(kpis.sparklines.faturacao));
  const maxSales = $derived(Math.max(1, ...kpis.sparklines.vendas));
  const calendar = new Intl.DateTimeFormat('pt-PT', { month: 'short', timeZone: 'UTC' });
  const start = $derived(new Date(month + '-01T00:00:00Z'));
  const last = $derived(new Date(start.getTime() - 86400000));
  const previous = $derived('1–' + last.getUTCDate() + ' ' + calendar.format(last));
  const elapsed = $derived.by(() => {
    const today = new Date();
    if (today.toISOString().slice(0, 7) !== month) return calendar.format(start);
    return (
      (today.getUTCDate() === 1 ? '1' : '1–' + today.getUTCDate()) + ' ' + calendar.format(start)
    );
  });
</script>

<section class="snapshot" aria-label="Este mês e stock atual" class:nostock={stock === undefined}>
  <a href={salesLink}>
    <span>Vendas <small class="elapsed">{elapsed}</small></span>
    <div class="amount">
      <strong>{formatInt(kpis.vendasMes.count)}</strong>
      <div class="mini-sales" aria-hidden="true">
        {#each kpis.sparklines.vendas as value, i}
          <i style:--fraction={value / maxSales} style:--n={i}></i>
        {/each}
      </div>
      <span class="sr-only"
        >Vendas nos últimos seis meses, do mais antigo ao mais recente. {kpis.sparklines.vendas.join(
          ', ',
        )}</span
      >
    </div>
    <small class="context">{previous} · {formatInt(kpis.vendasMes.previousCount)}</small>
    <ArrowRight size={16} aria-hidden="true" />
  </a>
  <a class="revenue" href={salesLink}>
    <span>Faturação <small class="elapsed">{elapsed}</small></span>
    <div class="amount" class:long={amount.length > 11}>
      <strong>{amount}</strong>
      {#if trend.points.length > 1}
        <svg
          viewBox="0 0 1000 185"
          width="136"
          height="41"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs
            ><linearGradient id={shadeId} x1="0%" y1="0%" x2="0%" y2="100%"
              ><stop stop-color="currentColor" stop-opacity=".24" /><stop
                offset="100%"
                stop-color="currentColor"
                stop-opacity="0"
              /></linearGradient
            ></defs
          >
          <path d={trend.area} fill={'url(#' + shadeId + ')'} />
          <path
            class="stroke"
            d={trend.line}
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
            pathLength="1"
          />
        </svg>
        <span class="sr-only"
          >Faturação dos últimos seis meses, do mais antigo ao mais recente. {kpis.sparklines.faturacao
            .map(formatEUR)
            .join(', ')}</span
        >
      {/if}
    </div>
    <small class="context">{previous} · {chartMoney(Number(kpis.faturacaoMes.previous))}</small>
    <ArrowRight size={16} aria-hidden="true" />
  </a>
  <button
    onclick={() => goTo('margem')}
    aria-controls="margem"
    title="Ver a margem das vendas deste mês"
  >
    <span>Margem <small class="elapsed">{elapsed}</small></span>
    <div class="amount margin">
      <strong>{margin === null ? '—' : percentage.format(margin) + '%'}</strong>
    </div>
    <small class="context"
      >{previous} · {kpis.margemMedia.previous == null
        ? '—'
        : percentage.format(kpis.margemMedia.previous) + '%'}</small
    >
    <ArrowDown size={16} aria-hidden="true" />
  </button>
  {#if stock !== undefined}
    <button onclick={() => goTo('stock')} aria-controls="stock">
      <span>Em stock <small>agora</small></span>
      <strong>{formatInt(stock)}</strong>
      <small class="context"
        >{available == null
          ? 'Ver distribuição'
          : formatInt(available) + (available === 1 ? ' disponível' : ' disponíveis')}</small
      >
      <ArrowDown size={16} aria-hidden="true" />
    </button>
  {/if}
</section>

<style>
  .snapshot {
    display: grid;
    grid-template-columns: 1.08fr 1.7fr 1.18fr 0.86fr;
    padding: var(--dash-pad);
    border-top: 1px solid var(--dash-line);
    container: snapshot / inline-size;
    --space: clamp(14px, 2.25cqi, 42px);
  }
  .snapshot.nostock {
    grid-template-columns: 1fr 2.1fr 1fr;
  }
  a,
  button {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 5px;
    align-items: flex-start;
    position: relative;
    border-radius: 0;
    box-shadow: none;
    padding: 0 var(--space);
    text-align: left;
    min-width: 0;
  }
  a:first-child {
    padding-left: 0;
  }
  button:last-child {
    padding-right: 0;
  }
  .snapshot > :not(:first-child) {
    border-left: 1px solid var(--dash-line);
  }
  .context {
    font: 400 12px/1.5 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .snapshot > * > :global(svg) {
    position: absolute;
    right: var(--space);
    bottom: 0;
    color: var(--color-text-muted);
    opacity: 0;
  }
  .snapshot > :last-child > :global(svg) {
    right: 0;
  }
  @container snapshot (width >= 1030px) {
    .snapshot > :is(:hover, :focus-visible) > :global(svg) {
      opacity: 1;
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .snapshot > *::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      background: radial-gradient(
        ellipse at var(--beam-x, 50%) var(--beam-y, 50%),
        color-mix(in srgb, var(--color-text) 8%, transparent),
        transparent 80%
      );
      transition: opacity 340ms;
    }
    .snapshot > *:hover::before {
      opacity: 1;
    }
  }
  .snapshot > *::after {
    content: '';
    position: absolute;
    inset: auto var(--space) -10px;
    height: 2px;
    background: var(--color-red-soft);
    scale: 0 1;
    transform-origin: left;
  }
  .snapshot > :first-child::after {
    left: 0;
  }
  .snapshot > :last-child::after {
    right: 0;
  }
  .snapshot > :focus-visible::after {
    scale: 1;
  }
  @media (hover: hover) and (pointer: fine) {
    .snapshot > :hover::after {
      scale: 1;
    }
  }
  .snapshot > * > span {
    font: 600 clamp(13px, 1cqi, 15px)/1.4 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 88%, transparent);
  }
  @container snapshot (width>=900px) {
    .elapsed::before {
      content: '· ';
    }
  }
  small {
    font-size: 0.93em;
    font-weight: 400;
    color: var(--color-text-muted);
  }
  strong {
    font: 700 clamp(28px, 2.6cqi, 46px)/1.1 var(--font-display);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .amount {
    display: flex;
    align-items: center;
    width: 100%;
    gap: clamp(12px, 1.5cqi, 32px);
  }
  .amount strong {
    flex: 0 0 auto;
    max-width: 100%;
  }
  .amount svg {
    width: clamp(60px, 10.5cqi, 215px);
    min-width: 0;
    height: auto;
  }
  .mini-sales {
    display: flex;
    align-items: end;
    gap: 4px;
    width: clamp(54px, 6cqi, 106px);
    height: clamp(27px, 2.7cqi, 42px);
  }
  .mini-sales i {
    flex: 1;
    background: linear-gradient(to top, transparent -40%, currentColor);
    height: calc(var(--fraction) * 100%);
    opacity: 0.62;
    transform-origin: bottom;
  }
  .mini-sales i:last-child {
    color: var(--color-red-soft);
    opacity: 1;
  }
  .amount svg {
    height: clamp(32px, 3cqi, 56px);
  }
  .amount.margin {
    gap: 10px;
    flex-wrap: wrap;
  }
  @container snapshot (width < 940px) {
    .mini-sales {
      display: none;
    }
  }
  .long svg {
    display: none;
  }
  @container snapshot (width < 790px) {
    .snapshot > :not(:last-child) .context {
      display: none;
    }
  }
  @container snapshot (width < 900px) {
    .amount svg {
      display: none;
    }
    small {
      display: block;
    }
    strong {
      font-size: clamp(25px, 3.6cqi, 32px);
    }
  }
  @container dashboard (width < 635px) {
    .snapshot,
    .snapshot.nostock {
      grid-template-columns: 1fr 1.45fr;
      row-gap: 16px;
      padding-block: 16px;
    }
    .snapshot > :nth-child(odd) {
      border-left: 0;
      padding-left: 0;
    }
    .snapshot > :nth-child(odd)::after {
      left: 0;
    }
    .snapshot > :nth-child(even) {
      padding-right: 0;
    }
    .snapshot > :nth-child(even)::after {
      right: 0;
    }
    .snapshot > * > span {
      font-size: 13px;
    }
    .snapshot > * {
      justify-content: flex-start;
      gap: 4px;
    }
    .amount:not(.long) svg {
      display: block;
      width: 17cqi;
    }
    .amount {
      gap: 9px;
    }

    strong {
      font-size: clamp(24px, 6.45cqi, 32px);
    }
    .long strong {
      font-size: clamp(19px, 5.4cqi, 27px);
    }
  }
  @container dashboard (width < 398px) {
    .amount:not(.long) svg {
      display: none;
    }
  }
  @container dashboard (width < 360px) {
    .snapshot {
      --space: 11px;
      grid-template-columns: 0.94fr 1.45fr;
    }
    small {
      display: block;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .snapshot > * > :global(svg) {
      translate: 0 -4px;
      transition:
        opacity 260ms,
        translate 360ms var(--ease-brand);
    }
    .snapshot > :is(:hover, :focus-visible) > :global(svg) {
      translate: 0 0;
    }
    .snapshot > *::after {
      transition: scale 0.42s var(--ease-brand);
    }
    .snapshot > * {
      animation: lift-in 0.54s var(--ease-brand) both;
    }
    .snapshot > :nth-child(2) {
      animation-delay: 40ms;
    }
    .snapshot > :nth-child(3) {
      animation-delay: 80ms;
    }
    .snapshot > :nth-child(4) {
      animation-delay: 120ms;
    }
    .mini-sales i {
      animation: rise 650ms var(--ease-brand) calc(110ms + var(--n) * 48ms) backwards;
      transition: opacity 280ms;
    }
    .snapshot a:is(:hover, :focus-visible) .mini-sales i {
      opacity: 1;
    }
    @keyframes rise {
      from {
        transform: scaleY(0);
      }
    }
    .stroke {
      stroke-dasharray: 1;
      animation: trace 1.15s var(--ease-brand) 0.15s both;
    }
    path:not(.stroke) {
      animation: finish 0.42s 0.48s both;
    }
    @keyframes lift-in {
      from {
        opacity: 0;
        translate: 0 6px;
      }
    }
    @keyframes trace {
      from {
        stroke-dashoffset: 1;
      }
    }
    @keyframes finish {
      from {
        opacity: 0;
      }
    }
  }
</style>
