<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { FileText, ArrowUpRight } from 'lucide-svelte';
  import type { SubmitFunction } from '@sveltejs/kit';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import type { SaleDetailResponse } from '$lib/server/sales';

  let { sale }: { sale: SaleDetailResponse } = $props();
  let open = $state(false),
    busy = $state(false),
    problem = $state('');
  let numberField: HTMLInputElement, container: HTMLDivElement;
  async function toggle(next: boolean) {
    open = next;
    problem = '';
    await tick();
    if (open) numberField.focus({ preventScroll: true });
    else container.querySelector<HTMLElement>('a,button')?.focus({ preventScroll: true });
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
  <Panel>
    <PanelHeader icon={FileText} title="Fatura da venda" />
    <div class="invoice">
      {#if sale.invoice?.officialNumber}
        <a
          class="document"
          href={crmPath('/vendas/' + sale.id + '/fatura')}
          target="_blank"
          rel="noreferrer"
        >
          <span><small>Número oficial</small><strong>{sale.invoice.officialNumber}</strong></span>
          <span>Abrir PDF <ArrowUpRight size={15} /></span>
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
            <Button size="sm" variant="outline" onclick={() => toggle(true)}>Associar fatura</Button
            >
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
                placeholder="FT 2026/123"
              /></label
            >
            <label
              >Ficheiro PDF<input
                type="file"
                name="pdf"
                accept="application/pdf,.pdf"
                required
              /></label
            >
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
  </Panel>
</div>

<style>
  .invoice {
    padding: 16px 20px;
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
    border-radius: 4px;
  }
  .document > span:last-child {
    font-size: 14px;
  }
  form {
    padding-top: 14px;
    display: grid;
    gap: 12px;
  }
  label {
    display: grid;
    gap: 5px;
    font-size: 14px;
  }
  input {
    min-width: 0;
    width: 100%;
    padding: 8px 10px;
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: 6px;
  }
  form .row {
    justify-content: flex-start;
  }
  p {
    color: var(--color-danger);
  }
</style>
