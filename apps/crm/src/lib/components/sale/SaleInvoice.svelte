<script lang="ts">
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { ArrowUpRight } from 'lucide-svelte';
  import type { SubmitFunction } from '@sveltejs/kit';
  import Button from '$lib/components/common/Button.svelte';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import { crmPath } from '$lib/paths';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import type { SaleDetailResponse } from '$lib/server/sales';

  let { sale }: { sale: SaleDetailResponse } = $props();
  let open = $state(false),
    busy = $state(false),
    problem = $state('');
  let numberField = $state<HTMLInputElement>();
  let pdfName = $state('');
  let fileField = $state<HTMLInputElement>();
  let container: HTMLDivElement;
  async function toggle(next: boolean) {
    open = next;
    problem = '';
    await tick();
    if (open) {
      pdfName = fileField?.files?.[0]?.name ?? '';
      focusSaleControl(numberField, numberField?.form);
    } else focusSaleControl(container?.querySelector<HTMLElement>('a,button'));
  }
  const submit: SubmitFunction = ({ cancel }) => {
    if (busy) {
      cancel();
      return;
    }
    busy = true;
    problem = '';
    return async ({ result, update }) => {
      try {
        if (result.type === 'success') {
          await update({ reset: false });
          await toggle(false);
        } else if (result.type === 'redirect') await update();
        else
          problem = String(
            (result.type === 'failure' && (result.data?.accountError || result.data?.error)) ||
              'Não foi possível confirmar a associação da fatura.',
          );
      } finally {
        busy = false;
      }
    };
  };
</script>

<div bind:this={container}>
  <h2 id="ficheiros" tabindex="-1">Fatura da venda</h2>
  <div class="invoice">
    {#if sale.invoice?.officialNumber}
      <a
        class="document"
        href={crmPath('/vendas/' + sale.id + '/fatura')}
        target="_blank"
        rel="noreferrer"
      >
        <span><small>Número oficial</small><strong>{sale.invoice.officialNumber}</strong></span>
        <span>Abrir PDF <ArrowUpRight size={15} aria-hidden="true" /></span>
      </a>
    {:else}
      <div class="row">
        <small
          >{sale.invoice?.status === 'VERIFY'
            ? 'A confirmar emissão com o serviço de faturação.'
            : sale.cancelledAt
              ? 'Sem fatura associada.'
              : 'Sem fatura associada. Emissão automática por configurar.'}</small
        >
        {#if !sale.cancelledAt && sale.invoice?.status !== 'VERIFY' && !open}
          <Button size="sm" variant="outline" onclick={() => toggle(true)}>Associar fatura</Button>
        {/if}
      </div>
      {#if open}
        <form
          method="POST"
          action="?/invoice"
          enctype="multipart/form-data"
          use:enhance={submit}
          transition:slide={{ duration: $reducedMotion ? 0 : 240 }}
        >
          <label
            >Número oficial<input
              bind:this={numberField}
              name="number"
              maxlength="80"
              required
              placeholder="Número indicado na fatura"
            /></label
          >
          <label>
            Ficheiro PDF (até 4 MB)
            <span class="choose">
              <input
                bind:this={fileField}
                type="file"
                name="pdf"
                aria-label={pdfName
                  ? 'Trocar PDF da fatura (até 4 MB)'
                  : 'Escolher PDF da fatura (até 4 MB)'}
                accept="application/pdf,.pdf"
                required
                onchange={(event) => (pdfName = event.currentTarget.files?.[0]?.name ?? '')}
              />
              <span aria-hidden="true">{pdfName ? 'Trocar PDF' : 'Escolher PDF'}</span>
              {#if pdfName}<span class="filename" aria-hidden="true">{pdfName}</span>{/if}
            </span>
          </label>
          {#if problem}<p role="alert">{problem}</p>{/if}
          <div class="row">
            <Button size="sm" type="submit" loading={busy}>Guardar fatura</Button>
            <Button size="sm" variant="ghost" disabled={busy} onclick={() => toggle(false)}
              >Cancelar</Button
            >
          </div>
        </form>
      {/if}
    {/if}
  </div>
</div>

<style>
  h2 {
    display: flex;
    align-items: center;
    width: fit-content;
    min-height: 44px;
    margin-bottom: 8px;
    border-radius: 6px;
  }
  h2:focus-visible {
    outline: 2px solid var(--action-edge);
    outline-offset: 3px;
  }
  .invoice {
    border-top: 1px solid var(--color-border);
    padding-top: 12px;
  }
  .row,
  .document,
  .document > span:last-child {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .row,
  .document {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  small {
    display: block;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  strong {
    overflow-wrap: anywhere;
  }
  .document {
    color: var(--color-text);
    min-height: 44px;
    border-radius: var(--crm-field-radius);
  }
  form {
    padding-top: 14px;
    display: grid;
    gap: 12px;
  }
  label {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
    font-size: 14px;
  }
  input {
    min-height: 44px;
    min-width: 0;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--crm-field-radius);
    background-color: var(--color-control);
  }
  .choose {
    position: relative;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    min-height: 44px;
    padding: 9px 12px;
    gap: 4px 12px;
    border-radius: var(--crm-field-radius);
    background-color: var(--color-control);
    border: 1px solid var(--color-border);
    font-weight: 700;
    color: var(--brand-text);
  }
  .choose input {
    position: absolute;
    inset: 0;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .choose input::file-selector-button {
    cursor: pointer;
  }
  .choose:focus-within {
    outline: 2px solid var(--action-edge);
    outline-offset: 3px;
  }
  .choose:active {
    background-color: var(--color-bg-3);
  }
  @media (hover: hover) {
    .choose:hover {
      border-color: var(--action-edge);
    }
  }
  .filename {
    min-width: 0;
    color: var(--color-text);
    overflow-wrap: anywhere;
    font-weight: 500;
  }
  @media (pointer: coarse) {
    input {
      font-size: 16px;
    }
  }
  @media (hover: hover) {
    .document:hover {
      color: var(--brand-text);
    }
  }
  .document > span:last-child {
    font-size: 14px;
    color: var(--brand-text);
    font-weight: 700;
    white-space: nowrap;
  }
  .document > span {
    min-width: 0;
  }
  form .row {
    justify-content: flex-start;
  }
  p {
    color: var(--color-danger);
  }
</style>
