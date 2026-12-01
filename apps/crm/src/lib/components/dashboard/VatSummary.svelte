<script lang="ts">
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { formatEUR } from '$lib/utils/format';
  import { Receipt } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  let {
    data,
    monthKeys,
  }: { data: NonNullable<DashboardPayload['fiscalVat']>; monthKeys: string[] } = $props();
  let period = $state('year');
  const year = $derived(monthKeys.at(-1)?.slice(0, 4) ?? '');
  const rows = $derived(
    data.months.filter(
      (r) =>
        period === 'all' || (period === 'year' ? r.month.startsWith(year) : r.month === period),
    ),
  );
  const payable = $derived(rows.reduce((n, r) => n + Math.round(Number(r.payable) * 100), 0) / 100);
  const deductible = $derived(
    rows.reduce((n, r) => n + Math.round(Number(r.deductible) * 100), 0) / 100,
  );
  const balance = $derived(Math.round((payable - deductible) * 100) / 100);
</script>

<Panel>
  <PanelHeader icon={Receipt} title="IVA estimado por período" wrapTitle />
  <div class="vat-content">
    <label class="vat-period crm-field-caption"
      >Período <select
        bind:value={period}
        class="bg-[var(--color-bg-2)] border border-[var(--color-border)] p-2 rounded-sm"
        ><option value="year">Ano atual</option><option value="all">Últimos 12 meses</option
        >{#each monthKeys as month}<option value={month}>{month}</option>{/each}</select
      ></label
    >
  <dl class="vat-figures">
    <div>
      <dt class="crm-field-caption">IVA a pagar (vendas + comissões)</dt>
      <dd class="num-value">{formatEUR(payable)}</dd>
    </div>
    <div>
      <dt class="crm-field-caption">IVA a deduzir (despesas)</dt>
      <dd class="num-value">{formatEUR(deductible)}</dd>
    </div>
    <div>
      <dt class="crm-field-caption">{balance < 0 ? 'Crédito estimado' : 'Saldo estimado a entregar'}</dt>
      <dd class="num-value vat-balance">{formatEUR(Math.abs(balance))}</dd>
    </div>
  </dl>
  <p class="text-[12px] text-[var(--color-text-muted)]">
    Vendas e comissões pela data da venda. Despesas pela data da fatura, incluindo viaturas em
    stock.
  </p>
  {#if data.pendingDocuments}<p class="text-[12px] text-[var(--color-warning)]">
      {data.pendingDocuments} registos com informação fiscal por confirmar no histórico global. Os componentes
      não documentados estão excluídos; este resumo é incompleto.
    </p>{/if}
  </div>
</Panel>

<style>
  .vat-content {
    display: grid;
    gap: 16px;
    padding: 18px 20px;
  }
  .vat-period { width: min(185px, 100%); }
  .vat-figures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr));
    gap: 10px 16px;
  }
  .vat-figures > div { min-width: 0; }
  .vat-figures dd {
    margin-top: 3px;
    font-size: 22px;
    overflow-wrap: anywhere;
  }
  .vat-balance { color: var(--color-info); }
</style>
