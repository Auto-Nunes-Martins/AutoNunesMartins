<script lang="ts">
  import type { LayoutId } from './layouts';
  import SelectionRail from './SelectionRail.svelte';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { formatEUR } from '$lib/utils/format';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import InfoTip from '../common/InfoTip.svelte';
  import VatSummary from './VatSummary.svelte';
  import type { Performance } from './performance';
  import BestSellers from './BestSellers.svelte';
  let {
    report,
    data,
    detail,
    onSelect,
    afterCosts=$bindable(false),
    view='original',
  }: {
    afterCosts?:boolean;
    view?:LayoutId;
    report: Performance;
    data: DashboardPayload;
    detail: Performance['series'][number] | undefined;
    onSelect: (key: string) => void;
  } = $props();
  const totals = $derived(report.current);
  const pct = new Intl.NumberFormat('pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const expensesShare = $derived(
    totals.profit > 0 ? (totals.expenses / totals.profit) * 100 : null,
  );
  const margin = $derived(afterCosts ? totals.resultMargin : totals.margin);
  const before = $derived(afterCosts ? report.previous?.resultMargin : report.previous?.margin);
  const difference = $derived(
    margin != null && before != null ? Math.round((margin - before) * 10) / 10 : null,
  );
  const positive = $derived(Math.max(0, ...report.series.map((r) => r.result)));
  const negative = $derived(Math.max(0, ...report.series.map((r) => -r.result)));
  const span = $derived(positive + negative || 1);
  let hover = $state<string>();
  let focus = $state<string>();
  let cursor = $state(0);
  function traverse(event: KeyboardEvent & { currentTarget: HTMLButtonElement }, index: number) {
    const last = report.series.length - 1;
    const dest = (
      { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last } as Record<string, number>
    )[event.key];
    if (typeof dest !== 'number') return;
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelectorAll('button')
      [Math.max(0, Math.min(last, dest))]?.focus();
  }
  const point = $derived(report.series.find((row) => row.key === (hover ?? focus ?? detail?.key)));
</script>

