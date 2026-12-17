<script lang="ts">
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { ChevronDown, ArrowUpRight } from 'lucide-svelte';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { formatEUR } from '$lib/utils/format';
  import { crmPath } from '$lib/paths';
  import type { PageData, ActionData } from './$types';

  let { sale, form }: { sale: PageData['sale']; form?: ActionData } = $props();
  const origin = $derived(sale.vehicle.sourceTradeIn?.sale);
  const hasCommission = $derived(Number(sale.commission ?? 0) !== 0);
  const incomplete = $derived(
    sale.expensesVatUnknown || (hasCommission && sale.commissionGross == null),
  );
  const motion = $derived({ duration: prefersReducedMotion.current ? 0 : 210 });
  const loss = $derived(Number(sale.realProfit) < 0);
  const title = $derived(
    Number(sale.realProfit) === 0 || sale.realProfit == null
      ? 'Resultado estimado'
      : loss
        ? 'Prejuízo estimado'
        : 'Lucro estimado',
  );
  const figure = $derived(formatEUR(sale.realProfit));
  function line(value: string | null | undefined, subtract = false) {
    if (value == null || !Number(value)) return formatEUR(value);
    return (Number(value) < 0 !== subtract ? '− ' : '+ ') + formatEUR(Math.abs(Number(value)));
  }
  let vatDetails = $state(false);
  let commission = $state(false);
  let saving = $state(false);
  let commissionButton = $state<HTMLButtonElement>();
  let editor = $state<HTMLFormElement>();
  let problem = $state('');
  let saved = $state(false);

  async function edit(next: boolean) {
    if (saving) return;
    commission = next;
    problem = '';
    if (next) saved = false;
    await tick();
    if (next)
      focusSaleControl(editor?.querySelector<HTMLElement>('input:not([type=hidden])'), editor);
    else focusSaleControl(commissionButton);
  }
</script>

