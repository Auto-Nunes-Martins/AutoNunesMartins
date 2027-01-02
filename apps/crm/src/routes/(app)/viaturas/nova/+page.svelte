<script lang="ts">
  import { brand } from '$lib/brand/config';
  import NewVehicleDraftForm from '$lib/components/vehicle/NewVehicleDraftForm.svelte';
  import VehicleCreationWizard from '$lib/components/vehicle/VehicleCreationWizard.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{data.vehicle ? 'Preparar a ficha' : 'Nova viatura'} · {brand.name}</title>
</svelte:head>

<section class="crm-form-page registration crm-entry">
  {#if !data.vehicle}
    <header>
      <h1>Nova viatura</h1>
      {#if data.access.editCatalog}<span>Passo 1 de 2</span>{/if}
      <p>
        {data.access.editCatalog
          ? 'O rascunho fica fora do stock. A seguir, podes juntar fotografias e escolher os canais.'
          : 'Estes dados permitem adicionar a viatura ao stock.'}
      </p>
    </header>
  {/if}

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
      />
    {/if}
  {/key}
</section>

<style>
  .registration {
    padding-block: 26px 48px;
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 6px 16px;
    flex-wrap: wrap;
  }
  h1 {
    font: 740 clamp(29px, 3vw, 39px)/1.2 var(--font-display);
    letter-spacing: -0.022em;
  }
  header p {
    width: 100%;
    max-width: 68ch;
    font: 505 14px/1.46 var(--font-sans);
    color: var(--color-text-muted);
  }
  header span {
    flex: none;
    padding: 6px 11px;
    background: var(--brand-faint);
    border-radius: 24px;
    color: var(--brand-text);
    font: 650 13px/1.3 var(--font-sans);
  }
  @media (max-width: 350px) {
    header {
      column-gap: 5px;
    }
    h1 {
      font-size: 26px;
    }
    header span {
      font-size: 12px;
      padding: 5px 8px;
    }
  }
  @media (max-width: 767px) {
    .registration {
      padding-block-start: 13px;
    }
    header {
      justify-content: space-between;
    }
  }
</style>
