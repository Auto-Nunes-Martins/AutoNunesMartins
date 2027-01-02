<script lang="ts">
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import { crmPath } from '$lib/paths';
  import { untrack } from 'svelte';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, markFormSaved } from '$lib/forms/formFeedback';
  import { toast } from 'svelte-sonner';
  import { ArrowRightLeft, Calculator, Tag } from 'lucide-svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const v = $derived(data.vehicle);
  const expenses = $derived(Number(v.expensesTotal) - Number(v.expensesVat ?? 0));

  // Prefill the current vehicle description when one exists, including
  // descriptions inherited from trade-in notes, so staff can edit it
  // instead of starting from scratch.
  const recordedPrice = untrack(() => data.vehicle.salePrice ?? '');
  let salePriceInput = $state(recordedPrice);
  let descriptionInput = $state(untrack(() => data.vehicle.description ?? ''));
  let submitting = $state(false);

  // Projected margin shows staff the expected profit from this sale
  // at the entered publication price. Use the same formula as the
  // /vender flow, with only this price and no commission or buyerType.
  const projectedMargin = $derived.by(() => {
    const price = Number(salePriceInput);
    const purchase = Number(v.purchasePrice);
    if (!Number.isFinite(price) || price <= 0) return null;
    const margin = price - purchase - expenses;
    if (price - purchase <= 0) return { margin, vat: 0, profit: margin };
    const vat = Math.round((((price - purchase) * 23) / 123) * 100) / 100;
    return { margin, vat, profit: margin - vat };
  });
</script>

<svelte:head>
  <title>Entrada no stock · {v.brand} {v.model}</title>
</svelte:head>

