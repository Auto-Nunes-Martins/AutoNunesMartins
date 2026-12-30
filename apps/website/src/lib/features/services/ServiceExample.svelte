<script lang="ts">
  import { ArrowUpRight, Download } from 'lucide-svelte';
  import ServiceStory from './ServiceStory.svelte';
  import VisitPriorities from './VisitPriorities.svelte';
  import DeliveryChecklist from './DeliveryChecklist.svelte';
  import TradeExample from './TradeExample.svelte';
  import SupportContacts from './SupportContacts.svelte';
  import { standContact } from '../contact/standContact';
  import { contactCard } from './serviceTools';
  import type { ServiceSlug } from './services';

  let {
    slug,
    contact,
  }: {
    slug: ServiceSlug;
    contact: (message: string, opener: HTMLButtonElement) => void;
  } = $props();

  const warrantyMessage = [
    'Gostava de comunicar uma avaria e saber como proceder ao abrigo da garantia.',
    '',
    'Modelo e quilometragem atual — ',
    'Data de entrega — ',
    'Quando surgiu a avaria — ',
    'O que acontece — ',
  ].join('\n');
</script>

<section class="practical" aria-labelledby="example-title">
  <ServiceStory {slug} />
  {#if slug === 'financiamento'}
    <h2 id="example-title">Como ler a proposta</h2>
    <dl class="terms">
      <div>
        <dt>
          <abbr title="Taxa anual de encargos efetiva global">TAEG</abbr><span aria-hidden="true"
            >%</span
          >
        </dt>
        <dd>
          Mostra o custo do crédito em percentagem anual. Inclui os juros e outros encargos, como
          comissões e impostos.
        </dd>
      </div>
      <div>
        <dt>
          <abbr title="Montante total imputado ao consumidor">MTIC</abbr><span aria-hidden="true"
            >€</span
          >
        </dt>
        <dd>
          É o valor total a pagar pelo empréstimo. Inclui o montante financiado e os custos do
          crédito.
        </dd>
      </div>
    </dl>
    <p class="note">
      As condições dependem da análise do pedido. O formulário serve apenas para pedir informações.
    </p>
    <a
      class="action"
      href="https://clientebancario.bportugal.pt/pt-pt/taxas-de-juro-no-credito-aos-consumidores"
      target="_blank"
      rel="noopener noreferrer"
      tabindex="0">Consultar o Banco de Portugal <ArrowUpRight size={17} aria-hidden="true" /></a
    >
  {:else if slug === 'retoma'}
    <h2 id="example-title">Exemplo de retoma</h2>
    <TradeExample />
  {:else if slug === 'consultoria-automovel'}
    <h2 id="example-title">O que testar na visita</h2>
    <VisitPriorities />
    <a class="action" href="/viaturas" tabindex="0"
      >Ver viaturas disponíveis <ArrowUpRight size={18} aria-hidden="true" /></a
    >
  {:else if slug === 'revisao-e-preparacao'}
    <h2 id="example-title">A confirmar na entrega</h2>
    <DeliveryChecklist />
    <button
      class="action"
      type="button"
      aria-haspopup="dialog"
      onclick={(event) =>
        contact(
          'Gostava de confirmar o que foi feito na última revisão e a próxima manutenção prevista para uma viatura.',
          event.currentTarget,
        )}
    >
      Perguntar pela última revisão <ArrowUpRight size={18} aria-hidden="true" />
    </button>
  {:else if slug === 'garantia'}
    <h2 id="example-title">O que confirmar por escrito</h2>
    <dl class="compare">
      <div>
        <dt>Prazo</dt>
        <dd>A data de início da garantia e o período de validade.</dd>
      </div>
      <div>
        <dt>Cobertura</dt>
        <dd>Os componentes abrangidos e as exclusões previstas nas condições.</dd>
      </div>
      <div>
        <dt>Assistência</dt>
        <dd>O contacto para comunicar o problema e os documentos a apresentar.</dd>
      </div>
    </dl>
    <button
      class="action"
      type="button"
      aria-haspopup="dialog"
      onclick={(event) => contact(warrantyMessage, event.currentTarget)}
    >
      Comunicar uma avaria <ArrowUpRight size={18} aria-hidden="true" />
    </button>
  {:else}
    <h2 id="example-title">Contacto da equipa</h2>
    <p class="contact-copy">
      Guarde os dois números e o email do stand num só contacto para os ter à mão quando precisar.
    </p>
    <SupportContacts />
    <a
      class="action"
      tabindex="0"
      href={contactCard(standContact)}
      download="Auto-Nunes-Martins.vcf"
    >
      Guardar contacto <Download size={17} strokeWidth={1.7} aria-hidden="true" />
    </a>
  {/if}
</section>

<style>
  .practical {
    position: relative;
    border-left: 1px solid var(--line);
    padding-left: clamp(24px, 4vw, 64px);
    min-width: 0;
    font-size: var(--copy-size);
    line-height: 1.55;
    letter-spacing: -0.013em;
    color: var(--copy-color);
  }
  h2 {
    margin: 0 0 15px;
    font-weight: var(--site-heading-weight);
    font-size: clamp(25px, 2.05vw, 32px);
    letter-spacing: -0.04em;
    line-height: 1.15;
    color: var(--text);
  }
  dl,
  dd,
  dt,
  p {
    margin: 0;
    padding: 0;
  }
  dl > div {
    display: grid;
    align-items: baseline;
    padding-block: 15px;
    gap: clamp(14px, 1.7vw, 28px);
    grid-template-columns: minmax(104px, 24%) 1fr;
  }
  dl > div + div {
    border-top: 1px solid var(--line);
  }
  dt {
    color: var(--text);
    font-weight: 550;
    letter-spacing: -0.025em;
  }
  dd,
  p {
    text-wrap: pretty;
  }
  .terms dt {
    font-size: clamp(23px, 1.9vw, 30px);
    line-height: 1.1;
    letter-spacing: -0.045em;
    font-weight: 500;
  }
  .terms abbr {
    text-decoration: none;
  }
  .terms dt span {
    font-size: 0.76em;
    vertical-align: top;
    margin-inline-start: 5px;
    color: var(--red);
  }
  .terms > div {
    align-items: start;
  }
  .note {
    font-size: clamp(14px, 1.05vw, 16px);
    line-height: 1.55;
    margin-top: 12px;
    color: var(--muted);
  }
  a.action,
  button.action {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    gap: 14px;
    margin-top: 10px;
    border: 0;
    border-bottom: 1px solid var(--line);
    padding: 5px 0;
    background: transparent;
    font: inherit;
    font-size: clamp(15px, 1.1vw, 17px);
    font-weight: 525;
    line-height: 1.35;
    text-align: left;
    letter-spacing: -0.018em;
    text-decoration: none;
    cursor: pointer;
    color: var(--text);
  }
  .action :global(svg) {
    flex: none;
    color: var(--red);
  }
  .action:hover,
  .action:focus-visible {
    border-color: currentColor;
  }
  @media (max-width: 980px) {
    dl > div {
      grid-template-columns: 92px 1fr;
      gap: 10px;
    }
  }
  @media (max-width: 820px) {
    .practical { border: none; border-top: 1px solid var(--line); padding: 18px 0 0; }
    h2 {
      margin-bottom: 10px;
    }
    dl > div {
      grid-template-columns: minmax(96px, 25%) 1fr;
      gap: 15px;
      padding-block: 13px;
    }
    .terms dt {
      font-size: 23px;
    }
    .contact-copy {
      margin-top: 16px;
    }
  }
  @media (max-width: 460px) {
    .compare > div {
      grid-template-columns: 1fr;
      gap: 2px;
    }
    .terms > div {
      grid-template-columns: 76px 1fr;
      gap: 12px;
    }
    .terms dt {
      font-size: 22px;
      line-height: 1.2;
    }
    .terms dt span {
      margin-inline-start: 3px;
    }
  }
  @media (max-width: 359px) {
    .terms > div {
      grid-template-columns: 1fr;
      gap: 8px;
    }
  }
</style>
