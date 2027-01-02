<script lang="ts">
  import { page } from '$app/state';
  import {
    ArrowRight,
    CalendarClock,
    CalendarCheck,
    Files,
    Wallet,
    ChevronDown,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { brand } from '$lib/brand/config';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';

  const steps = $derived([
    {
      title: 'O que falta na viatura?',
      icon: Files,
      text: page.data.access?.editCatalog
        ? 'Na ficha, abre «Documentos» e escolhe «Atualizar». Em «Documentação e notas», deixa assinalado apenas o que falta, regista o contexto nas notas e guarda.'
        : 'Na ficha, abre «Documentos» para consultar as pendências. A atualização cabe a quem tem acesso à edição da viatura.',
      label: 'Stock com documentação em falta',
      href: '/viaturas?status=DOCS_PENDING',
    },
    {
      title: 'Quanto falta receber?',
      icon: Wallet,
      text: 'O total «Por receber» soma os saldos conhecidos. Em «Recebimentos», confere o sinal, a retoma e as partes do cliente e da financeira. Revê à parte as vendas com saldo por confirmar.',
      label: 'Vendas por receber',
      href: '/vendas?balance=DUE',
      review: { label: 'Rever saldos por confirmar', href: '/vendas?balance=UNVERIFIED' },
    },
    {
      title: 'Como marcar a entrega?',
      icon: CalendarClock,
      text: 'Em «Por marcar», escolhe «Marcar entrega». Seleciona «Agendada», indica a data combinada e confirma em «Atualizar entrega».',
      label: 'Entregas por marcar',
      href: '/vendas?deliveryStatus=PENDING',
    },
    {
      title: 'Como confirmar a entrega?',
      icon: CalendarCheck,
      text: 'Na venda, escolhe «Alterar» junto à data da entrega. Seleciona «Entregue» e confere a data antes de escolher «Atualizar entrega». O saldo mantém-se.',
      label: 'Entregas agendadas',
      href: '/vendas?deliveryStatus=SCHEDULED',
    },
  ]);
  const topics = [
    {
      title: 'Financiamento',
      body: 'Quando se aplica, confirma a aprovação e as condições. Guarda o comprovativo de aprovação e verifica se o pagamento foi recebido.',
    },
    {
      title: 'IMT e importação',
      body: 'Quando aplicável, verifica o estado da DAV e do ISV. Regista nas notas da viatura os comprovativos reunidos e os que ainda faltam.',
    },
    {
      title: 'Registo automóvel',
      body: 'Reúne os documentos necessários, acompanha o pedido e confirma a emissão do certificado de matrícula em nome do cliente.',
    },
    {
      title: 'Documentação final',
      body: 'Confere a fatura, o contrato, os documentos da viatura e a garantia aplicável. Entrega as chaves e os documentos ao cliente e guarda o comprovativo de entrega.',
    },
  ];
  const uid = $props.id();
  let open = $state<boolean[]>(topics.map(() => false));
</script>

<svelte:head><title>Guia de venda e entrega · {brand.name}</title></svelte:head>

<section class="guide">
  <header>
    <div>
      <span class="guide-context"><ModuleIcon type="guia" size={18} />Guia</span>
      <CollectionTitle title="Venda e entrega" />
    </div>
    <nav aria-label="Consultar registos">
      <a href={crmPath('/viaturas?status=ALL')}><ModuleIcon type="viaturas" size={19} />Viaturas</a>
      <a href={crmPath('/vendas')}><ModuleIcon type="vendas" size={19} />Vendas</a>
    </nav>
  </header>
  <div class="guide-layout">
    <ol aria-label="Passos no CRM">
      {#each steps as step (step.href)}
        <li>
          <span class="symbol"><step.icon size={21} aria-hidden="true" /></span>
          <div>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
            <div class="directions">
              <a href={crmPath(step.href)}
                >{step.label}<ArrowRight size={17} aria-hidden="true" /></a
              >
              {#if step.review}
                <a class="review" href={crmPath(step.review.href)}
                  >{step.review.label}<ArrowRight size={17} aria-hidden="true" /></a
                >
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ol>
    <aside aria-labelledby={uid + '-topics'}>
      <h2 id={uid + '-topics'}>Documentos a conferir</h2>
      <p>Consoante o negócio e a viatura.</p>
      {#each topics as topic, index (topic.title)}
        <section>
          <h3>
            <button
              type="button"
              aria-expanded={open[index]}
              aria-controls={uid + '-' + index}
              onclick={() => (open[index] = !open[index])}
            >
              {topic.title}<ChevronDown size={18} aria-hidden="true" />
            </button>
          </h3>
          <div
            id={uid + '-' + index}
            class="description"
            inert={!open[index]}
            class:shown={open[index]}
          >
            <div><p>{topic.body}</p></div>
          </div>
        </section>
      {/each}
    </aside>
  </div>
</section>

<style>
  .guide {
    max-width: 1180px;
    margin: 0 auto 50px;
    padding-top: clamp(8px, 1.1vw, 22px);
    color: var(--color-text);
    container: guide/inline-size;
  }
  header,
  nav,
  a,
  button,
  .guide-context {
    display: flex;
    align-items: center;
  }
  header {
    gap: 16px;
    justify-content: space-between;
    align-items: flex-end;
    flex-wrap: wrap;
  }
  .guide-context {
    font: 650 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
    gap: 8px;
    margin-bottom: 6px;
  }
  nav {
    gap: 9px;
  }
  a,
  button {
    gap: 9px;
    min-height: 44px;
    font: 665 14px/1.35 var(--font-sans);
    color: var(--color-text);
    text-align: left;
    cursor: pointer;
  }
  a :global(svg),
  button :global(svg) {
    flex: none;
  }
  nav a {
    padding: 10px 15px;
    border-radius: 22px;
    background: var(--color-bg-1);
  }
  .guide-layout {
    margin-top: 24px;
    display: grid;
    grid-template-columns: minmax(0, 1.78fr) minmax(282px, 1fr);
    align-items: start;
    gap: clamp(28px, 5cqi, 88px);
  }
  ol {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: grid;
    gap: 16px;
    grid-template-columns: 46px minmax(0, 1fr);
    padding-block: 21px 13px;
    border-top: 1px solid var(--color-border);
  }
  .symbol {
    width: 46px;
    height: 46px;
    display: grid;
    place-items: center;
    border-radius: 15px;
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  h2 {
    font: 720 clamp(18px, 2.1cqi, 23px)/1.24 var(--font-display);
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  p {
    margin: 7px 0 0;
    font: 500 14px/1.6 var(--font-sans);
    color: var(--color-text-muted);
    max-width: 63ch;
  }
  .directions {
    display: flex;
    align-items: center;
    gap: 0 24px;
    flex-wrap: wrap;
    margin-top: 3px;
  }
  .directions a.review {
    color: var(--color-text);
    font-weight: 600;
  }
  li a {
    width: fit-content;
    max-width: 100%;
    color: var(--brand-text);
  }
  aside {
    padding: clamp(16px, 2.35cqi, 30px);
    border-radius: 24px;
    background: var(--color-bg-1);
  }
  aside > p {
    margin: 5px 0 15px;
  }
  aside section {
    border-top: 1px solid var(--color-border);
  }
  button {
    width: 100%;
    justify-content: space-between;
    padding: 15px 0;
    min-height: 52px;
  }
  .description {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
  }
  .description.shown {
    grid-template-rows: 1fr;
    visibility: visible;
  }
  .description > div {
    min-height: 0;
    overflow: hidden;
  }
  .description p {
    margin: 0;
    padding: 0 0 16px;
  }
  button[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  :is(a, button):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  @media (hover: hover) {
    nav a:hover {
      background: var(--color-bg-3);
    }
    li a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    button:hover {
      color: var(--brand-text);
    }
  }
  :is(a, button):global([data-crm-press]) {
    color: var(--brand-text);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  nav a:global([data-crm-press]) {
    background: var(--color-bg-3);
  }
  @media (prefers-reduced-motion: no-preference) {
    .description {
      transition:
        grid-template-rows 240ms var(--ease-brand),
        visibility 240ms;
    }
    button :global(svg),
    li a :global(svg) {
      transition: transform 230ms var(--ease-brand);
    }
    li a:global([data-crm-press]) :global(svg) {
      transform: translateX(3px);
    }
  }
  @container guide (max-width:745px) {
    .guide-layout {
      grid-template-columns: 100%;
      margin-top: 18px;
      gap: 14px;
    }
    header {
      gap: 12px;
    }
    li {
      gap: 12px;
      grid-template-columns: 36px minmax(0, 1fr);
      padding-block: 18px 8px;
    }
    .symbol {
      width: 36px;
      height: 36px;
      border-radius: 13px;
    }
    .symbol :global(svg) {
      width: 19px;
      height: 19px;
    }
    li a {
      font-size: 13px;
    }
  }
  @container guide (max-width:330px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
    .symbol {
      display: none;
    }
  }
</style>
