<script lang="ts">
  import { ArrowRight, Archive, Check, Mail, Search, Unplug } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import type { OpportunityFilter } from '@anm/types';

  let {
    filter,
    search,
    reset,
    inbox,
    configured,
    unavailable,
    waiting,
    admin,
    archived,
    outsidePage,
  }: {
    filter: OpportunityFilter;
    search: string;
    reset: string;
    inbox: boolean;
    configured: boolean;
    unavailable: boolean;
    waiting?: number;
    admin: boolean;
    archived: boolean;
    outsidePage: boolean;
  } = $props();
  const root = crmPath('/oportunidades');
  const first = $derived(!search && !inbox && filter === 'abertas' && !outsidePage);
</script>

<div class="vacant" class:first>
  {#if outsidePage}
    <Search size={25} />
    <h2>Já não há pedidos nesta página</h2>
    <a href={reset}>Voltar à primeira página <ArrowRight size={16} /></a>
  {:else if inbox && !configured}
    <Unplug size={26} />
    <h2>Email por ligar</h2>
    <p>
      Os pedidos do site continuam em <a href={root}>Pedidos</a>. Para receber outros emails, é
      preciso ligar uma caixa comercial.
    </p>
    {#if admin}<a href={crmPath('/definicoes/oportunidades')}
        >Ver definições <ArrowRight size={16} /></a
      >{/if}
  {:else if inbox && unavailable && !archived}
    <Mail size={26} />
    <h2>Não foi possível consultar a entrada</h2>
    <p>
      Os pedidos guardados continuam disponíveis. Volte a atualizar o email para confirmar o que
      chegou.
    </p>
    <a href={root}>Voltar aos pedidos <ArrowRight size={16} /></a>
  {:else if search}
    <Search size={25} />
    <h2>Sem resultados para “{search}”</h2>
    <p>
      {inbox
        ? 'Verifique o nome, o endereço ou o assunto.'
        : 'Experimente outro nome, email, assunto, viatura ou matrícula.'}
    </p>
    <a href={reset}>Limpar pesquisa <ArrowRight size={16} /></a>
  {:else if inbox}
    {#if archived}<Archive size={26} />{:else}<Check size={26} />{/if}
    <h2>{archived ? 'Ainda não há conversas arquivadas' : 'Não há emails por associar'}</h2>
    <p>
      {archived
        ? 'Aqui pode repor conversas que a equipa retirou da entrada.'
        : 'As respostas a conversas já associadas chegam diretamente à ficha de cada pedido.'}
    </p>
    <a href={archived ? root + '?caixa=entrada' : root}
      >{archived ? 'Ver entrada' : 'Ver pedidos'} <ArrowRight size={16} /></a
    >
  {:else if first}
    <svg
      class="drive"
      viewBox="0 0 276 108"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <g opacity=".28" stroke-width="1.25">
        <path d="M5 88h50m19 0h110m21 0h57M36 97h88m16 0h54M127 14H59a12 12 0 0 0-12 12v4" />
        <path d="M29 40h48m-61 7h30m167-25h23a14 14 0 0 1 14 14v20" stroke-dasharray="3 5" />
      </g>
      <g stroke-width="2.1">
        <path
          d="M53 79H39l-6-4 3-10 6-4 4-9 37-6 28-14 17-3h40l15 5 26 15 26 4 3 12 6 6-4 7h-22M86 79h99"
        />
        <path
          d="m49 55 38-4 29-15 17-2h31l13 3 21 13-84 1m32-16-3 15m-38 4-6 12 4 9h70l18-20m-39 1h8M37 67l18-3 7-6-15 1"
        />
        <circle cx="70" cy="75" r="13" /><circle cx="70" cy="75" r="5" />
        <circle cx="201" cy="75" r="13" /><circle cx="201" cy="75" r="5" />
      </g>
      <g stroke="var(--color-red-soft)" stroke-width="2.5">
        <path d="M45 51c18-4 29-3 44-10 23-11 26-15 55-15m77 32 15 2" />
        <path
          d="M173 5h31a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-7l-6 6v-6h-18a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z"
        />
        <path d="M177 16h1m10 0h1m10 0h1" stroke-width="3" />
      </g>
    </svg>
    <h2>{waiting ? 'Há email para rever' : 'Sem oportunidades abertas'}</h2>
    {#if waiting}
      <p>
        {waiting === 1 ? 'Chegou uma conversa' : 'Chegaram ' + waiting + ' conversas'} à caixa comercial.
        Veja se {waiting === 1 ? 'é um novo pedido' : 'há novos pedidos'} antes de criar uma ficha.
      </p>
      <a class="call" href={root + '?caixa=entrada'}
        >Rever emails por associar <ArrowRight size={16} /></a
      >
    {:else}
      <p>
        Quando chegar um pedido do site{configured ? ' ou associar um email' : ''}, pode responder,
        combinar uma visita e acompanhar a venda aqui.
      </p>
      <a href={root + '?filtro=encerradas'}>Consultar pedidos encerrados <ArrowRight size={16} /></a
      >
    {/if}
  {:else}
    <Check size={25} />
    <h2>
      {filter === 'minhas'
        ? 'Não tem pedidos em aberto'
        : filter === 'atrasadas'
          ? 'Não há tarefas em atraso'
          : filter === 'por-responder'
            ? 'Não há pedidos por responder'
            : filter === 'sem-responsavel'
              ? 'Todos os pedidos têm responsável'
              : 'Ainda não há oportunidades encerradas'}
    </h2>
    <a href={root}>Ver oportunidades abertas <ArrowRight size={16} /></a>
  {/if}
</div>

<style>
  .vacant {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: clamp(36px, 8vh, 105px) 20px;
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
    border-top: 1px solid var(--color-border);
  }
  .drive {
    width: min(230px, 78%);
    margin-bottom: 5px;
  }
  h2 {
    font: 700 22px/1.18 var(--font-display);
    color: var(--color-text);
    margin-top: 12px;
  }
  .first h2 {
    font-size: clamp(24px, 3cqi, 32px);
    letter-spacing: -0.025em;
  }
  p {
    max-width: 46ch;
    margin-top: 10px;
    font-size: 15px;
    line-height: 1.65;
  }
  a {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    margin-top: 14px;
    color: var(--color-text);
    font-size: 14px;
    font-weight: 600;
    padding: 6px 12px;
    border-radius: var(--radius-btn);
  }
  p a {
    display: inline;
    padding: 0;
    font-size: inherit;
    text-decoration: underline;
  }
  a:hover {
    background-color: var(--color-interaction-hover);
  }
  .call {
    color: var(--action-ink);
    background: var(--action);
  }
  .call:hover {
    background: var(--action-hover);
  }
  @container queue (max-width: 380px) {
    .vacant {
      padding: 36px 6px;
    }
    p {
      font-size: 14px;
    }
  }
</style>