<div data-design={view} class="finances" class:no-tax={!data.fiscalVat}>
  <article>
    <header>
      <h3>Resultado</h3>
      <InfoTip
        label="Cálculo do resultado"
        text="Lucro das vendas menos despesas operacionais do período. O lucro já inclui os custos das viaturas e as comissões líquidas."
        note="Exclui reembolsos por regularizar."
      />
    </header>
    <strong class:loss={totals.result < 0}
      ><Amount value={formatEUR(totals.result)} subtle /></strong
    >
    {#if expensesShare !== null}
      <p>Despesas · {pct.format(expensesShare)}% do lucro</p>
    {:else}<p>Lucro das vendas menos despesas operacionais</p>{/if}
    {#if positive || negative}
      <div class="history" role="group" aria-label="Resultado por {report.daily ? 'dia' : 'mês'}">
        {#each report.series as row, index}
          <button
            tabindex={index === Math.min(cursor, report.series.length - 1) ? 0 : -1}
            onkeydown={(e) => traverse(e, index)}
            aria-label={row.title + ' · ' + formatEUR(row.result)}
            class:loss={row.result < 0}
            class:lit={point?.key === row.key}
            aria-pressed={detail?.key === row.key}
            title={'Mostrar detalhe de ' + row.title}
            onpointermove={() => (hover = row.key)}
            onpointerleave={() => (hover = undefined)}
            onfocus={() => {
              hover = undefined;
              cursor = index;
              focus = row.key;
            }}
            onblur={() => (focus = undefined)}
            onclick={() => {
              focus = row.key;
              onSelect(detail?.key === row.key ? '' : row.key);
            }}
            ><i
              style:height={(Math.abs(row.result) / span) * 100 + '%'}
              style:bottom={((negative + Math.min(0, row.result)) / span) * 100 + '%'}
            ></i></button
          >
        {/each}
        <div class="zero" style:bottom={(negative / span) * 100 + '%'}></div>
      </div>
      <div class="hint">
        {#if point}<span>{point.title}</span><b>{formatEUR(point.result)}</b>{:else}<span
            >{report.series[0]?.title}</span
          >{#if report.series.length > 1}<span>{report.series.at(-1)?.title}</span>{/if}{/if}
      </div>
    {:else}<p class="quiet">Sem diferenças entre o lucro e as despesas.</p>{/if}
    <dl>
      <div>
        <dt>Lucro das vendas</dt>
        <dd>{formatEUR(totals.profit)}</dd>
      </div>
      <div>
        <dt>Despesas operacionais</dt>
        <dd>{formatEUR(totals.expenses)}</dd>
      </div>
    </dl>
  </article>
  <article id="margem" tabindex="-1" aria-label="Margem · {report.label}">
    <header>
      <h3>Margem</h3>
      <InfoTip
        label="Margem das vendas"
        text="As margens comparam o lucro ou o resultado com a faturação. A variação só aparece para períodos fechados."
        note="Após despesas, o resultado por viatura distribui as despesas operacionais do período pelas viaturas vendidas."
      />
    </header>
    <div class="margin">
      <strong class:loss={margin !== null && margin < 0}
        ><Amount value={margin == null ? '—' : pct.format(margin) + '%'} subtle /></strong
      >
      {#if difference != null && !report.partial}<span
          class:gain={difference > 0}
          class:loss={difference < 0}
          title={report.previousLabel}
          >{difference > 0 ? '+' : ''}{pct.format(difference)} p.p.</span
        >{/if}
    </div>
    {#if margin != null}
      <div class="portion" aria-hidden="true" class:loss={margin < 0}>
        <span style:transform={'scaleX(' + Math.min(1, Math.abs(margin) / 100) + ')'}></span>
      </div>
    {/if}
    <div class="switch" role="group" aria-label="Cálculo da margem">
      <SelectionRail value={afterCosts} />
      <button onclick={() => (afterCosts = false)} aria-pressed={!afterCosts}>Só vendas</button>
      <button onclick={() => (afterCosts = true)} aria-pressed={afterCosts}>Após despesas</button>
    </div>
    <dl>
      <div>
        <dt>Preço médio</dt>
        <dd>{formatEUR(totals.ticket)}</dd>
      </div>
      <div>
        <dt>{afterCosts ? 'Resultado' : 'Lucro'} por viatura</dt>
        <dd>
          <Amount value={formatEUR(afterCosts ? totals.unitResult : totals.unitProfit)} subtle />
        </dd>
      </div>
      <div>
        <dt>Comissões líquidas</dt>
        <dd>{formatEUR(totals.commission)}</dd>
      </div>
    </dl>
  </article>
  {#if data.fiscalVat}
    <article>
      <VatSummary
        data={data.fiscalVat}
        selectedMonths={report.months}
        monthKeys={data.salesChart.monthKeys}
      />
    </article>
  {/if}
  <article class="best"><BestSellers gallery={view==='galeria'} {report} {detail} {onSelect} /></article>
</div>

<style>
  #margem{scroll-margin-block:110px 128px}
  .finances[data-design='cockpit'] #margem{scroll-margin-block-start:76px}
  #margem:focus-visible{outline-offset:3px}
  .finances {
    --figure: clamp(23px, 2.1cqi, 35px);
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .no-tax {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  article {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding-inline: clamp(14px, 1.75cqi, 32px);
  }
  article + article {
    border-left: 1px solid var(--line);
  }
  article:first-child {
    padding-left: 0;
  }
  article:last-child {
    padding-right: 0;
  }
  header,
  dl div,
  .hint {
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: space-between;
  }
  header {
    min-height: 32px;
  }
  h3 {
    font: 600 clamp(16px, 1.36cqi, 21px)/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  strong {
    font: 640 var(--figure)/1.22 var(--font-numeric);
    white-space:nowrap;
    font-variant-numeric:tabular-nums;
    letter-spacing: -0.02em;
    margin-top: 9px;
    overflow-wrap: anywhere;
  }
  p,
  dt,
  .hint,
  .margin span {
    color: var(--color-text-muted);
    font: 430 12px/1.45 var(--font-sans);
  }
  p {
    margin: 5px 0 0;
  }
  .margin {
    display: flex;
    align-items: baseline;
    gap: 2px 8px;
    flex-wrap: wrap;
  }
  .margin .gain {
    color: var(--color-success);
  }
  .margin .loss {
    color: var(--color-danger);
  }
  .portion {
    height: 13px;
    margin: 17px 0 4px;
    background: var(--color-border);
    mask-image: repeating-linear-gradient(to right, #000 0 3px, transparent 3px 5px);
  }
  .portion span {
    display: block;
    width: 100%;
    height: 100%;
    background: currentColor;
    transform-origin: left;
  }
  .portion.loss span {
    background: var(--color-danger);
  }
  .history button[aria-pressed='true'] i {
    opacity: 1;
    color: var(--color-red-soft);
  }
  @media (prefers-reduced-motion: no-preference) {
    .portion span {
      transition: transform 630ms var(--ease-brand);
    }
  }
  .switch {
    margin: 10px 0 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    position: relative;
    border-bottom: 1px solid var(--line);
  }
  .switch button {
    min-height: 38px;
    font: 480 12px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .switch button:is(:hover, [aria-pressed='true']),
  b {
    color: var(--color-text);
  }
  dl {
    margin-top: auto;
  }
  .switch + dl div:first-child {
    border-top: none;
  }
  dl div {
    border-top: 1px solid var(--line);
    flex-wrap: wrap;
    padding: 11px 0;
    gap: 3px 6px;
  }
  dl div:last-child {
    padding-bottom: 0;
  }
  dd {
    font: 500 13px/1.35 var(--font-sans);
    overflow-wrap: anywhere;
  }
  .history {
    position: relative;
    display: flex;
    align-items: stretch;
    height: 66px;
    margin-top: 18px;
  }
  .quiet {
    display: grid;
    place-items: center;
    min-height: 95px;
    text-align: center;
  }
  .zero {
    position: absolute;
    height: 1px;
    left: 0;
    right: 0;
    background: var(--color-border-strong);
    pointer-events: none;
  }
  button {
    position: relative;
    flex: 1;
    min-width: 0;
    box-shadow: none;
    border-radius: 0;
  }
  i {
    position: absolute;
    width: min(60%, 31px);
    left: 50%;
    translate: -50% 0;
    background: linear-gradient(
      180deg,
      currentColor,
      color-mix(in srgb, currentColor 36%, transparent)
    );
    opacity: 0.8;
  }
  .lit {
    background: var(--color-interaction-hover);
  }
  .lit i {
    opacity: 1;
  }
  .loss {
    color: var(--color-danger);
  }
  .hint {
    font-size: 11px;
    min-height: 20px;
    margin: 4px 0 12px;
  }
  @container business (width < 1080px) {
    .finances {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      row-gap: 32px;
    }
    article:nth-child(odd) {
      padding-left: 0;
      border-left: none;
    }
    article:nth-child(even) {
      padding-right: 0;
    }
    .no-tax article:last-child {
      grid-column: 1/-1;
    }
  }
  @container business (width < 560px) {
    .finances {
      grid-template-columns: minmax(0, 1fr);
      row-gap: 18px;
    }
    .finances article {
      padding: 0;
      border-left: none;
    }
    .finances article + article {
      padding-top: 18px;
      border-top: 1px solid var(--line);
    }
    .switch + dl {
      padding-top: 10px;
    }
    .switch + dl div:first-child {
      border-top: none;
    }
    .history {
      height: 80px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    i,
    .zero,
    button {
      transition:
        height 460ms var(--ease-brand),
        bottom 460ms var(--ease-brand),
        opacity 240ms,
        background-color 240ms,
        color 240ms;
    }
  }

  .finances[data-design='galeria'] .best {border:0;padding:0;grid-column:1/-1;}
  .finances[data-design='galeria'] {gap:clamp(18px,2.6cqi,40px) 0;}
  @container business (width>=815px){
    .finances[data-design='galeria']{grid-template-columns:repeat(3,minmax(0,1fr));}
    .finances.no-tax[data-design='galeria']{grid-template-columns:repeat(2,minmax(0,1fr));}
    .finances[data-design='galeria'] article:nth-child(3):not(.best){border-left:1px solid var(--line);padding-left:clamp(14px,1.75cqi,32px);}
    .finances[data-design='galeria'] article:nth-last-child(2){padding-right:0;}
  }
  @container business (width>=560px) and (width<815px) {
    .finances[data-design='galeria'] article:nth-child(3) {grid-column:1/-1;}
  }
  .finances[data-design='pulso'] {gap:12px;}
  .finances[data-design='pulso'] article {padding:clamp(18px,2cqi,38px);border:0;border-radius:var(--radius-card);background:var(--color-bg-2);}
  .finances[data-design='pulso'] article:first-child {background:linear-gradient(125deg,color-mix(in srgb,var(--color-red-soft) 10%,var(--color-bg-2)),var(--color-bg-2));}
  .finances[data-design='pulso'] .history button:not(.loss) i{background:linear-gradient(180deg,var(--color-red-soft),color-mix(in srgb,var(--color-red-soft) 18%,transparent));border-radius:3px 3px 0 0;}
  .finances[data-design='pulso'] .portion {height:6px;mask-image:none;border-radius:100px;overflow:hidden;}
  @container business (width>=815px){
    .finances[data-design='pulso'] {grid-template-columns:repeat(2,minmax(0,1fr));}
    .finances[data-design='pulso'] .history {height:125px;}
    .finances[data-design='pulso'] .history i{width:75%;max-width:60px;}
    .finances[data-design='pulso'] strong{font-size:clamp(25px,3.8cqi,54px);font-weight:570;letter-spacing:-.04em;}
    .finances[data-design='pulso'] .switch{margin-top:22px;}
    .finances[data-design='pulso'] dl div{padding:14px 0;}
    .finances[data-design='pulso'] dl dt,.finances[data-design='pulso'] p{font-size:14px;}
    .finances[data-design='pulso'] dl dd{font-size:17px;}
    .finances[data-design='pulso'] .portion{margin-top:30px;}
    .finances[data-design='pulso'].no-tax article:last-child {grid-column:1/-1;}
  }
  .finances[data-design='panorama'] strong{font-size:clamp(30px,2.9cqi,50px);font-weight:600;}
  .finances[data-design='panorama'] .portion {background:var(--color-border-strong);mask-image:repeating-linear-gradient(110deg,#000 0 4px,transparent 4px 7px);}
  .finances[data-design='panorama'] .portion span{background:var(--color-red-soft);}
  .finances[data-design='cockpit'] .history button:not(.loss) i {background:var(--color-red-soft);mask-image:repeating-linear-gradient(0deg,#000 0 5px,transparent 5px 7px);}
</style>
