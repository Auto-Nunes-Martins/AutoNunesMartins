<script lang="ts">
  import { Receipt } from 'lucide-svelte';
  import { formatEUR } from '$lib/utils/format';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';

  interface Props {
    hasOffer?:boolean;
    purchasePrice: string;
    salePrice: string | null;
    expensesTotal: string;
    expensesVat?: string;
    figures: { margin: string; vatAmount: string; commission: string; realProfit: string } | null;
    sale: { vatAmount: string; commission: string; realProfit: string } | null;
  }

  let {
    hasOffer=false,
    purchasePrice,
    salePrice,
    expensesTotal,
    expensesVat,
    figures,
    sale,
  }: Props = $props();

  // If a Sale row exists, the persisted VAT / commission / profit on it is
  // canonical. Otherwise we project off the PVP entered on the Vehicle
  // (commission unknown → 0).
  const effective = $derived(
    sale
      ? {
          vatAmount: sale.vatAmount,
          commission: sale.commission,
          realProfit: sale.realProfit,
        }
      : figures,
  );

  const profitNum = $derived(effective ? Number(effective.realProfit) : null);
  const isLoss = $derived(profitNum !== null && profitNum < 0);
  const hasCommission = $derived(effective ? Number(effective.commission) > 0 : false);
</script>

<section
  class:loss={isLoss}
  class:known={!!effective}
  class="profit-card overflow-hidden border bg-[var(--color-bg-1)]"
  style="border-radius: var(--radius-card); border-color: {isLoss
    ? 'color-mix(in oklab, var(--color-red) 40%, transparent)'
    : 'var(--color-border)'};"
>
  <PanelHeader icon={Receipt} title="Margem e IVA" meta={sale ? 'Venda registada' : hasOffer?'Projeção ao preço base':'Projeção'} />

  <div class="profit-summary">
    <div>
      <div class="crm-field-caption mb-1.5">
        Compra
      </div>
      <div class="num-value">
        {formatEUR(purchasePrice)}
      </div>
    </div>
    <div>
      <div class="crm-field-caption mb-1.5">
        {expensesVat == null ? 'Custo das despesas' : 'Despesas sem IVA'}
      </div>
      <div class="num-value">
        {formatEUR(Number(expensesTotal) - Number(expensesVat ?? 0))}
      </div>
    </div>
    <div>
      <div class="crm-field-caption mb-1.5">
        {hasOffer?"Preço base":"Venda"}
      </div>
      <div class="num-value">
        {salePrice ? formatEUR(salePrice) : '—'}
      </div>
    </div>
    <div>
      <div class="crm-field-caption mb-1.5">
        Margem
      </div>
      <div class="num-value">
        {figures ? formatEUR(figures.margin) : '—'}
      </div>
    </div>
  </div>

  <div class="profit-results">
    <div>
      <div class="crm-field-caption">IVA da viatura</div>
      <div class="num-value">{effective ? formatEUR(effective.vatAmount) : '—'}</div>
    </div>
    {#if hasCommission && effective}
      <div>
        <div class="crm-field-caption">Comissão líquida</div>
        <div class="num-value">+ {formatEUR(effective.commission)}</div>
      </div>
    {/if}
    <div class="result">
      <div class="crm-field-caption">{sale ? 'Resultado da venda' : 'Resultado estimado'}</div>
      <div class="num-value">{effective ? formatEUR(effective.realProfit) : '—'}</div>
    </div>
  </div>
</section>

<style>
  .profit-card { container-type: inline-size; border:0; }
  .profit-summary, .profit-results {
    display: grid;
    gap: 18px;
    padding: var(--record-pad, 20px);
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .profit-summary > div, .profit-results > div { min-width: 0; overflow-wrap: anywhere; }
  .profit-summary .num-value { text-wrap: balance; font-size: 19px; line-height: 1.3; }
  .profit-results {
    align-items: center;
    grid-template-columns: repeat(auto-fit, minmax(min(215px, 100%), 1fr));
    background: var(--color-control, var(--color-bg-0));
    border-top: 1px solid var(--color-border);
  }
  .profit-results > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
  .profit-results .num-value { font-size: 18px; }
  .profit-results .result { justify-content: flex-end; }
  .result .crm-field-caption { font-size: 14px; font-weight: 600; color: var(--color-text); }
  .result .num-value { font-size: 27px; letter-spacing: -.025em; line-height: 1.2; }
  .known .result .num-value { color: var(--color-success); }
  .loss .result .num-value { color: var(--color-danger); }
  @container (width < 790px) {
    .profit-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .profit-summary .num-value { font-size: 17px; }
    .profit-results { grid-template-columns: 1fr; gap: 8px; }
    .profit-results > div, .profit-results .result { justify-content: space-between; }
    .result { border-top: 1px solid var(--color-border); padding-top: 14px; margin-top: 6px; }
    .profit-results .num-value { font-size: 16px; }
    .result .num-value { font-size: 23px; }
  }
</style>
