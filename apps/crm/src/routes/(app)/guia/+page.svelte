<script lang="ts">
  import {
    ArrowRight,
    Check,
    ClipboardCheck,
    FileCheck,
    FileText,
    Landmark,
    Stamp,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';

  const stages = [
    {
      title: 'Financiamento',
      icon: Landmark,
      summary: 'Confirma o pagamento e guarda o comprovativo.',
      checks: [
        'Se houver financiamento, confirma a aprovação e as condições.',
        'Guarda o comprovativo de aprovação e confirma que o pagamento foi recebido.',
      ],
    },
    {
      title: 'IMT e importação',
      icon: Stamp,
      summary: 'Verifica os documentos de importação, quando aplicável.',
      checks: [
        'Confirma o estado da DAV e do ISV, quando aplicáveis.',
        'Identifica nas notas da viatura os comprovativos que já tens e o que falta reunir.',
      ],
    },
    {
      title: 'Registo automóvel',
      icon: FileCheck,
      summary: 'Acompanha o registo em nome do cliente.',
      checks: [
        'Reúne os documentos necessários e acompanha o pedido.',
        'Confirma a emissão do certificado de matrícula em nome do cliente.',
      ],
    },
    {
      title: 'Documentação final',
      icon: FileText,
      summary: 'Reúne o que tens de entregar ao cliente.',
      checks: [
        'Confirma que tens a fatura, o contrato, os documentos da viatura e a garantia aplicável.',
        'Entrega as chaves e os documentos e guarda o comprovativo de entrega.',
      ],
    },
  ];
</script>

<svelte:head><title>Guia de Fluxo · Auto Nunes Martins</title></svelte:head>

<section class="flow-guide list-frame pt-8 pb-12">
  <header class="guide-header">
    <div>
      <PageTitle text="Guia de " accent="fluxo" />
      <p>Da documentação da viatura à confirmação da entrega ao cliente.</p>
    </div>
    <Button variant="outline" href={crmPath('/vendas')}>
      Abrir vendas <ArrowRight size={16} aria-hidden="true" />
    </Button>
  </header>

  <div class="guide-layout">
    <section aria-labelledby="guide-stages">
      <div class="section-heading">
        <h2 id="guide-stages">Documentação a acompanhar</h2>
        <p>
          Revê cada tema conforme se aplica à venda. Mantém assinalado apenas o que falta
          regularizar.
        </p>
      </div>
      <ol class="guide-stages">
        {#each stages as stage, index (stage.title)}
          <li class="guide-stage">
            <header class="stage-heading">
              <span class="stage-icon"><stage.icon size={22} aria-hidden="true" /></span>
              <div class="stage-copy">
                <h3>{stage.title}</h3>
                <p>{stage.summary}</p>
              </div>
              <span class="stage-number" aria-hidden="true"
                >{String(index + 1).padStart(2, '0')}</span
              >
            </header>
            <ul class="stage-checks">
              {#each stage.checks as check (check)}
                <li><Check size={15} aria-hidden="true" /><span>{check}</span></li>
              {/each}
            </ul>
          </li>
        {/each}
      </ol>
    </section>

    <aside class="guide-aside" aria-label="Registar no CRM">
      <Panel>
        <PanelHeader icon={ClipboardCheck} title="Registar no CRM" level={2} />
        <ol class="guide-instructions">
          <li>
            <strong>Abre a ficha da viatura</strong>
            <p>
              Em <b>Documentos pendentes</b>, seleciona <b>Atualizar</b> para abrir o editor em
              <b>Documentação e notas</b>.
            </p>
          </li>
          <li>
            <strong>Atualiza o que falta</strong>
            <p>
              Deixa assinaladas só as pendências por regularizar, acrescenta o contexto necessário
              nas notas e guarda as alterações.
            </p>
          </li>
          <li>
            <strong>Confirma a entrega na venda</strong>
            <p>Na venda, abre <b>Entrega</b>, seleciona o estado <b>Entregue</b> e guarda.</p>
          </li>
        </ol>
      </Panel>
      <section class="guide-context" aria-labelledby="guide-records">
        <h2 id="guide-records">Cada informação no seu lugar</h2>
        <dl>
          <div>
            <dt>Na viatura</dt>
            <dd>Pendências documentais e notas internas, disponíveis na ficha e no editor.</dd>
          </div>
          <div>
            <dt>Na venda</dt>
            <dd>Estado e data de entrega ao cliente.</dd>
          </div>
        </dl>
        <a href={crmPath('/viaturas')}
          >Consultar viaturas <ArrowRight size={15} aria-hidden="true" /></a
        >
      </section>
    </aside>
  </div>
</section>

<style>
  .flow-guide {
    container-type: inline-size;
  }
  .guide-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px 28px;
  }
  .guide-header p {
    max-width: 62ch;
    margin-top: 12px;
    color: var(--color-text-muted);
    font-size: 15px;
    line-height: 1.65;
  }
  .guide-layout {
    display: grid;
    gap: 32px;
    margin-top: 34px;
    align-items: start;
  }
  .section-heading {
    margin-bottom: 20px;
  }
  .section-heading h2 {
    font: 650 18px/1.4 var(--font-sans);
  }
  .section-heading p {
    max-width: 70ch;
    margin-top: 7px;
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.65;
  }
  .guide-stages {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    list-style: none;
  }
  .guide-stage {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .stage-heading {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: start;
    gap: 16px;
    padding: 26px 24px 24px;
  }
  .stage-icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-0);
    color: var(--color-text-muted);
  }
  .stage-number {
    color: var(--color-text-faint);
    font: 500 11px/1.5 var(--font-mono);
  }
  .stage-copy h3 {
    font: 650 18px/1.35 var(--font-sans);
  }
  .stage-copy p {
    margin-top: 8px;
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.65;
  }
  .stage-checks {
    display: grid;
    align-content: start;
    flex: 1;
    gap: 15px;
    margin-inline: 24px;
    padding-block: 22px 26px;
    border-top: 1px solid var(--color-border);
    list-style: none;
  }
  .stage-checks li {
    display: grid;
    grid-template-columns: 15px minmax(0, 1fr);
    gap: 10px;
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.7;
  }
  .stage-checks :global(svg) {
    margin-top: 4px;
    color: var(--color-text-faint);
  }
  .guide-aside {
    display: grid;
    gap: 22px;
    min-width: 0;
  }
  .guide-instructions {
    display: grid;
    gap: 26px;
    padding: 24px 24px 26px 44px;
    list-style: decimal;
  }
  .guide-instructions li {
    padding-left: 6px;
  }
  .guide-instructions li::marker {
    color: var(--color-text-faint);
    font: 500 12px var(--font-mono);
  }
  .guide-instructions strong {
    color: var(--color-text);
    font: 650 14px/1.45 var(--font-sans);
  }
  .guide-instructions p {
    margin-top: 7px;
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.7;
  }
  .guide-instructions b {
    color: var(--color-text);
    font-weight: 550;
  }
  .guide-context {
    padding: 24px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--color-bg-1) 65%, transparent);
  }
  .guide-context h2 {
    font: 650 15px/1.45 var(--font-sans);
  }
  .guide-context dl {
    display: grid;
    gap: 18px;
    margin-top: 20px;
  }
  .guide-context dt {
    color: var(--color-text);
    font: 600 12px/1.5 var(--font-sans);
  }
  .guide-context dd {
    margin-top: 4px;
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.65;
  }
  .guide-context a {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-height: 44px;
    margin-top: 14px;
    color: var(--color-text);
    font-size: 13px;
    font-weight: 550;
  }
  .guide-context a:hover {
    color: var(--color-red-soft);
  }
  .guide-context a:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 3px;
  }
  @container (min-width: 650px) {
    .guide-stages {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (min-width: 1000px) {
    .guide-layout {
      grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    }
  }
  @media (max-width: 480px) {
    .guide-layout {
      margin-top: 28px;
      gap: 28px;
    }
    .stage-heading {
      padding: 22px 18px 20px;
      gap: 12px;
      grid-template-columns: 38px minmax(0, 1fr) auto;
    }
    .stage-icon {
      width: 38px;
      height: 38px;
    }
    .stage-checks {
      margin-inline: 18px;
      padding-block: 19px 22px;
    }
    .guide-instructions {
      padding: 22px 20px 24px 40px;
    }
    .guide-context {
      padding: 22px 20px;
    }
  }
</style>
