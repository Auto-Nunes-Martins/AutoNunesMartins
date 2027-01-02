<script lang="ts">
  import { brand as dealership } from '$lib/brand/config';
  import CrmBrandHead from '$lib/components/brand/CrmBrandHead.svelte';
  import Wordmark from '$lib/components/brand/Wordmark.svelte';
  import { crmPath } from '$lib/paths';
</script>

<svelte:head>
  <title>Política de Privacidade do CRM — {dealership.name}</title>
</svelte:head>
<CrmBrandHead />

<main>
  <header>
    <Wordmark size="sm" />
    <a href={crmPath('/')}>Voltar ao login</a>
  </header>

  <article>
    <h1>Política de Privacidade do CRM</h1>
    <p>
      A J.M Nunes &amp; Martins, Lda. usa a aplicação AutoNever para publicar anúncios de viaturas
      na sua Página de Facebook a partir do CRM. Esta política descreve o tratamento de dados
      associado a essa integração.
    </p>

    <section>
      <h2>Dados enviados para a Meta</h2>
      <p>
        Quando um utilizador autorizado pede uma publicação, o CRM envia à Meta o texto do anúncio
        e as fotografias selecionadas. O texto pode incluir dados da viatura, como marca, modelo,
        ano e quilometragem. A integração usa um identificador e uma credencial da Página para
        autenticar os pedidos de publicação e consultar o respetivo estado.
      </p>
    </section>

    <section>
      <h2>Registos e visibilidade</h2>
      <p>
        O CRM conserva referências da publicação, datas e estados de envio para acompanhar pedidos,
        resolver falhas e evitar duplicações. O conteúdo publicado pode ficar visível na Página
        conforme as definições do Facebook. A Meta trata os dados recebidos nos termos da sua
        <a href="https://www.facebook.com/privacy/policy/">Política de Privacidade</a>.
      </p>
    </section>

    <section id="eliminacao-de-dados">
      <h2>Pedidos sobre os teus dados</h2>
      <p>
        Para pedir acesso, correção ou eliminação de dados pessoais relacionados com esta integração,
        escreve para <a href="mailto:geral@autonunesmartins.pt">geral@autonunesmartins.pt</a>.
        Se o pedido disser respeito a um anúncio, indica a ligação ou uma referência que nos ajude
        a identificá-lo.
      </p>
    </section>
  </article>
</main>

<style>
  main {
    width: min(100% - 2rem, 46rem);
    margin-inline: auto;
    padding-block: clamp(1.5rem, 5vw, 4rem);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-block-end: 1.5rem;
    font-size: 0.875rem;
  }

  article {
    padding: clamp(1.25rem, 5vw, 2.5rem);
    border: 1px solid var(--color-border);
    border-radius: 0.75rem;
    background: var(--color-bg-1);
  }

  h1 {
    margin: 0 0 1rem;
    font-size: clamp(1.65rem, 4.5vw, 2.25rem);
    line-height: 1.2;
  }

  section {
    margin-block-start: 1.5rem;
    padding-block-start: 1.5rem;
    border-block-start: 1px solid var(--color-border);
  }

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.125rem;
  }

  p {
    margin: 0;
    color: var(--color-text-muted);
    line-height: 1.65;
    overflow-wrap: anywhere;
  }

  a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
</style>
