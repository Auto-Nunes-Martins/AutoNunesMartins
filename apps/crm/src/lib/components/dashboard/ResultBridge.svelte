<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-svelte';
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
    { name: 'Lucro das vendas', value: point.profit },
    { name: 'Despesas gerais', value: point.expenses },
    { name: 'Resultado', value: point.result },
  ]);
</script>

<section class="bridge" aria-label="Resultado de {point.title}">
  <header>
    <h3>Resultado <span>do {report.daily ? 'dia' : 'mês'}</span></h3>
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
  {#if !report.daily && report.partial && position === report.series.length - 1}
    <span class="asof">Mês em curso · {report.partial}</span>
  {/if}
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
  <dl
    class:wide={fields.some((field) => chartMoney(field.value).length > 12)}
    aria-live="polite"
    aria-atomic="true"
  >
    {#each fields as item}
      <div>
        <dt>{item.name}</dt>
        <dd><Amount value={chartMoney(item.value)} subtle /></dd>
      </div>
    {/each}
  </dl>
  <div class="links">
    <a
      href={crmPath('/vendas' + bucketQuery(point.key) + '&vista=analise')}
      aria-label={'Ver vendas de ' + point.title}
      >{point.count}
      {point.count === 1 ? 'venda' : 'vendas'}
      <ArrowRight size={14} aria-hidden="true" /></a
    >
    <a
      href={crmPath('/financeiro' + bucketQuery(point.key))}
      aria-label={'Ver despesas de ' + point.title}
      >Ver despesas <ArrowRight size={14} aria-hidden="true" /></a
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
    background: var(--color-bg-1);
    border-radius: 21px;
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
    font: 720 clamp(16px, 4.8cqi, 19px)/1.3 var(--font-display);
    letter-spacing: -0.018em;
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
    width: 44px;
    height: 44px;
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
    min-height: 44px;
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
  .asof {
    font: 540 12px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    align-self: flex-end;
    margin-bottom: -13px;
  }
  .bar {
    inset-inline: 20%;
    border-radius: 5px;
    background: color-mix(in srgb, currentColor 77%, var(--color-bg-1));
  }
  .bar:not(.flat) {
    box-shadow: inset 0 2px 0 currentColor;
  }
  .bar.flat {
    box-shadow: none;
  }
  .expense {
    color: var(--color-text-muted);
    background: repeating-linear-gradient(
      -50deg,
      color-mix(in srgb, currentColor 38%, transparent) 0 3px,
      transparent 3px 6px
    );
  }
  .bar:last-child:not(.loss) {
    color: var(--action-edge);
    background: var(--action-edge);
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
    font: 540 12px/1.33 var(--font-sans);
    color: var(--color-text-muted);
  }
  dl {
    margin-top: 16px;
    align-items: end;
    gap: 6px;
    min-height: auto;
    padding-bottom: 14px;
  }
  dd {
    margin-top: 4px;
    font: 580 clamp(14px, 4.2cqi, 20px)/1.28 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  dl div:last-child dd {
    font-weight: 690;
  }
  dl.wide {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
  dl.wide div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  dl.wide dd {
    margin-top: 0;
  }
  @container business (width < 839px) {
    .steps {
      min-height: clamp(84px, 22cqi, 138px);
    }
  }
  @container bridge (width < 376px) {
    .date {
      font-size: 12px;
    }
    time {
      min-width: 68px;
    }
    h3 span {
      display: none;
    }
    dl {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }
    dl div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      column-gap: 5px;
      flex-wrap: wrap;
    }
    dt {
      font-size: 13px;
    }
    dd {
      font-size: 16px;
      margin: 0;
    }
    dl div:last-child {
      padding-top: 6px;
      border-top: 1px solid var(--dash-line);
    }
    dl div:last-child dt {
      font-weight: 650;
      color: var(--color-text);
    }
    dl div:last-child dd {
      font-size: 19px;
    }
  }
  @container bridge (width<254px) {
    .date {
      width: 100%;
      justify-content: space-between;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a:where(:hover, :focus-visible) :global(svg) {
      translate: 2px 0;
    }
    .steps:not([data-waiting]) .bar {
      animation: raise 420ms var(--ease-brand) backwards;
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
