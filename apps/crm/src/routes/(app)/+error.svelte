<script lang="ts">
  import { page } from '$app/stores';
  import { LockKeyhole, SearchX, Unplug } from 'lucide-svelte';
  import { brand } from '$lib/brand/config';
  import { crmPath, crmRoute } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import { primaryArea } from '$lib/components/shell/destinations';

  const status = $derived($page.status);
  const hasToday = $derived($page.data.access?.dashboard !== 'off');
  const area = $derived(primaryArea(crmRoute($page.url.pathname)));
  const lists = {
    clientes: 'Ver clientes',
    oportunidades: 'Ver pedidos',
    tarefas: 'Ver tarefas',
    vendas: 'Ver vendas',
    viaturas: 'Ver viaturas',
  } as const;
  const list = $derived(status === 404 && area && area !== 'dashboard' ? area : null);
  const home = $derived(hasToday ? 'dashboard' : 'viaturas');
  const recover = $derived(status !== 403 && status !== 404);
  const heading = $derived.by(() => {
    if (status === 403) return 'Acesso negado';
    if (status === 401) return 'Sessão expirada';
    if (status === 404) {
      // Only show a heading meant for the operator. A missing page can
      // otherwise include the full path, an identifier or a query string.
      if (list === 'oportunidades') return 'Pedido ou conversa indisponível';
      const title = $page.error?.message;
      return title &&
        /^(?:Venda não encontrada|Viatura não encontrada|Cliente não encontrado|Tarefa não encontrada|Referência de (?:aviso|contacto) inválida\.|Este pedido já foi utilizado ou expirou\.)$/.test(
          title,
        )
        ? title
        : 'Página não encontrada';
    }
    return 'Não foi possível abrir esta página';
  });
  const detail = $derived.by(() => {
    if (status === 401)
      return 'É preciso voltar a validar a sessão. Mantém esta página aberta durante a recuperação.';
    if (status === 403)
      return 'Esta área está reservada a outros perfis. A administração do stand pode rever o acesso.';
    if (status === 404)
      return list
        ? 'A ligação pode estar desatualizada. A lista permite procurar o registo atual.'
        : 'Verifica a ligação ou continua a partir do menu.';
    return $page.error?.message || 'Tenta novamente dentro de instantes.';
  });
</script>

<svelte:head>
  <title>{heading} · {brand.name}</title>
</svelte:head>

<section aria-labelledby="problem-heading" class="recovery">
  <div class="symbol">
    {#if status === 403 || status === 401}<LockKeyhole size={25} aria-hidden="true" />
    {:else if status === 404}<SearchX size={26} aria-hidden="true" />
    {:else}<Unplug size={25} aria-hidden="true" />{/if}
  </div>
  <h1 id="problem-heading">{heading}</h1>
  <p>{detail}</p>
  <div class="actions">
    {#if list}
      <Button href={crmPath('/' + list)}>
        <ModuleIcon type={list} size={19} />{lists[list]}
      </Button>
    {:else if recover}
      <ErrorRecovery {status} />
    {/if}
    {#if list !== home}
      <Button variant={list || recover ? 'outline' : 'primary'} href={crmPath('/' + home)}>
        <ModuleIcon type={home} size={19} />{hasToday ? 'Ir para Hoje' : 'Ver viaturas'}
      </Button>
    {/if}
  </div>
</section>

<style>
  .recovery {
    max-width: 560px;
    margin: clamp(22px, 12vh, 155px) auto 48px;
    display: grid;
    justify-items: start;
    gap: 14px;
  }
  .symbol {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 18px;
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  h1 {
    font: 740 clamp(25px, 4vw, 36px)/1.16 var(--font-display);
    letter-spacing: -0.03em;
    text-wrap: balance;
  }
  p {
    font: 505 15px/1.58 var(--font-sans);
    color: var(--color-text-muted);
    max-width: 47ch;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 8px;
    max-width: 100%;
  }
  @media (max-width: 450px) {
    .recovery {
      margin-block: clamp(22px, 7vh, 65px) 36px;
    }
    .actions {
      gap: 9px;
    }
    .actions :global(.crm-action) {
      min-height: 46px;
      padding-inline: 14px;
    }
  }
  @media (max-height: 460px) {
    .recovery {
      margin-block: 14px;
      gap: 8px;
    }
    .symbol {
      display: none;
    }
  }
</style>
