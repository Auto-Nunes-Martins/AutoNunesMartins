<script lang="ts">
  import { ArrowUpRight, ChevronDown } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import type { SalesChartData } from '$lib/server/dashboard';
  import { chartMoney, bucketQuery, type Performance } from './performance';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import { receiptsFor } from './receipts';

  let { report, chart }: { report: Performance; chart: SalesChartData } = $props();
  const listId = $props.id();
  let expanded = $state(false);
  const rows = $derived(
    report.months
      .map((key) => ({
        key,
        title: report.series.find((s) => s.key === key)?.title,
        totals: receiptsFor(chart, [key]),
      }))
      .reverse(),
  );
  const ledger = $derived(receiptsFor(chart, report.months));
  const pct = new Intl.NumberFormat('pt-PT', { style: 'percent', maximumFractionDigits: 1 });
  const display = $derived(
    ledger?.share == null
      ? ''
      : ledger.due && ledger.share >= 0.9995
        ? '>99,9%'
        : ledger.received && ledger.share < 0.0005
          ? '<0,1%'
          : pct.format(ledger.share),
  );
</script>

{#if ledger}
  <section class="receipts" aria-label="Recebimentos das vendas do período">
    <header>
      <h2>Recebimentos</h2>
      <span>Vendas de {report.label}</span>
      <a href={crmPath('/vendas' + report.query)}
        >Ver vendas <ArrowUpRight size={15} aria-hidden="true" /></a
      >
    </header>
    <div class="ledger" class:review={ledger.unreviewed > 0} aria-live="polite" aria-atomic="true">
      <div>
        <span>Já recebido</span>
        <strong><Amount value={chartMoney(ledger.received)} /></strong>
      </div>
      <div class="share">
        {#if ledger.unreviewed}
          <span
            >{ledger.unreviewed === 1
              ? '1 venda por conferir'
              : ledger.unreviewed + ' vendas por conferir'}</span
          >
          <small>O saldo em aberto inclui apenas vendas conferidas.</small>
        {:else if ledger.share !== null}
          <span>{display} recebido</span>
          <div class="track" data-draw aria-hidden="true">
            <div style:transform={'scaleX(' + ledger.share + ')'}></div>
          </div>
        {:else}
          <span
            >{report.current.count ? 'Sem montantes a receber' : 'Sem vendas neste período'}</span
          >
        {/if}
      </div>
      <div class="due">
        <span>Por receber{ledger.unreviewed ? ' · confirmado' : ''}</span>
        <strong><Amount value={chartMoney(ledger.due)} /></strong>
      </div>
    </div>
    {#if rows.length > 1}
      <button
        type="button"
        class="disclosure"
        aria-controls={listId}
        aria-expanded={expanded}
        onclick={() => (expanded = !expanded)}
      >
        Detalhe mensal <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div class="history-list" id={listId} inert={!expanded}>
        <div>
          <div class="column-labels" aria-hidden="true">
            <span>Mês</span><span>Recebido</span><span>Por receber</span>
          </div>
          {#each rows as row (row.key)}
            {@const totals = row.totals}
            {#if totals}
              <a href={crmPath('/vendas' + bucketQuery(row.key))}>
                <b>{row.title}</b>
                <span><span class="sr-only">Recebido </span>{chartMoney(totals.received)}</span>
                {#if totals.unreviewed}
                  <small>Por conferir</small>
                {:else if totals.share !== null}
                  <span class="mini-track" aria-hidden="true"
                    ><i style:--paid={totals.share}></i></span
                  >
                {:else}<small>Sem saldo</small>{/if}
                <span><span class="sr-only">Por receber </span>{chartMoney(totals.due)}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            {/if}
          {/each}
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .receipts {
    border-top: 1px solid var(--dash-line);
    padding-block: var(--dash-section-gap);
    min-width: 0;
    container: ledger / inline-size;
  }
  header,
  a {
    display: flex;
    align-items: center;
  }
  header {
    gap: 0 20px;
    flex-wrap: wrap;
    margin-bottom: clamp(16px, 1.8cqi, 30px);
  }
  h2 {
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  header span,
  a,
  .ledger span,
  small {
    font: 400 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  a {
    gap: 6px;
    min-height: 42px;
    margin-left: auto;
    font-weight: 500;
  }
  a:hover,
  a:focus-visible {
    color: var(--color-text);
  }
  .disclosure {
    box-shadow: none;
    border-radius: var(--radius-btn);
    padding-inline: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 38px;
    font: 500 13px/1.35 var(--font-sans);
    margin: 14px auto -6px;
    color: var(--color-text-muted);
  }
  .disclosure:is(:hover, :focus-visible, [aria-expanded='true']) {
    color: var(--color-text);
  }
  .disclosure:is(:hover, :focus-visible) {
    background-color: var(--color-interaction-hover);
  }
  .disclosure[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .history-list {
    display: grid;
    grid-template-rows: 1fr;
  }
  .history-list[inert] {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .history-list > div {
    min-height: 0;
    overflow: clip;
  }
  .column-labels,
  .history-list a {
    display: grid;
    grid-template-columns: minmax(74px, 0.8fr) 1fr 2.4fr 1fr 16px;
    gap: 14px;
    min-height: 46px;
    border-top: 1px solid var(--dash-line);
    font-variant-numeric: tabular-nums;
  }
  .column-labels {
    border: 0;
    align-items: end;
    min-height: 40px;
    padding-bottom: 8px;
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .column-labels span:last-child {
    grid-column: 4;
    text-align: right;
  }
  .history-list a:focus-visible {
    outline-offset: -2px;
  }
  .history-list a:is(:hover, :focus-visible) {
    background-color: var(--color-interaction-hover);
  }
  .history-list b {
    font-weight: 550;
    color: var(--color-text);
  }
  .history-list a > span:last-of-type {
    text-align: right;
  }
  .mini-track {
    height: 4px;
    background: var(--color-border);
  }
  .mini-track i {
    display: block;
    height: 100%;
    background: var(--color-text-muted);
    transform-origin: left;
    transform: scaleX(var(--paid));
  }
  [inert] .mini-track i {
    transform: scaleX(0);
  }
  .history-list small {
    text-align: center;
    margin: 0;
  }
  @container ledger (width < 620px) {
    .column-labels span:last-child {
      grid-column: 3;
    }
    .column-labels span:nth-child(2) {
      text-align: right;
    }
    .column-labels,
    .history-list a {
      font-size: 12px;
      grid-template-columns: 63px 1fr 1fr 14px;
      gap: 6px;
      padding-block: 10px;
      overflow-wrap: anywhere;
    }
    .history-list a > span {
      text-align: right;
    }
    .history-list a > :global(svg) {
      grid-area: 1/4;
    }
    .mini-track,
    .history-list small {
      grid-area: 2/1/3/-1;
    }
  }
  .ledger {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 2.4fr) minmax(0, 1.1fr);
    gap: var(--dash-gap);
    align-items: center;
  }
  .ledger > div {
    min-width: 0;
  }
  strong {
    display: block;
    font: 700 clamp(22px, 2.15cqi, 34px)/1.18 var(--font-display);
    margin-top: 5px;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .due {
    text-align: right;
  }
  .track {
    width: 100%;
    height: 8px;
    background: var(--color-border);
    margin-top: 14px;
    overflow: hidden;
  }
  .track div {
    width: 100%;
    height: 100%;
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-text) 76%, transparent),
      var(--color-text)
    );
    transform-origin: left;
  }
  .share {
    text-align: center;
  }
  .review .share span {
    color: var(--color-text);
  }
  small {
    display: block;
    margin-top: 3px;
  }
  @container dashboard (width >= 1050px) {
    .receipts {
      display: grid;
      grid-template-columns: minmax(185px, 0.7fr) minmax(0, 3fr) auto;
      gap: 0 24px;
      align-items: center;
    }
    header {
      display: grid;
      gap: 4px;
      margin: 0;
    }
    header a {
      margin: 0;
      min-height: 32px;
      justify-self: start;
    }
    .disclosure {
      margin: 0;
      background: var(--color-bg-2);
      color: var(--color-text);
    }
    .ledger {
      border-inline-start: 1px solid var(--dash-line);
      padding-inline-start: clamp(16px, 2.4cqi, 42px);
    }
    .history-list {
      grid-column: 1/-1;
    }
  }
  @container ledger (width < 790px) {
    .ledger {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px 12px;
      align-items: start;
    }
    .share {
      grid-row: 2;
      grid-column: 1/-1;
      text-align: left;
    }
    .track {
      margin-top: 6px;
    }
    strong {
      font-size: clamp(19px, 5.25cqi, 26px);
    }
    header span {
      order: 1;
      flex-basis: 100%;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .history-list {
      transition:
        grid-template-rows 480ms var(--ease-brand),
        opacity 330ms;
    }
    .disclosure,
    .disclosure :global(svg) {
      transition:
        background-color 260ms,
        rotate 360ms var(--ease-brand),
        color 250ms;
    }
    .mini-track i {
      transition: transform 550ms var(--ease-brand);
    }
    .track div {
      transition: transform 0.48s var(--ease-brand);
    }
    .track {
      animation: open-track 0.55s var(--ease-brand);
    }
    @keyframes open-track {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
    a,
    a :global(svg) {
      transition:
        color 0.24s,
        background-color 260ms,
        translate 0.32s var(--ease-brand);
    }
    a:is(:hover, :focus-visible) :global(svg) {
      translate: 2px -2px;
    }
  }
</style>