<section class="outcome" aria-labelledby="outcome-title">
  <div class="explanation">
    <h2 id="outcome-title">{title}</h2>
    <strong class:negative={loss} class:long={figure.length > 12}>{figure}</strong>
    <p>
      O resultado compara a venda e os custos do negócio, mesmo quando ainda há pagamentos em falta.
    </p>
    {#if incomplete}
      <p class="attention">
        Faltam dados de IVA. Confirme a comissão e as despesas. Valores não identificados ficam fora
        do apuramento por período.
      </p>
    {/if}
    {#if !sale.cancelledAt}
      <button
        class="toggle commission"
        type="button"
        bind:this={commissionButton}
        disabled={saving}
        aria-expanded={commission}
        onclick={() => edit(!commission)}
      >
        <span
          >{commission ? 'Fechar' : hasCommission ? 'Editar' : 'Indicar'} comissão<span
            class="sr-only"
          >
            de financiamento</span
          ></span
        >
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {#if commission}
        <div transition:slide={motion} inert={!commission}>
          <form
            method="POST"
            action="?/commission"
            bind:this={editor}
            use:enhance={({ cancel }) => {
              if (saving) {
                cancel();
                return;
              }
              saving = true;
              problem = '';
              return async ({ result, update }) => {
                try {
                  if (result.type === 'success') {
                    await update({ reset: false });
                    saving = false;
                    await edit(false);
                    saved = true;
                  } else if (result.type === 'redirect') await update();
                  else
                    problem = String(
                      (result.type === 'failure' &&
                        (result.data?.commissionError || result.data?.error)) ||
                        'Não foi possível guardar a comissão. Tente novamente.',
                    );
                } finally {
                  saving = false;
                }
              };
            }}
          >
            <label
              >Comissão bruta com IVA
              <NumericInput
                name="commission"
                unit="€"
                min={0}
                max={9999999999.99}
                value={form && 'commissionInput' in form
                  ? String(form.commissionInput ?? '')
                  : (sale.commissionGross ?? '')}
                aria-describedby="commission-help"
                aria-invalid={problem ? 'true' : undefined}
              />
            </label>
            {#if sale.commissionGross == null}<input
                type="hidden"
                name="legacyNet"
                value={sale.commission}
              />{/if}
            <input type="hidden" name="gross" value="true" />
            <p id="commission-help">
              Indique o valor bruto com IVA a 23%. Só o líquido entra no resultado. Introduza 0 para
              retirar a comissão.
              {#if sale.commissionGross == null}Deixe em branco para preservar a comissão líquida
                anterior. Confirme o bruto pelo documento.{/if}
            </p>
            {#if problem}<p role="alert">{problem}</p>{/if}
            <div class="actions">
              <Button type="submit" size="sm" loading={saving}>Guardar comissão</Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving}
                onclick={() => edit(false)}>Cancelar</Button
              >
            </div>
          </form>
        </div>
      {/if}
      {#if saved}<p role="status">Comissão guardada.</p>{/if}
    {/if}
  </div>
  <div class="calculation">
    <h3>Como se chega a este valor</h3>
    <dl class="statement">
      <div>
        <dt>Preço de venda</dt>
        <dd>{formatEUR(sale.salePrice)}</dd>
      </div>
      <div>
        <dt>Compra da viatura</dt>
        <dd>{line(sale.vehicle.purchasePrice, true)}</dd>
      </div>
      <div>
        <dt>Despesas sem IVA dedutível</dt>
        <dd>{line(sale.expensesCost, true)}</dd>
      </div>
      <div>
        <dt>IVA da viatura</dt>
        <dd>{line(sale.vatAmount, true)}</dd>
      </div>
      <div>
        <dt>Comissão líquida</dt>
        <dd>{line(sale.commission)}</dd>
      </div>
      <div class="total">
        <dt>Resultado estimado</dt>
        <dd class:negative={loss}>{figure}</dd>
      </div>
    </dl>
    <p>Exclui gastos gerais e imposto sobre o rendimento.</p>
    <button
      class="toggle tax"
      type="button"
      aria-expanded={vatDetails}
      onclick={() => (vatDetails = !vatDetails)}
    >
      Detalhe do IVA <ChevronDown size={16} aria-hidden="true" />
    </button>
    {#if vatDetails}
      <div class="tax-breakdown" transition:slide={motion} inert={!vatDetails}>
        <dl>
          <div>
            <dt>Viatura · a entregar</dt>
            <dd>{formatEUR(sale.vatAmount)}</dd>
          </div>
          <div>
            <dt>Comissão · a entregar</dt>
            <dd>
              {sale.commissionVat == null && hasCommission
                ? 'Por identificar (comissão histórica líquida)'
                : formatEUR(sale.commissionVat ?? 0)}
            </dd>
          </div>
          <div>
            <dt>Despesas · a deduzir</dt>
            <dd>{formatEUR(sale.expensesVat)}</dd>
          </div>
          <div>
            <dt>
              {Number(sale.vatBalance) < 0 ? 'Crédito estimado' : 'Saldo estimado a entregar'}
            </dt>
            <dd>
              {sale.vatBalance == null
                ? 'Por apurar'
                : formatEUR(Math.abs(Number(sale.vatBalance)))}
            </dd>
          </div>
        </dl>
        <p>
          O CRM calcula o IVA da viatura como {sale.buyerType === 'COMERCIANTE'
            ? 'zero para comerciante'
            : '23/123 da diferença entre venda e compra'}. A comissão bruta inclui 23% de IVA. O CRM
          deduz o IVA identificado nas despesas.
        </p>
      </div>
    {/if}
  </div>
  {#if origin && !sale.cancelledAt && !origin.cancelledAt}
    {@const total = Number(origin.realProfit) + Number(sale.realProfit)}
    <div class="cycle">
      <h3>Resultado estimado com a venda original</h3>
      <a href={crmPath('/vendas/' + origin.id)}
        >Venda original · {origin.vehicle.brand}
        {origin.vehicle.model} · {origin.customer.name}
        <ArrowUpRight size={14} aria-hidden="true" /></a
      >
      <dl>
        <div>
          <dt>Venda original</dt>
          <dd>{formatEUR(origin.realProfit)}</dd>
        </div>
        <div>
          <dt>Revenda da retoma</dt>
          <dd>{formatEUR(sale.realProfit)}</dd>
        </div>
        <div>
          <dt>Total do ciclo</dt>
          <dd class:negative={total < 0}>{formatEUR(total.toFixed(2))}</dd>
        </div>
      </dl>
    </div>
  {/if}
</section>

<style>
  .outcome {
    display: grid;
    grid-template-columns: minmax(310px, 1fr) minmax(0, 1.55fr);
    gap: clamp(24px, 4cqi, 64px);
    align-items: start;
  }
  .explanation {
    background: var(--color-bg-1);
    padding: clamp(20px, 2.4cqi, 34px);
    border-radius: var(--radius-card);
    container: profit/inline-size;
  }
  .explanation h2 {
    color: var(--muted);
    font: 560 16px/1.35 var(--font-sans);
    letter-spacing: normal;
  }
  strong {
    display: block;
    margin: 6px 0 16px;
    font: 715 clamp(30px, 12.4cqi, 52px)/1.16 var(--font-display);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  strong.long {
    font-size: min(9.25cqi, 38px);
  }
  h3 {
    margin: 0 0 9px;
    font: 680 21px/1.28 var(--font-display);
  }
  p,
  dl,
  .toggle,
  a {
    color: var(--muted);
    font: 450 15px/1.5 var(--font-sans);
  }
  p + p,
  .attention {
    margin-top: 12px;
  }
  .attention {
    color: var(--color-warning);
  }
  .negative,
  [role='alert'] {
    color: var(--color-danger);
  }
  [role='status'] {
    color: var(--color-success);
  }
  .actions,
  .toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .toggle,
  a {
    color: var(--color-text);
    cursor: pointer;
    min-height: 44px;
    font-weight: 575;
  }
  .toggle :global(svg) {
    color: var(--muted);
    flex: none;
  }
  .toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .commission {
    border-top: var(--rule);
    padding-top: 12px;
    margin: 18px 0 -4px;
    justify-content: space-between;
    width: 100%;
  }
  .calculation {
    min-width: 0;
  }
  .calculation > p {
    font-size: 14px;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    margin: 0 0 12px;
  }
  dl > div {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 14px;
    align-items: baseline;
    justify-content: space-between;
    padding-block: 10px;
    border-bottom: var(--rule);
  }
  dd {
    margin: 0 0 0 auto;
    white-space: nowrap;
    color: var(--color-text);
    font-weight: 585;
    font-variant-numeric: tabular-nums;
  }
  .statement .total {
    color: var(--color-text);
    font-size: 17px;
    font-weight: 625;
    border-bottom: 0;
    padding: 16px 0 0;
  }
  .total dd {
    font-weight: 675;
  }
  .tax {
    font-size: 14px;
  }
  .tax-breakdown,
  .cycle {
    margin-top: 4px;
    padding-block: 10px;
  }
  .tax-breakdown p,
  .tax-breakdown dl {
    font-size: 14px;
  }
  .tax-breakdown dd {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .cycle {
    grid-column: 1/-1;
    border-top: var(--rule);
    padding-top: 22px;
  }
  .cycle a {
    display: block;
    width: fit-content;
    padding: 6px 0;
  }
  a :global(svg) {
    display: inline;
  }
  form,
  label {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  form {
    padding: 14px 0 0;
  }
  form p,
  label {
    font-size: 14px;
  }
  label {
    font-weight: 550;
  }
  label :global(input) {
    width: 100%;
    min-width: 0;
    height: 44px;
    background: var(--color-bg-0);
    border: var(--rule);
    border-radius: var(--radius-btn);
    padding-inline: 12px;
    font-size: 16px;
  }
  @media (hover: hover) and (pointer: fine) {
    .toggle:enabled:hover,
    a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .toggle:enabled:hover :global(svg) {
      color: var(--color-text);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .toggle :global(svg) {
      transition:
        transform 180ms var(--ease),
        color 140ms var(--ease);
    }
  }
  @container sale (max-width:740px) {
    .outcome {
      grid-template-columns: minmax(0, 1fr);
    }
    .explanation {
      padding: 18px;
    }
    .actions :global(.crm-action) {
      min-height: 44px;
    }
    .statement {
      font-size: 14px;
    }
    .statement .total {
      font-size: 16px;
    }
  }
</style>
