<script lang="ts">
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { formatEUR } from '$lib/utils/format';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import InfoTip from '../common/InfoTip.svelte';
  import VatSummary from './VatSummary.svelte';
  import type { Performance } from './performance';
  let { report, data }: { report: Performance; data: DashboardPayload } = $props();
  const totals = $derived(report.current);
  const pct = new Intl.NumberFormat('pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const expensesShare = $derived(
    totals.profit > 0 ? (totals.expenses / totals.profit) * 100 : null,
  );
  const positive = $derived(Math.max(0, ...report.series.map((r) => r.result)));
  const negative = $derived(Math.max(0, ...report.series.map((r) => -r.result)));
  const span = $derived(positive + negative || 1);
  let hover = $state<string>();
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
  const point = $derived(report.series.find((row) => row.key === hover));
</script>

<div class="finances" class:no-tax={!data.fiscalVat}>
  <article>
    <header>
      <h3>Resultado após despesas</h3>
      <InfoTip
        label="Cálculo do resultado"
        text="Lucro das vendas menos despesas operacionais do período. O lucro já inclui os custos das viaturas e as comissões líquidas."
        note="Exclui reembolsos por regularizar."
      />
    </header>
    <strong class:loss={totals.result < 0}
      ><Amount value={formatEUR(totals.result)} subtle /></strong
    >
    {#if positive || negative}
      <div class="history" role="group" aria-label="Resultado por {report.daily ? 'dia' : 'mês'}">
        {#each report.series as row, index}
          <button
            tabindex={index === Math.min(cursor, report.series.length - 1) ? 0 : -1}
            onkeydown={(e) => traverse(e, index)}
            aria-label={row.title + ' · ' + formatEUR(row.result)}
            class:loss={row.result < 0}
            class:lit={point?.key === row.key}
            onpointerenter={() => (hover = row.key)}
            onpointerleave={() => (hover = undefined)}
            onfocus={() => {
              cursor = index;
              hover = row.key;
            }}
            onblur={() => (hover = undefined)}
            onclick={() => (hover = row.key)}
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
  <article>
    <header>
      <h3>Rentabilidade</h3>
      <InfoTip
        label="Margem das vendas"
        text="Lucro das vendas dividido pela faturação. As despesas operacionais são descontadas apenas no resultado."
      />
    </header>
    <strong
      ><Amount
        value={totals.margin == null ? '—' : pct.format(totals.margin) + '%'}
        subtle
      /></strong
    >
    <p>Margem das vendas</p>
    <dl>
      <div>
        <dt>Preço médio</dt>
        <dd>{formatEUR(totals.ticket)}</dd>
      </div>
      <div>
        <dt>Lucro por viatura</dt>
        <dd>{formatEUR(totals.unitProfit)}</dd>
      </div>
      <div>
        <dt>Comissões líquidas</dt>
        <dd>{formatEUR(totals.commission)}</dd>
      </div>
    </dl>
    {#if expensesShare !== null}
      <p class="costs">
        As despesas representam <b>{pct.format(expensesShare)}%</b> do lucro das vendas.
      </p>
    {/if}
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
</div>

<style>
  .finances {
    --figure: clamp(24px, 2.4cqi, 34px);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--dash-gap);
    --inset: clamp(16px, 1.9cqi, 26px);
  }
  article {
    min-width: 0;
    background: linear-gradient(145deg, var(--color-bg-2), transparent 65%), var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    padding: var(--inset);
    display: flex;
    flex-direction: column;
  }
  article:first-child {
    background: linear-gradient(135deg, var(--color-bg-3), transparent 76%), var(--color-bg-1);
  }
  header,
  dl div,
  .hint {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: space-between;
  }
  h3 {
    font: 620 15px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  strong {
    font: 720 var(--figure)/1.2 var(--font-sans);
    letter-spacing: -0.04em;
    margin-top: 12px;
    overflow-wrap: anywhere;
  }
  p,
  dt,
  .hint {
    color: var(--color-text-muted);
    font: 500 13px/1.5 var(--font-sans);
  }
  p {
    margin: 5px 0 0;
  }
  .costs {
    font-size: 12px;
    margin-top: 14px;
  }
  b {
    color: var(--color-text);
  }
  dl {
    margin-top: auto;
    padding-top: 16px;
  }
  dl div {
    border-top: 1px solid var(--color-border);
    flex-wrap: wrap;
    padding: 12px 0;
    gap: 3px 8px;
  }
  dl div:last-child {
    padding-bottom: 0;
  }
  dd {
    font: 620 14px/1.35 var(--font-sans);
    overflow-wrap: anywhere;
  }
  .history {
    position: relative;
    display: flex;
    align-items: stretch;
    height: 72px;
    margin-top: 24px;
    color: var(--color-text);
  }
  .quiet {
    display: grid;
    place-items: center;
    min-height: 98px;
    margin-top: 24px;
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
    border-radius: 4px;
  }
  i {
    position: absolute;
    width: min(64%, 32px);
    left: 50%;
    translate: -50% 0;
    background: currentColor;
    border-radius: 3px;
    opacity: 0.7;
  }
  .lit {
    background: var(--color-interaction-hover);
  }
  .lit i {
    opacity: 1;
  }
  .loss {
    color: var(--color-red-soft);
  }
  .hint {
    font-size: 12px;
    min-height: 20px;
    margin-top: 6px;
  }
  .no-tax {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @container business (width < 1010px) {
    .finances {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    article:nth-child(3) {
      grid-column: 1/-1;
    }
  }
  @container business (width < 670px) {
    .finances {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    i,
    .zero,
    button {
      transition:
        height 350ms var(--ease-brand),
        bottom 350ms var(--ease-brand),
        opacity 160ms,
        background-color 160ms;
    }
  }
</style>
