<script lang="ts">
  import { standTrust } from '../about/standTrust';
  import Accordion from './Accordion.svelte';
  const defaultQuestions = [
    {
      question: 'Como posso visitar o stand?',
      answer:
        'Indique a viatura que quer conhecer e a sua disponibilidade no formulário. Combinamos consigo o próximo passo.',
    },
    {
      question: 'Posso guardar uma viatura?',
      answer:
        'Sim. Use o coração junto de cada carro. A seleção fica guardada neste navegador e pode consultá-la no filtro Guardadas.',
    },
    {
      question: 'Como posso saber mais sobre uma viatura?',
      answer:
        'Abra a página da viatura para ver os detalhes. Se quiser esclarecer alguma questão, fale connosco pelo formulário ou pelos contactos do stand.',
    },
  ];
  let {
    questions = defaultQuestions,
    includeStand = false,
    heading = 'Perguntas frequentes',
    showIntro = false,
  }: {
    questions?: { question: string; answer: string }[];
    heading?: string;
    includeStand?: boolean;
    showIntro?: boolean;
  } = $props();
  const [years, sales] = standTrust.metrics;
  const items = $derived(includeStand && years && sales ? [...questions, {
    question: 'Quem é a Auto Nunes Martins?',
    answer: `Somos um stand de automóveis em Castelo Branco. Em ${years.value} anos de atividade, vendemos mais de ${sales.value} viaturas.`,
  }] : questions);
</script>

<section class="site-faq" class:with-stand={items !== questions} aria-labelledby="faq-heading">
  <div class="faq-heading">
    <h2 id="faq-heading">{heading}<span>.</span></h2>
    {#if showIntro}<p>Visitar, guardar, conhecer melhor.<br />O essencial, sem complicar.</p>{/if}
  </div>
  <Accordion {items} idPrefix="faq" />
</section>

<style>
  @media (min-width: 701px) {
    .with-stand :global(.faq-item:last-child) { display: none; }
  }
  .site-faq {
    width: var(--site-frame, 90%);
    max-width: var(--site-frame-max, 1720px);
    margin: auto;
    padding-block: var(--site-space-section, 86px);
  }
  .faq-heading {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 40px;
    margin-bottom: var(--site-space-heading, 40px);
  }
  h2,
  p {
    margin: 0;
  }
  h2 {
    font-size: var(--site-title-section, clamp(38px, 4.1vw, 64px));
    font-weight: 500;
    letter-spacing: -0.05em;
    line-height: 1.12;
  }
  h2 > span {
    color: var(--red);
  }
  .faq-heading > p {
    color: var(--muted);
    font-size: var(--site-type-reading, 16px);
    line-height: var(--site-leading-reading, 1.7);
    flex-shrink: 0;
  }
  @media (max-width: 850px) {
    .faq-heading {
      display: block;
      margin-bottom: 36px;
    }
    .faq-heading > p {
      margin-top: 22px;
    }
  }
  @media (max-width: 700px) {
    h2 {
      max-width: 13ch;
    }
  }
</style>
