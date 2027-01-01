<script lang="ts">
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import { ChevronDown } from 'lucide-svelte';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import { formatDate } from '$lib/utils/format';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import DocumentTaskCard from '$lib/components/sale/DocumentTaskCard.svelte';
  import type { PageData, ActionData } from './$types';

  let {
    sale,
    form,
    mayEditCar,
  }: { sale: PageData['sale']; form?: ActionData; mayEditCar: boolean } = $props();
  let editing = $state(false);
  let busy = $state(false);
  let problem = $state('');
  let saved = $state(false);
  let toggle = $state<HTMLButtonElement>();
  let editor = $state<HTMLFormElement>();
  const labels = {
    PENDING: 'Entrega pendente',
    SCHEDULED: 'Entrega agendada',
    DELIVERED: 'Entregue',
  };
  const motion = $derived({ duration: prefersReducedMotion.current ? 0 : 210, easing: cubicOut });

  async function change(open: boolean) {
    if (busy) return;
    editing = open;
    problem = '';
    if (open) saved = false;
    await tick();
    if (open) focusSaleControl(editor?.querySelector<HTMLElement>('select'), editor);
    else focusSaleControl(toggle);
  }
</script>

<section class="follow-up" aria-label="Acompanhamento da venda">
  <h2>Acompanhamento</h2>
  <div class="delivery" id="entrega" tabindex="-1" style="scroll-margin-top:100px">
    <div class="heading">
      <div class="current">
        <StatusBadge
          status={sale.deliveryStatus}
          appearance="dot"
          label={labels[sale.deliveryStatus]}
        />
        {#if sale.deliveryDate}<time datetime={sale.deliveryDate.slice(0, 10)}
            >{formatDate(sale.deliveryDate)}</time
          >{/if}
      </div>
      <button
        bind:this={toggle}
        type="button"
        class="adjust"
        aria-expanded={editing}
        disabled={busy}
        onclick={() => change(!editing)}
        >Alterar entrega <ChevronDown size={16} aria-hidden="true" /></button
      >
    </div>
    {#if editing}
      <div transition:slide={motion} inert={!editing}>
        <form
          bind:this={editor}
          method="POST"
          action="?/delivery"
          use:enhance={({ cancel }) => {
            if (busy) {
              cancel();
              return;
            }
            busy = true;
            problem = '';
            return async ({ result, update }) => {
              try {
                await update({ reset: false });
                if (result.type === 'success') {
                  busy = false;
                  await change(false);
                  saved = true;
                } else if (result.type === 'failure') {
                  problem = String(result.data?.error || 'Não foi possível atualizar a entrega. Tente novamente.');
                }
              } finally {
                busy = false;
              }
            };
          }}
        >
          <div class="fields">
            <label
              >Estado
              <select name="deliveryStatus" value={sale.deliveryStatus}>
                <option value="PENDING">Pendente</option>
                <option value="SCHEDULED">Agendada</option>
                <option value="DELIVERED">Entregue</option>
              </select>
            </label>
            <label
              >Data de entrega<DateInput
                name="deliveryDate"
                value={sale.deliveryDate?.slice(0, 10) ?? ''}
              /></label
            >
          </div>
          {#if problem}<p role="alert">{problem}</p>{/if}
          <div class="actions">
            <Button type="submit" size="sm" loading={busy}>Atualizar entrega</Button>
            <Button variant="ghost" size="sm" disabled={busy} onclick={() => change(false)}
              >Cancelar</Button
            >
          </div>
        </form>
      </div>
    {/if}
    {#if saved}<p role="status">Entrega atualizada.</p>{/if}
  </div>
  {#if sale.documents?.length || sale.documentTaskCreated}
    {#key sale.id + (sale.deliveryDate ?? '')}
      <DocumentTaskCard
        documents={sale.documents}
        vehicleId={sale.vehicle.id}
        {mayEditCar}
        deliveryDate={sale.deliveryDate}
        taskId={sale.documentTaskId}
        created={sale.documentTaskCreated}
        error={form && 'documentTaskError' in form ? form.documentTaskError : undefined}
      />
    {/key}
  {/if}
</section>

<style>
  .follow-up {min-width:0}
  .follow-up h2{margin-bottom:14px}
  .delivery{min-width:0}
  .actions :global(.crm-action){max-width:100%;white-space:normal;height:auto;min-height:38px;line-height:1.3;padding-block:6px}
  .heading,.current,.adjust,.actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .heading {align-items:center;justify-content:space-between;gap:3px 8px}
  .current {flex-direction:column;align-items:start;gap:3px;min-height:44px}
  time{font-weight:625;font-size:16px}
  .adjust {min-height:36px;font-size:13px;font-weight:550;color:var(--muted);cursor:pointer;box-shadow:none}
  .adjust :global(svg){transition:transform 190ms var(--ease);color:var(--muted)}
  .adjust[aria-expanded=true] :global(svg){transform:rotate(180deg)}
    .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(182px, 100%), 1fr));
    gap: 10px;
  }
  form {
    padding: 8px 0;
  }
  label {
    display: grid;
    min-width: 0;
    gap: 6px;
    color: var(--muted);
    font-size: 13px;
  }
  label :global(input.date-entry),
  select {
    min-width: 0;
    width: 100%;
    height: 44px;
    padding-inline: 12px;
    border: var(--rule);
    border-radius: var(--radius-btn);
    color: var(--color-text);
    background-color: var(--color-bg-1);
    font-size: 14px;
  }
  p,
  .actions {
    margin-top: 10px;
  }
  [role='alert'] {
    color: var(--color-danger);
  }
  [role='status'] {
    color: var(--color-success);
    font-size: 13px;
  }
  @media (hover: hover) {
    .adjust:hover,
    .adjust:hover :global(svg) {
      color: var(--color-text);
      box-shadow: none;
    }
  }
  @container sale (max-width:740px) {
    .follow-up h2{margin-bottom:10px}
    .adjust{min-height:44px}
  }
  @media (pointer:coarse){
    .adjust,.actions :global(.crm-action){min-height:44px}
    label :global(input.date-entry),select{font-size:16px}
  }
  @media(prefers-reduced-motion:reduce){.adjust :global(svg){transition:none}}
</style>
