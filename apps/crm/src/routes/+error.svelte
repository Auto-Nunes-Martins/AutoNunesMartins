<script lang="ts">
  import { brand as dealership } from '$lib/brand/config';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import { page } from '$app/stores';
  import Wordmark from '$lib/components/brand/Wordmark.svelte';
  import CrmBrandHead from '$lib/components/brand/CrmBrandHead.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';

  let retrying = $state(false);
  const status = $derived($page.status);
  const message = $derived($page.error?.message ?? 'Ocorreu um erro inesperado.');
</script>

<svelte:window onpageshow={() => (retrying = false)} />
<CrmBrandHead />

<svelte:head>
  <title>{status} · {dealership.name}</title>
</svelte:head>

<main class="min-h-screen flex items-center justify-center bg-[var(--color-bg-0)] p-8">
  <div class="max-w-md w-full text-center space-y-6">
    <div class="flex justify-center"><Wordmark size="md" /></div>
    <h1>
      {status === 401
        ? 'Sessão expirada'
        : status === 403
          ? 'Acesso restrito'
          : status === 404
            ? 'Página não encontrada'
            : 'Não foi possível abrir o CRM'}
    </h1>
    <p>
      {status === 401
        ? 'É preciso voltar a validar a sessão. Mantém esta página aberta durante a recuperação.'
        : status === 403
          ? 'A administração do stand pode rever o acesso a esta área.'
          : status === 404
            ? 'Verifica se a ligação está correta.'
            : message}
    </p>
    {#if status === 503}
      <div class="flex flex-wrap justify-center gap-3">
        <Button
          variant="primary"
          reload
          href={$page.url.pathname + $page.url.search}
          onclick={(event) => {
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)
              retrying = true;
          }}
        >
          {retrying ? 'A tentar novamente…' : 'Tentar novamente'}
        </Button>
        {#if $page.url.pathname.startsWith('/crm/')}
          <Button variant="outline" reload href="/">Voltar ao site</Button>
        {/if}
      </div>
    {:else}
      {#if status !== 403 && status !== 404}<ErrorRecovery {status} />{/if}
      <Button variant="primary" reload href={crmPath('/')}>Voltar ao início</Button>
    {/if}
  </div>
</main>

<style>
  h1 {
    font: 740 clamp(25px, 4vw, 36px)/1.16 var(--font-display);
    letter-spacing: -0.03em;
    text-wrap: balance;
  }
  p {
    color: var(--color-text-muted);
    font: 500 15px/1.6 var(--font-sans);
    overflow-wrap: anywhere;
  }
  main :global(.recovery-actions),
  main .flex {
    justify-content: center;
  }
</style>
