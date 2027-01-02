<script lang="ts">
  import { brand as dealership } from '$lib/brand/config';
  import { page } from '$app/state';
  import { ArrowLeft, RefreshCw } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';

  const root = crmPath('/oportunidades');
  const params = $derived(page.url.searchParams);
  const mail = $derived(['entrada', 'arquivo'].includes(params.get('caixa') ?? ''));
  const detail = $derived(params.has(mail ? 'email' : 'id'));
  const denied = $derived(page.status === 401 || page.status === 403);
  const queue = $derived.by(() => {
    const back = new URLSearchParams();
    for (const key of [mail ? 'caixa' : 'filtro', 'pagina', 'q']) {
      const value = params.get(key);
      if (value) back.set(key, value);
    }
    return root + (back.size ? '?' + back.toString() : '');
  });
</script>

<svelte:head><title>{page.status} · Pedidos | {dealership.name}</title></svelte:head>
<section aria-labelledby="queue-issue" class="list-frame">
  <p>Pedidos · {page.status}</p>
  <h1 id="queue-issue">
    {#if page.status === 401}Sessão expirada
    {:else if denied}Acesso reservado
    {:else if page.status === 404}{mail ? 'Conversa indisponível' : 'Pedido indisponível'}
    {:else}Não foi possível abrir {mail ? 'os emails' : 'as oportunidades'}{/if}
  </h1>
  <p role="alert">
    {#if page.status === 401}Recupere a sessão para continuar.
    {:else if denied}A sua conta não tem acesso a esta área.
    {:else if page.status === 404}Volte à lista para consultar os registos disponíveis.
    {:else}O serviço está indisponível de momento. Tente novamente dentro de instantes.{/if}
  </p>
  <div>
    {#if page.status >= 500}
      <Button href={page.url.pathname + page.url.search + page.url.hash} reload>
        <RefreshCw size={16} aria-hidden="true" /> Tentar novamente
      </Button>
    {:else if page.status === 401}
      <ErrorRecovery status={page.status} />
    {/if}
    {#if denied}
      <Button variant="outline" href={crmPath('/dashboard')}>Voltar a Hoje</Button>
    {:else if detail || mail || page.url.search}
      <Button variant="outline" href={detail ? queue : root}>
        <ArrowLeft size={16} aria-hidden="true" />
        {detail && mail ? 'Voltar à lista de emails' : 'Voltar aos pedidos'}
      </Button>
    {/if}
  </div>
</section>

<style>
  section {
    padding-block: clamp(36px, 8vh, 92px);
    display: grid;
    gap: 14px;
  }
  h1 {
    font: 750 clamp(26px, 4vw, 36px)/1.1 var(--font-display);
  }
  p {
    color: var(--color-text-muted);
    font-size: 15px;
    line-height: 1.55;
    max-width: 48ch;
  }
  div {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 8px;
  }
</style>
