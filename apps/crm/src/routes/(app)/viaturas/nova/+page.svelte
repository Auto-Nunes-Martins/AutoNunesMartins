<script lang="ts">
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import NewVehicleDraftForm from '$lib/components/vehicle/NewVehicleDraftForm.svelte';
  import VehicleCreationWizard from '$lib/components/vehicle/VehicleCreationWizard.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>Nova Viatura · Auto Nunes Martins</title>
</svelte:head>

<section class="crm-form-page pt-8 pb-12 space-y-6">
  <div>
    <PageTitle text="Nova" accent=" Viatura" size="lg" />
    <p class="mt-2 text-[13px] text-[var(--color-text-muted)]">
      <span class="text-[var(--color-red)]">●</span>
      Adicionar entrada ao inventário
    </p>
  </div>

  {#key data.draftOwner}
    {#if data.vehicle}
      {#key data.vehicle.id}<VehicleCreationWizard
          vehicle={data.vehicle}
          photos={data.signedPhotos}
          intendedStatus={data.intendedStatus}
          draftOwner={data.draftOwner}
        />{/key}
    {:else}
      <NewVehicleDraftForm submitLabel={data.access.editCatalog ? "Continuar" : "Adicionar viatura"} draftOwner={data.draftOwner}>
        {#snippet steps()}
          {#if data.access.editCatalog}<ol class="creation-steps" aria-label="Etapas da criação de viatura">
            <li aria-current={!data.vehicle ? 'step' : undefined}>
              <span>1</span>
              <div>
                <strong>Dados da viatura</strong><small>Identificação, aquisição e valores</small>
              </div>
            </li>
            <li aria-current={data.vehicle ? 'step' : undefined}>
              <span>2</span>
              <div>
                <strong>Preparar a ficha</strong><small
                  >Prepare a apresentação e escolha se publica</small
                >
              </div>
            </li>
          </ol>{/if}
        {/snippet}
        {#snippet footerNote()}
          <p class="text-sm text-[var(--color-text-muted)]">
            {#if data.access.editCatalog}Ao continuar, é criado um rascunho fora do stock definitivo. No passo seguinte pode
            adicionar fotografias e escolher onde publicar.{:else}A viatura será adicionada ao stock do stand.{/if}
          </p>
        {/snippet}
      </NewVehicleDraftForm>
    {/if}
  {/key}
</section>

<style>
  .creation-steps {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    list-style: none;
    padding: 0;
  }
  .creation-steps li {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--color-text-muted);
    padding-block: 12px;
    border-bottom: 1px solid var(--color-border);
  }
  .creation-steps li > span {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    font-size: 12px;
  }
  .creation-steps strong {
    display: block;
    font-size: 13px;
    font-weight: 600;
  }
  .creation-steps small {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    line-height: 1.5;
  }
  .creation-steps [aria-current='step'] {
    color: var(--color-text);
    border-color: var(--color-red);
  }
  .creation-steps [aria-current='step'] > span {
    background: var(--color-red);
    color: white;
    border-color: var(--color-red);
  }
  @media (max-width: 480px) {
    .creation-steps {
      gap: 12px;
    }
    .creation-steps li {
      align-items: flex-start;
      gap: 8px;
    }
  }
</style>
