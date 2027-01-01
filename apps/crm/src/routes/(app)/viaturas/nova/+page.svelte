<script lang="ts">
  import NewVehicleDraftForm from '$lib/components/vehicle/NewVehicleDraftForm.svelte';
  import VehicleCreationWizard from '$lib/components/vehicle/VehicleCreationWizard.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>Nova Viatura · Auto Nunes Martins</title>
</svelte:head>

<section class="crm-form-page pt-8 pb-12 space-y-6">
  <header>
    <h1>{data.vehicle ? 'Preparar a ficha' : 'Nova viatura'}</h1>
    <p>
      {data.vehicle
        ? 'Confirme os dados e decida onde publicar.'
        : data.access.editCatalog
          ? 'Guarde os dados iniciais. Pode completar a ficha mais tarde.'
          : 'Preencha os dados para adicionar a viatura ao stock.'}
    </p>
  </header>

  {#key data.draftOwner}
    {#if data.vehicle}
      {#key data.vehicle.id}<VehicleCreationWizard
          vehicle={data.vehicle}
          photos={data.signedPhotos}
          intendedStatus={data.intendedStatus}
          draftOwner={data.draftOwner}
        />{/key}
    {:else}
      <NewVehicleDraftForm
        submitLabel={data.access.editCatalog ? 'Criar rascunho' : 'Adicionar viatura'}
        draftOwner={data.draftOwner}
      >
        {#snippet steps()}
          {#if data.access.editCatalog}<ol
              class="creation-steps"
              aria-label="Etapas da criação de viatura"
            >
              <li aria-current={!data.vehicle ? 'step' : undefined}>
                <span>1</span>
                <div>
                  <strong>Rascunho</strong>
                </div>
              </li>
              <li aria-current={data.vehicle ? 'step' : undefined}>
                <span>2</span>
                <div>
                  <strong>Ficha e publicação</strong>
                </div>
              </li>
            </ol>{/if}
        {/snippet}
        {#snippet footerNote()}
          <p class="text-sm text-[var(--color-text-muted)]">
            {#if data.access.editCatalog}Ao continuar, é criado um rascunho fora do stock
              definitivo. No passo seguinte pode adicionar fotografias e escolher onde publicar.{:else}A
              viatura será adicionada ao stock do stand.{/if}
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
  h1 {
    font: 750 clamp(28px, 3vw, 42px)/1.07 var(--font-display);
    letter-spacing: -0.03em;
  }
  header p {
    font-size: 14px;
    color: var(--color-text-muted);
    margin-top: 7px;
    line-height: 1.45;
  }
  @media (max-width: 767px) {
    .crm-form-page {
      padding-top: 16px;
    }
    .creation-steps li {
      min-height: 42px;
      padding-block: 4px;
    }
  }
</style>
