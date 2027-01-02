<script lang="ts">
  import { ArrowRight, ChevronDown } from 'lucide-svelte';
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
  {@const sales = '/vendas' + report.query + '&vista=acompanhamento'}
  <section class="receipts" aria-label="Recebimentos das vendas do período">
    <header>
      <div>
        <h2>Recebimentos</h2>
        <p>Vendas de {report.label}</p>
      </div>
      <a href={crmPath(sales)}>Ver vendas <ArrowRight size={16} aria-hidden="true" /></a>
    </header>
    <div class="ledger" class:extended={!!ledger.unreviewed || !!ledger.credits} aria-live="polite">
      <div class="cash">
        <span>Total recebido</span>
        <strong class:long={chartMoney(ledger.received).length > 13}
          ><Amount value={chartMoney(ledger.received)} /></strong
        >
      </div>
      <a class="due" href={crmPath(sales + '&balance=DUE')}>
        <span>Por receber <ArrowRight size={15} aria-hidden="true" /></span>
        {#if ledger.unreviewed === report.current.count && ledger.unreviewed > 0}
          <b>Por apurar</b>
        {:else}
          <strong class:long={chartMoney(ledger.due).length > 13}
            ><Amount value={chartMoney(ledger.due)} /></strong
          >
        {/if}
      </a>
      {#if ledger.unreviewed}
        <a class="review" href={crmPath(sales + '&balance=UNVERIFIED')}>
          <span
            >{ledger.unreviewed === 1
              ? '1 venda por conferir'
              : ledger.unreviewed + ' vendas por conferir'}
            <ArrowRight size={15} aria-hidden="true" /></span
          >
          {#if ledger.unreviewedValue != null}<small
              >Preço de venda · <b>{chartMoney(ledger.unreviewedValue)}</b></small
            >{/if}
          <small>Saldo por apurar. Só as vendas conferidas contam para o total por receber.</small>
        </a>
      {:else if ledger.share !== null}
        <div class="ratio">
          <span>{display} dos pagamentos</span>
          <div class="track" data-draw aria-hidden="true">
            <div style:transform={'scaleX(' + ledger.share + ')'}></div>
          </div>
        </div>
      {:else if !ledger.credits}
        <span>{report.current.count ? 'Sem montantes a receber' : 'Sem vendas neste período'}</span>
      {/if}
      {#if ledger.credits}
        <a class="credit" href={crmPath(sales + '&balance=CREDIT')}
          >Crédito a rever <b>{chartMoney(ledger.credits)}</b><ArrowRight
            size={15}
            aria-hidden="true"
          /></a
        >
      {/if}
    </div>
    <footer>
      <div>
        {#if ledger.tradeIns}<p>
            Retomas nas vendas conferidas · <b>{chartMoney(ledger.tradeIns)}</b>
          </p>{/if}
        <p>Pagamentos registados nestas vendas, independentemente da data de entrada.</p>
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
      {/if}
    </footer>
    {#if rows.length > 1}
      <div class="history-list" id={listId} inert={!expanded}>
        <div>
          <div class="column-labels" aria-hidden="true">
            <span>Mês</span><span>Recebido</span><span>Por receber</span>
          </div>
          {#each rows as row (row.key)}
            {@const totals = row.totals}
            {#if totals}
              <a href={crmPath('/vendas' + bucketQuery(row.key) + '&vista=acompanhamento')}>
                <b>{row.title}</b>
                <span><span class="sr-only">Recebido </span>{chartMoney(totals.received)}</span>
                {#if totals.unreviewed}
                  <small>Por conferir</small>
                {:else if totals.credits}
                  <small>Com crédito</small>
                {:else if totals.share !== null}
                  <span class="mini-track" aria-hidden="true"
                    ><i style:--paid={totals.share}></i></span
                  >
                {:else}<small>Sem saldo</small>{/if}
                <span
                  ><span class="sr-only">Por receber </span>{totals.unreviewed && !totals.due
                    ? 'Por apurar'
                    : chartMoney(totals.due)}</span
                >
                <ArrowRight size={14} aria-hidden="true" />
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
    container: ledger/inline-size;
    min-width: 0;
    color: var(--color-text-muted);
    font: 530 13px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  header,
  footer,
  header > div,
  a,
  button,
  .ledger span {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  header,
  footer {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  header > div {
    flex-wrap: wrap;
    gap: 3px 14px;
    align-items: baseline;
  }
  h2 {
    color: var(--color-text);
    font: 730 var(--dash-title, 19px)/1.3 var(--font-display);
    letter-spacing: -0.02em;
  }
  a,
  button {
    min-height: 44px;
    color: var(--color-text);
    font-weight: 655;
    border-radius: 12px;
  }
  a:global([data-crm-press]),
  button:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  .receipts :global(svg) {
    flex: none;
  }
  .ledger {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 1.3fr);
    column-gap: clamp(10px, 2.4cqi, 26px);
    align-items: center;
    padding-block: 8px;
  }
  .ledger > div,
  .ledger > a:not(.credit) {
    padding: 6px 0;
    display: grid;
    align-content: center;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .ledger span {
    font-weight: 590;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .ledger strong,
  .ledger .due > b {
    color: var(--color-text);
    font: 635 clamp(18px, 3cqi, 29px)/1.28 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .ledger strong.long {
    font-size: clamp(16px, 2.5cqi, 24px);
  }
  .ledger .review {
    padding-left: clamp(12px, 1.9cqi, 23px) !important;
    border-inline-start: 1px solid var(--dash-line);
    border-radius: 0 12px 12px 0;
  }
  .ledger .review span,
  .credit {
    color: var(--color-warning);
    font-weight: 660;
  }
  small,
  footer p {
    font-size: 12px;
    line-height: 1.55;
    color: var(--color-text-muted);
    font-weight: 525;
  }
  b {
    white-space: nowrap;
    color: var(--color-text);
    font-weight: 665;
  }
  .credit {
    grid-column: 1/-1;
    width: fit-content;
    flex-wrap: wrap;
    column-gap: 12px;
  }
  .ratio {
    gap: 10px !important;
  }
  .track,
  .mini-track {
    width: 100%;
    height: 6px;
    overflow: hidden;
    border-radius: 12px;
    background: var(--color-border);
  }
  .track > div,
  .mini-track i {
    height: 100%;
    width: 100%;
    display: block;
    background: var(--action-edge);
    transform-origin: left center;
    border-radius: inherit;
  }
  .mini-track i {
    transform: scaleX(var(--paid));
  }
  footer {
    border-top: 1px solid var(--dash-line);
    padding-block: 8px 0;
    gap: 4px 15px;
  }
  footer > div {
    flex: 1 1 270px;
    min-width: 0;
  }
  .disclosure {
    font-size: 13px;
    gap: 6px;
    padding: 0 11px;
    background: var(--color-bg-3);
  }
  .disclosure[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .history-list {
    display: grid;
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .history-list[inert] {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .history-list > div {
    min-height: 0;
    overflow: hidden;
    padding-inline: 3px;
    margin-inline: -3px;
  }
  .column-labels,
  .history-list a {
    display: grid;
    gap: 10px;
    grid-template-columns: 1fr 1.15fr 1fr 1.15fr 18px;
    font-size: 13px;
    text-align: right;
    align-items: center;
    padding: 5px 7px;
  }
  .column-labels {
    padding-top: 18px;
    font-size: 12px;
  }
  .column-labels span:last-child {
    grid-column: 4;
  }
  .history-list a {
    border-block-start: 1px solid var(--dash-line);
    border-radius: 5px;
    font-weight: 555;
  }
  .history-list a:focus-visible {
    outline-offset: -2px;
  }
  .history-list a > span {
    white-space: nowrap;
  }
  .history-list a small {
    text-align: center;
  }
  .column-labels span:first-child,
  .history-list b {
    text-align: left;
  }
  @media (hover: hover) and (pointer: fine) {
    a:hover,
    .ledger a:hover span {
      color: var(--brand-text);
    }
    .history-list a:hover,
    .disclosure:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .history-list {
      transition:
        grid-template-rows 0.3s var(--ease-brand),
        opacity 0.2s ease;
    }
    .disclosure :global(svg) {
      transition: rotate 0.24s var(--ease-brand);
    }
    .track > div {
      transition: transform 0.35s var(--ease-brand);
    }
    a,
    button {
      transition:
        background 0.16s ease,
        color 0.16s ease;
    }
  }
  @container ledger (width < 790px) {
    .ledger {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .ledger strong,
    .ledger .due > b {
      font-size: clamp(17px, 4.7cqi, 25px);
    }
    .ledger > :nth-child(n + 3) {
      grid-column: 1/-1;
    }
    .ledger .review {
      border-left: none;
      padding: 10px 0 5px !important;
      border-radius: 10px;
      gap: 2px !important;
    }
    .ratio {
      margin-top: 8px;
    }
  }
  @container ledger (width < 620px) {
    header > div {
      display: block;
    }
    .ledger span {
      font-size: 12px;
    }
    .column-labels,
    .history-list a {
      grid-template-columns: 0.94fr 1fr 1fr 15px;
      gap: 6px;
      padding-inline: 0;
      font-size: 12px;
    }
    .column-labels span:last-child {
      grid-column: 3;
    }
    .history-list a small {
      grid-area: 2/1/3/4;
      text-align: left;
    }
    .mini-track {
      display: none;
    }
    .ledger:has(strong.long) {
      grid-template-columns: 1fr;
    }
  }
  @container ledger (width < 448px) {
    header > div {
      flex: 1 1 130px;
    }
    .ledger {
      align-items: start;
    }

    .ledger .due span {
      gap: 3px;
    }
    .history-list a {
      grid-template-columns: 1fr 1fr 16px;
      grid-template-rows: auto auto;
      gap: 4px 10px;
      padding-block: 10px;
    }
    .history-list a > span {
      text-align: left;
    }
    .history-list b {
      grid-column: 1/2;
    }
    .history-list a small {
      grid-area: 1/2/2/3;
    }
    .history-list a :global(svg) {
      grid-area: 1/3/3/4;
    }
    .history-list a > span:last-of-type {
      grid-area: 2/2/3/3;
    }
    .history-list a > span:nth-child(2) {
      grid-area: 2/1/3/2;
    }
    .history-list a .sr-only {
      position: static;
      width: auto;
      height: auto;
      display: block;
      clip-path: none;
      clip: auto;
      margin: 0;
      color: var(--color-text-muted);
      font-size: 11px;
    }
    .column-labels {
      display: none;
    }
  }
  @container ledger (width < 277px) {
    .ledger {
      grid-template-columns: 1fr;
    }
    .ledger strong,
    .ledger .due > b {
      font-size: 21px;
    }
  }
</style>
