<script lang="ts">
  import { brand as dealership } from '$lib/brand/config';
  import { page } from '$app/state';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import { RefreshCw } from 'lucide-svelte';

  const denied = $derived(page.status === 403);
</script>

<svelte:head><title>Definições de pedidos · {dealership.name}</title></svelte:head>
<section aria-labelledby="access-issue">
  <h2 id="access-issue">Definições de pedidos</h2>
  <p role="alert">
    {#if denied}A gestão de pedidos está reservada à administração.
    {:else if page.status === 401}A sua sessão expirou.
    {:else}Não foi possível carregar as definições comerciais.{/if}
  </p>
  <div>
    {#if page.status >= 500}
      <Button variant="outline" href={page.url.pathname + page.url.search + page.url.hash} reload
        ><RefreshCw size={15} aria-hidden="true" />Tentar novamente</Button
      >
    {:else if page.status === 401}<ErrorRecovery status={page.status} />{/if}
    <Button variant="ghost" href={crmPath('/definicoes')}>Preferências e perfil</Button>
  </div>
</section>

<style>
  section {
    display: grid;
    gap: 14px;
    padding-block: 12px;
  }
  h2 {
    font: 750 22px/1.2 var(--font-display);
  }
  p {
    color: var(--color-text-muted);
    font: 500 14px/1.5 var(--font-sans);
  }
  div {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
</style>
