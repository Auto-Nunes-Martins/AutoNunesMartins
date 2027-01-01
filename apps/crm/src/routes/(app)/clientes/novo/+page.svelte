<script lang="ts">
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import CustomerForm from '$lib/components/customer/CustomerForm.svelte';
</script>

<svelte:head>
  <title>Novo Cliente · Auto Nunes Martins</title>
</svelte:head>

<section class="crm-form-page pt-8 pb-12 space-y-6">
  <div>
    <PageTitle text="Novo" accent=" Cliente" size="lg" />
    <p
      class="mt-2 text-[13px] text-[var(--color-text-muted)]"
    >
      <span class="text-[var(--color-red)]">●</span>
      Registar novo contacto
    </p>
  </div>

  <Panel>
    <div class="p-3 sm:p-6">
      <CustomerForm submitLabel="Registar Cliente" />
    </div>
  </Panel>
</section>
