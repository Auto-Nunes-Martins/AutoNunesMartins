<script lang="ts">
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { formatEUR } from '$lib/utils/format';
  let {
    data,
    monthKeys,
    selectedMonths,
  }: { data: NonNullable<DashboardPayload['fiscalVat']>; monthKeys: string[]; selectedMonths?: string[] } = $props();
  let period = $state('year');
  const headingId = $props.id();
  const monthFormat = new Intl.DateTimeFormat('pt-PT', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  const year = $derived(monthKeys.at(-1)?.slice(0, 4) ?? '');
  const rows = $derived(
    data.months.filter(
      (r) =>
        selectedMonths ? selectedMonths.includes(r.month) : period === 'all' || (period === 'year' ? r.month.startsWith(year) : r.month === period),
    ),
  );
  const payable = $derived(rows.reduce((n, r) => n + Math.round(Number(r.payable) * 100), 0) / 100);
  const deductible = $derived(
    rows.reduce((n, r) => n + Math.round(Number(r.deductible) * 100), 0) / 100,
  );
  const balance = $derived(Math.round((payable - deductible) * 100) / 100);
</script>

<section class="vat-content" aria-labelledby={headingId}>
  <div class="vat-heading" class:linked={!!selectedMonths}>
    <h3 id={headingId}>IVA estimado por período</h3>
    {#if !selectedMonths}<select aria-label="Período do IVA" bind:value={period}>
      <option value="year">Ano atual</option>
      <option value="all">Últimos 12 meses</option>
      {#each monthKeys as month (month)}
        <option value={month}>{monthFormat.format(new Date(`${month}-01T00:00:00Z`))}</option>
      {/each}
    </select>{/if}
  </div>
  <dl class="vat-figures" aria-live="polite" aria-atomic="true">
    <div class="vat-total">
      <dt>{balance < 0 ? 'Crédito estimado' : 'Saldo estimado a entregar'}</dt>
      <dd>{formatEUR(Math.abs(balance))}</dd>
    </div>
    <div>
      <dt>IVA das vendas e comissões</dt>
      <dd>{formatEUR(payable)}</dd>
    </div>
    <div>
      <dt>IVA a deduzir nas despesas</dt>
      <dd>{formatEUR(deductible)}</dd>
    </div>
  </dl>
  <p class="vat-note">
    Vendas e comissões pela data da venda. Despesas pela data da fatura, incluindo viaturas em stock.
  </p>
  {#if data.pendingDocuments}
    <p class="vat-note vat-warning">
      {data.pendingDocuments} {data.pendingDocuments === 1 ? 'registo por confirmar' : 'registos por confirmar'} no histórico fiscal.
      A estimativa considera apenas os valores documentados.
    </p>
  {/if}
</section>

<style>
  .vat-content {
    container-type: inline-size;
    display: grid;
    align-content: start;
    gap: 12px;
    min-width: 0;
    padding: clamp(16px, 2vw, 26px);
  }
  .vat-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 185px);
    align-items: center;
    gap: 8px 12px;
  }
  h3 {
    margin: 0;
    font: 650 16px/1.35 var(--font-sans);
  }
  .vat-heading.linked { display:block; }
  .vat-heading select {
    min-height: 36px;
    min-width: 0;
    width: 100%;
    padding-inline-start: 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background-color: var(--color-bg-1);
    color: var(--color-text);
    font-size: 13px;
  }
  @container (width < 400px) {
    .vat-heading { grid-template-columns: minmax(0, 1fr); }
  }
  @media (pointer: coarse) {
    .vat-heading select { min-height: 44px; }
  }
  .vat-figures {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    margin: 0;
  }
  .vat-figures dt,
  .vat-note {
    color: var(--color-text-muted);
    font: 500 12px/1.5 var(--font-sans);
  }
  .vat-figures dd {
    margin: 3px 0 0;
    font: 650 16px/1.25 var(--font-sans);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .vat-total {
    grid-column: 1 / -1;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--color-border);
  }
  .vat-total dd {
    color: var(--color-text);
    font-size: clamp(25px, 3vw, 34px);
    letter-spacing: -0.035em;
  }
  .vat-note { margin: 0; }
  .vat-warning {
    padding-inline-start: 9px;
    border-inline-start: 2px solid var(--color-warning);
  }
</style>
