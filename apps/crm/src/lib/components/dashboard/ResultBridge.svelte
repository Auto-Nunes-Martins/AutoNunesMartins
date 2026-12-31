<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-svelte';
  import { bucketQuery, chartMoney, resultBridge, type Performance } from './performance';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  let {
    point,
    position,
    report,
    onPick,
  }: {
    point: Performance['series'][number];
    position: number;
    report: Performance;
    onPick: (key: string) => void;
  } = $props();
  const shape = $derived(resultBridge(point.profit, point.result));
  const idle = $derived(!point.profit && !point.expenses);
  const fields = $derived([
    { name: 'Lucro', value: point.profit },
    { name: 'Despesas', value: point.expenses },
    { name: 'Resultado', value: point.result },
  ]);
</script>

<section class="bridge" aria-label="Resultado de {point.title}">
  <header>
    <h3>Resultado do {report.daily ? 'dia' : 'mês'}</h3>
    <div class="date">
      <button
        aria-label="Ponto anterior"
        disabled={position === 0}
        onclick={() => onPick(report.series[position - 1]!.key)}><ChevronLeft size={17} /></button
      >
      <time datetime={point.key}>{point.title}</time>
      <button
        aria-label="Ponto seguinte"
        disabled={position === report.series.length - 1}
        onclick={() => onPick(report.series[position + 1]!.key)}><ChevronRight size={17} /></button
      >
    </div>
  </header>
  <div class="steps" data-draw aria-hidden="true">
    <i class="zero" style:bottom={shape.zero + '%'}></i>
    {#each shape.bars as bar, i}
      <div>
        <i
          class="bar"
          class:flat={bar.height === 0}
          class:expense={i === 1}
          class:loss={i === 2 && point.result < 0}
          style:bottom={bar.bottom + '%'}
          style:height={bar.height + '%'}
        ></i>
        {#if i < 2 && !idle}<i class="join" style:bottom={bar.end + '%'}></i>{/if}
      </div>
    {/each}
    {#if idle}<p>Sem lucro ou despesas</p>{/if}
  </div>
  <dl aria-live="polite" aria-atomic="true">
    {#each fields as item}
      <div>
        <dt>{item.name}</dt>
        <dd><Amount value={chartMoney(item.value)} subtle /></dd>
      </div>
    {/each}
  </dl>
  <div class="links">
    <a
      href={crmPath('/vendas' + bucketQuery(point.key))}
      aria-label={'Ver vendas de ' + point.title}
      >{point.count}
      {point.count === 1 ? 'venda' : 'vendas'}
      <ArrowUpRight size={14} aria-hidden="true" /></a
    >
    <a
      href={crmPath('/financeiro' + bucketQuery(point.key))}
      aria-label={'Ver despesas de ' + point.title}
      >Ver despesas <ArrowUpRight size={14} aria-hidden="true" /></a
    >
  </div>
</section>

<style>
  .bridge {
    display: flex;
    flex-direction: column;
    container: bridge/inline-size;
    padding: clamp(14px, 1.56cqi, 26px);
    padding-bottom: 8px;
    background:
      radial-gradient(
        ellipse at 100% -30%,
        color-mix(in srgb, var(--color-text) 7%, transparent),
        transparent 80%
      ),
      var(--color-bg-1);
    border-radius: var(--radius-card);
    box-shadow: inset 0 1px var(--line);
    min-width: 0;
  }
  header,
  .date,
  button {
    display: flex;
    align-items: center;
  }
  header {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0 6px;
  }
  h3 {
    font: 600 clamp(16px, 4.8cqi, 19px)/1.3 var(--font-sans);
    letter-spacing: -0.03em;
  }
  .date {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: 12px;
  }
  time {
    min-width: 78px;
    text-align: center;
  }
  button {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    box-shadow: none;
    justify-content: center;
  }
  button:enabled:hover {
    color: var(--color-text);
    background-color: var(--color-interaction-hover);
  }
  button:disabled {
    opacity: 0.28;
  }
  .links {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid var(--line);
  }
  a {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 42px;
    font: 500 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  a:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .steps,
  dl {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .steps {
    flex: 1;
    position: relative;
    min-height: 115px;
    margin: 24px 0 0;
  }
  .steps div {
    position: relative;
  }
  i {
    position: absolute;
  }
  .zero {
    inset-inline: 0;
    height: 1px;
    background: var(--color-border-strong);
  }
  .bar {
    inset-inline: 20%;
    opacity: 0.9;
    background: linear-gradient(
      to bottom,
      currentColor,
      color-mix(in srgb, currentColor 40%, transparent)
    );
  }
  .bar:not(.flat)::before,
  .bar:not(.flat)::after {
    content: '';
    position: absolute;
  }
  .bar::before {
    height: 7px;
    inset: auto 0 100%;
    transform-origin: bottom;
    transform: skewX(-46deg);
    background: color-mix(in srgb, currentColor 87%, var(--color-bg-1));
  }
  .bar::after {
    inset: 0 auto 0 100%;
    width: 7.25px;
    transform-origin: left;
    transform: skewY(-44deg);
    background: linear-gradient(
      180deg,
      color-mix(in srgb, currentColor 56%, var(--color-bg-1)),
      color-mix(in srgb, currentColor 12%, var(--color-bg-1))
    );
  }
  .bar:not(.expense, .loss) {
    color: color-mix(in srgb, var(--color-text) 85%, var(--color-bg-1));
  }
  .bar:last-child:not(.loss) {
    color: var(--color-text);
  }
  .expense {
    color: var(--color-red-soft);
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, currentColor 65%, var(--color-bg-0)),
      color-mix(in srgb, currentColor 32%, var(--color-bg-0))
    );
    box-shadow: inset 0 -1px 0 currentColor;
  }
  .loss {
    color: var(--color-danger);
  }
  .join {
    inset-inline: 80% -20%;
    border-bottom: 1px dashed var(--color-text-muted);
  }
  p {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  dl {
    margin-top: 18px;
    min-height: 60px;
    padding-bottom: 6px;
  }
  dl div {
    min-width: 0;
  }
  dt {
    font: 440 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  dd {
    margin-top: 4px;
    font: 470 clamp(14px, 4.35cqi, 21px)/1.35 var(--font-sans);
    letter-spacing: -0.036em;
    overflow-wrap: anywhere;
  }
  dl div:last-child {
    border-left: 1px solid var(--line);
    padding-left: clamp(7px, 3cqi, 18px);
    align-self: start;
  }
  dl div:last-child dd {
    font-weight: 600;
  }
  @container business (width < 839px) {
    .steps {
      min-height: clamp(102px, 24cqi, 150px);
    }
  }
  @container bridge (width < 375px) {
    h3 {
      font-size: 16px;
    }
    .date {
      font-size: 11px;
    }
    time {
      min-width: 69px;
    }
    button {
      width: 26px;
    }
  }
  @media (pointer: coarse) {
    button {
      width: 40px;
      height: 40px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a:where(:hover, :focus-visible) :global(svg) {
      translate: 2px -2px;
    }
    .steps:not([data-waiting]) .bar {
      animation: raise 710ms var(--ease-brand) backwards;
      transform-origin: bottom;
    }
    .steps div:nth-of-type(2) .bar {
      animation-delay: 90ms;
      transform-origin: top;
    }
    .steps div:nth-of-type(3) .bar {
      animation-delay: 160ms;
    }
    @keyframes raise {
      from {
        transform: scaleY(0.04);
        opacity: 0;
      }
    }
    a :global(svg),
    button :global(svg) {
      transition: translate 300ms var(--ease-brand);
    }
    button:first-child:enabled:hover :global(svg) {
      translate: -2px;
    }
    button:last-child:enabled:hover :global(svg) {
      translate: 2px;
    }
    button {
      transition:
        opacity 250ms,
        color 250ms,
        background-color 250ms;
    }
    i {
      transition:
        bottom 0.44s var(--ease-brand),
        height 0.44s var(--ease-brand),
        color 0.2s;
    }
  }
</style>
