<script lang="ts">
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { MessageSquare, Pencil } from 'lucide-svelte';
  import { saleOriginLabels, type SaleOrigin } from '@anm/types/sale';
  import Button from '$lib/components/common/Button.svelte';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import { crmPath } from '$lib/paths';
  import type { SaleDetailResponse } from '$lib/server/sales';
  import SaleOpportunityPicker from './SaleOpportunityPicker.svelte';

  let { sale, error }: { sale: SaleDetailResponse; error?: string } = $props();
  let editing = $state<{ origin: SaleOrigin; opportunityId: string | null } | null>(null);
  let saving = $state(false);
  let failed = $state(false);
  let trigger = $state<HTMLButtonElement>();
  let editor = $state<HTMLFormElement>();
  async function toggle(open: boolean) {
    editing = open ? { origin: sale.origin, opportunityId: sale.opportunity?.id ?? null } : null;
    failed = false;
    await tick();
    if (open) focusSaleControl(editor?.querySelector('select'),editor);
    else focusSaleControl(trigger);
  }
</script>

<div class="origin">
  <div class="origin-heading">
    <div>
      <span class="crm-field-caption">Origem do negócio</span>
      <strong>{saleOriginLabels[sale.origin] ?? saleOriginLabels.UNKNOWN}</strong>
    </div>
    {#if !sale.cancelledAt && !editing}
      <button
        type="button"
        class="edit"
        bind:this={trigger}
        disabled={saving}
        onclick={() => toggle(true)}
        aria-label="Editar origem e conversa da venda"
      >
        <Pencil size={14} aria-hidden="true" /> Editar
      </button>
    {/if}
  </div>
  {#if sale.opportunity}
    <a
      class="source-link"
      href={crmPath('/oportunidades?id=' + encodeURIComponent(sale.opportunity.id))}
    >
      <MessageSquare size={15} aria-hidden="true" />
      {sale.opportunity.subject || 'Abrir conversa'}
    </a>
  {/if}
  {#if editing}
    <form
      method="POST"
      action="?/attribution"
      transition:slide={{duration:prefersReducedMotion.current?0:200}}
      bind:this={editor}
      use:enhance={() => {
        saving = true;
        failed = false;
        return async ({ result, update }) => {
          try {
            await update({ reset: false });
            if (result.type === 'success') await toggle(false);
            else if (result.type === 'failure') failed = true;
          } finally {
            saving = false;
          }
        };
      }}
    >
      <input type="hidden" name="expectedOrigin" value={editing.origin} />
      <input type="hidden" name="expectedOpportunityId" value={editing.opportunityId ?? ''} />
      <SaleOpportunityPicker
        saleId={sale.id}
        vehicleId={sale.vehicle.id}
        customerId={sale.customerId}
        origin={null}
        preferredCustomerId=""
        currentOrigin={editing.origin}
        alreadyLinked={!!editing.opportunityId}
        disabled={saving}
      />
      {#if failed}<p role="alert">{error ?? 'Não foi possível guardar a origem.'}</p>{/if}
      <div class="actions">
        <Button type="submit" disabled={saving}>{saving ? 'A guardar…' : 'Guardar'}</Button>
        <Button type="button" variant="ghost" disabled={saving} onclick={() => toggle(false)}
          >Cancelar</Button
        >
      </div>
    </form>
  {/if}
</div>

<style>
  .origin {
    border-top: 1px solid var(--color-border);
    padding-top: 14px;
  }
  .origin-heading,
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .origin-heading {
    justify-content: space-between;
  }
  strong {
    display: block;
    font-size: 15px;
    color: var(--color-text);
  }
  .edit,
  .source-link {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 36px;
    border-radius: var(--radius-btn);
    box-shadow:none;
    font-size: 13px;
  }
  .edit {
    padding-inline: 10px;
    color: var(--color-text-muted);
  }
  .edit:hover,.source-link:hover {color:var(--color-red);box-shadow:none;}
  @media(pointer:coarse){.edit,.source-link{min-height:44px;}}
  .source-link {
    overflow-wrap: anywhere;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .actions,
  form {
    margin-top: 12px;
  }
  p {
    color: var(--color-danger);
    font-size: 13px;
  }
</style>