<section class="finish-draft crm-entry">
  <header>
    <div>
      <span class="draft-state">Rascunho</span>
      <h1>Entrada no stock</h1>
    </div>
    <div class="identity">
      <strong>{v.brand} {v.model}</strong>
      {#if v.licensePlate}<VehiclePlate plate={v.licensePlate} />
      {:else if v.vin}<span class="id">VIN {v.vin}</span>{/if}
    </div>
    <p>Esta opção exige preço e descrição. A viatura fica disponível apenas no CRM.</p>
    {#if data.access?.createVehicle && data.access.editCatalog}
      <a href={crmPath('/viaturas/nova?viatura=' + v.id)}
        >Preparar a ficha com fotografias e canais</a
      >
    {/if}
  </header>

  <!-- Origem (banner laranja) — recorda ao vendedor de onde veio o carro. -->
  {#if v.sourceTradeIn}
    {@const o = v.sourceTradeIn}
    <div
      class="flex items-center gap-3 p-3 pl-4 border bg-[color-mix(in_oklab,var(--color-warning)_6%,transparent)]"
      style="border-radius: var(--radius-btn); border-color: color-mix(in oklab, var(--color-warning) 30%, transparent);"
    >
      <span
        class="inline-flex items-center justify-center h-8 w-8 rounded-full"
        style="background: color-mix(in oklab, var(--color-warning) 18%, transparent);"
      >
        <ArrowRightLeft class="h-4 w-4" style="color: var(--color-warning);" />
      </span>
      <div class="flex-1 min-w-0 text-[13px]">
        <span class="font-display font-semibold">Entrada por retoma</span>
        <span class="text-[var(--color-text-muted)]">
          · custo de aquisição {formatEUR(o.allowanceValue)} · de
          {o.sale.customer.name}
        </span>
      </div>
    </div>
  {/if}

  <form
    method="POST"
    action="?/publish"
    use:formFeedback
    use:enhance={({ cancel, formElement }) => {
      if (submitting) return cancel();
      if (!salePriceInput || Number(salePriceInput) <= 0) {
        toast.error('Indica o preço de venda.');
        cancel();
        return;
      }
      if (!descriptionInput.trim()) {
        toast.error('A descrição é obrigatória para disponibilizar a viatura.');
        cancel();
        return;
      }
      submitting = true;
      return async ({ result, update }) => {
        try {
          if (result.type === 'redirect') {
            markFormSaved(formElement);
            toast.success('Viatura disponível para venda no stock.');
          } else if (result.type === 'failure') {
            toast.error(
              (result.data as { error?: string } | undefined)?.error ??
                'Não foi possível disponibilizar a viatura.',
            );
          }
          await update({ reset: false });
        } finally {
          submitting = false;
        }
      };
    }}
    class="draft-fields"
  >
    <!-- LEFT: publication fields -->
    <div>
      <Panel>
        <PanelHeader icon={Tag} title="Preço e descrição" wrapTitle level={2} />
        <div class="p-5 space-y-4">
          <label class="flex flex-col">
            <span class="crm-field-caption mb-1.5"> Preço de venda * </span>
            <NumericInput
              name="salePrice"
              unit="€"
              min={0}
              required
              bind:value={salePriceInput}
              aria-describedby={recordedPrice ? 'recorded-price' : undefined}
              placeholder="Indicar preço"
              class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
              style="border-radius: var(--radius-btn);"
            />
            {#if recordedPrice}<span class="saved-price" id="recorded-price"
                >No rascunho <strong>{formatEUR(recordedPrice)}</strong></span
              >{/if}
          </label>

          <label class="flex flex-col">
            <span class="crm-field-caption mb-1.5"> Descrição * </span>
            <textarea
              name="description"
              bind:value={descriptionInput}
              rows="5"
              required
              maxlength="2000"
              placeholder="Estado geral, equipamento, histórico, garantia…"
              class="px-3 py-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] transition-colors resize-y"
              style="border-radius: var(--radius-btn);"
            ></textarea>
            <span class="mt-1.5 text-xs text-[var(--color-text-muted)] leading-relaxed">
              {descriptionInput.length}/2000 caracteres
            </span>
          </label>
        </div>
      </Panel>
    </div>

    <!-- RIGHT: margin preview, using the /vender logic for information only -->
    <div>
      <Panel>
        <PanelHeader icon={Calculator} title="Resultado estimado" wrapTitle level={2} />
        <div class="estimate">
          <dl>
            <div>
              <dt>Preço de aquisição</dt>
              <dd>{formatEUR(v.purchasePrice)}</dd>
            </div>
            <div>
              <dt>Despesas sem IVA</dt>
              <dd>{formatEUR(expenses)}</dd>
            </div>
            {#if projectedMargin}
              <div>
                <dt>Margem</dt>
                <dd>{formatEUR(projectedMargin.margin.toFixed(2))}</dd>
              </div>
              <div>
                <dt>IVA estimado</dt>
                <dd>{formatEUR(projectedMargin.vat.toFixed(2))}</dd>
              </div>
            {/if}
          </dl>
          <div class="result" aria-live="polite">
            {#if projectedMargin}
              <span>Lucro projetado</span>
              <strong class:loss={projectedMargin.profit < 0}
                >{formatEUR(projectedMargin.profit.toFixed(2))}</strong
              >
              {#if projectedMargin.profit < 0}<p class="loss">
                  O preço fica abaixo do custo estimado.
                </p>{/if}
            {:else}
              Indica o preço de venda para calcular a margem.
            {/if}
          </div>
          <p>Simulação pelo regime da margem (23/123).</p>
        </div>
      </Panel>
    </div>

    <div class="draft-buttons">
      <Button variant="ghost" href={crmPath(`/viaturas/${v.id}`)}>Cancelar</Button>
      <Button
        variant="primary"
        type="submit"
        loading={submitting}
        disabled={submitting || !(Number(salePriceInput) > 0) || !descriptionInput.trim()}
      >
        Disponibilizar no stock
      </Button>
    </div>
  </form>
</section>

<style>
  .finish-draft {
    max-width: 980px;
    padding: clamp(10px, 2vw, 30px) 0 64px;
    margin: 0 auto;
    display: grid;
    gap: 14px;
    min-width: 0;
  }
  header {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 20px;
    align-items: end;
  }
  h1 {
    font: 740 clamp(25px, 4vw, 36px)/1.2 var(--font-display);
    letter-spacing: -0.03em;
  }
  .draft-state {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-warning);
    font: 655 13px/1.3 var(--font-sans);
    margin-bottom: 5px;
  }
  .draft-state::before {
    content: '';
    width: 7px;
    height: 7px;
    background: currentColor;
    border-radius: 50%;
  }
  .saved-price {
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex-wrap: wrap;
    font: 500 13px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  .saved-price strong {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    font-weight: 625;
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
    font-size: 15px;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .id {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  header > p,
  header > a {
    grid-column: 1/-1;
    font: 500 14px/1.55 var(--font-sans);
  }
  header > p {
    margin-top: 11px;
    color: var(--color-text-muted);
  }
  header > a {
    display: flex;
    align-items: center;
    min-height: 44px;
    width: fit-content;
    font-weight: 650;
    font-size: 13px;
    color: var(--brand-text);
  }
  header > a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  header > a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .draft-fields {
    display: grid;
    min-width: 0;
    gap: 18px;
    grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr);
  }
  .draft-fields > div {
    min-width: 0;
  }
  .draft-fields :global(.panel-surface) {
    border: 0;
    box-shadow: none;
    border-radius: 22px;
  }
  .draft-fields :global(.panel-header) {
    padding: 18px 20px 0;
    border: none;
    min-height: 0;
  }
  .draft-fields :global(.panel-heading-title) {
    font-size: 18px;
  }
  .draft-fields :global(.text-xs) {
    font-size: 13px;
  }
  .estimate {
    padding: 18px 20px;
    color: var(--color-text-muted);
    font: 530 14px/1.5 var(--font-sans);
  }
  dl {
    display: grid;
    gap: 13px;
  }
  dl > div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 3px 14px;
  }
  dd {
    margin-left: auto;
    font: 540 17px/1.35 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    white-space: nowrap;
  }
  .result {
    border-top: 1px solid var(--color-border);
    padding-top: 16px;
    margin-top: 18px;
    display: grid;
    gap: 6px;
  }
  .result strong {
    font: 600 clamp(22px, 6.6vw, 32px)/1.2 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    white-space: nowrap;
  }
  .result .loss {
    color: var(--color-danger);
  }
  .estimate > p {
    margin: 12px 0 0;
    font-size: 13px;
  }
  .draft-buttons {
    grid-column: 1/-1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
  }
  @media (max-width: 820px) {
    header,
    .draft-fields {
      grid-template-columns: minmax(0, 1fr);
    }
    .identity {
      margin-top: 11px;
    }
    .draft-fields {
      gap: 14px;
    }
    .finish-draft {
      max-width: 600px;
    }
  }
  @media (max-width: 370px) {
    .draft-buttons :global(button) {
      flex: 1 0 100%;
      min-height: 48px;
    }
    .draft-buttons :global(a) {
      flex: 1 0 100%;
    }
  }
</style>
