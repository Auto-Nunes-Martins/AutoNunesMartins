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
        'Guarda os comprovativos na documentação interna da viatura.',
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

<svelte:head>
  <title>Guia de Fluxo · Auto Nunes Martins</title>
</svelte:head>

<section class="flow-guide">
  <header class="guide-header">
    <div>
      <PageTitle text="Fluxo " accent="pós-entrega" />
      <p>Acompanha a documentação da viatura e regista a entrega ao cliente.</p>
    </div>
    <Button variant="outline" href={crmPath('/vendas')}>
      Abrir vendas <ArrowRight size={16} aria-hidden="true" />
    </Button>
  </header>

  <div class="guide-layout">
    <section aria-labelledby="guide-stages">
      <h2 id="guide-stages" class="guide-section-title">O que verificar</h2>
      <ol class="guide-stages">
        {#each stages as stage, index (stage.title)}
          <li class="guide-stage">
            <header class="stage-heading">
              <span class="stage-icon"><stage.icon size={22} aria-hidden="true" /></span>
              <span class="stage-number" aria-hidden="true">{index + 1}</span>
              <div class="stage-copy">
                <h3>{stage.title}</h3>
                <p>{stage.summary}</p>
              </div>
            </header>
            <ul class="stage-checks">
              {#each stage.checks as check (check)}
                <li><Check size={14} aria-hidden="true" /> <span>{check}</span></li>
              {/each}
            </ul>
          </li>
        {/each}
      </ol>
    </section>

    <aside aria-label="Registar no CRM">
      <Panel>
        <PanelHeader icon={ClipboardCheck} title="Registar no CRM" level={2} />
        <ol class="guide-instructions">
          <li>
            <strong>Abre a ficha da viatura</strong>
            <p>Em <b>Documentos pendentes</b>, seleciona <b>Atualizar</b>.</p>
          </li>
          <li>
            <strong>Atualiza as pendências</strong>
            <p>Deixa assinalado só o que falta regularizar e guarda as alterações.</p>
          </li>
          <li>
            <strong>Confirma a entrega</strong>
            <p>Na venda, abre <b>Entrega</b> e guarda o estado <b>Entregue</b>.</p>
          </li>
        </ol>
      </Panel>
    </aside>
  </div>
</section>

<style>
  .flow-guide {
    container-type: inline-size;
    width: 100%;
    max-width: 1240px;
    margin-inline: auto;
    padding-block: 32px 48px;
  }
  @media (min-width: 1024px) {
    .flow-guide { width: calc(100% - 48px); }
  }
  .guide-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-end;
    gap: 18px 24px;
    padding: clamp(18px, 3vw, 36px);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: linear-gradient(110deg,
      color-mix(in srgb, var(--color-red) 8%, var(--color-bg-1)),
      var(--color-bg-1) 60%);
  }
  .guide-header p {
    margin-top: 10px;
    color: var(--color-text-muted);
    font-size: 15px;
    line-height: 1.55;
  }
  .guide-layout {
    display: grid;
    gap: 26px;
    margin-top: 24px;
  }
  .guide-section-title {
    margin-bottom: 12px;
    font: 650 17px/1.35 var(--font-sans);
  }
  .guide-stages {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    list-style: none;
  }
  .guide-stage {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .stage-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 12px;
    padding: 18px 20px;
  }
  .stage-icon {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-control, var(--color-bg-0));
    color: var(--color-text);
  }
  .stage-number {
    padding: 3px 10px;
    border: 1px solid color-mix(in srgb, var(--color-red) 35%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--color-red) 6%, transparent);
    color: var(--color-text-muted);
    font: 650 12px/1.4 var(--font-sans);
  }
  .stage-copy {
    grid-column: 1 / -1;
  }
  .stage-copy h3 {
    color: var(--color-text);
    font: 700 17px/1.3 var(--font-sans);
  }
  .stage-copy p {
    margin-top: 4px;
  }
  .stage-copy p,
  .stage-checks,
  .guide-instructions p {
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.55;
  }
  .stage-checks {
    display: grid;
    align-content: start;
    flex: 1;
    gap: 8px;
    padding: 14px 20px 16px;
    border-top: 1px solid var(--color-border);
    background: var(--color-control, var(--color-bg-0));
    list-style: none;
  }
  .stage-checks li {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    gap: 8px;
  }
  .stage-checks :global(svg) {
    margin-top: 3px;
    color: var(--color-text-faint);
  }
  .guide-instructions {
    display: grid;
    gap: 16px;
    padding: 18px 20px 18px 36px;
    background: var(--color-control, var(--color-bg-0));
    list-style: decimal;
  }
  .guide-instructions li::marker {
    color: var(--color-text-muted);
    font: 600 12px var(--font-sans);
  }
  .guide-instructions strong {
    color: var(--color-text);
    font: 650 14px/1.35 var(--font-sans);
  }
  .guide-instructions p {
    margin-top: 4px;
  }
  .guide-instructions b {
    color: var(--color-text);
    font-weight: 550;
  }
  @container (min-width: 650px) {
    .guide-stages {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
  }
  @container (min-width: 820px) {
    .guide-instructions {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 30px;
    }
  }
  @container (min-width: 1160px) {
    .guide-stages {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @media (max-width: 480px) {
    .flow-guide {
      padding-top: 20px;
    }
    .stage-heading,
    .stage-checks {
      padding-inline: 14px;
    }
  }
</style>
