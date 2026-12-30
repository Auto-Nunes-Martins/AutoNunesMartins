<script lang="ts">
  import Accordion from './Accordion.svelte';
  import type { Question } from './pageQuestions';

  let { questions, heading = 'Perguntas frequentes' }: {
    questions: Question[];
    heading?: string;
  } = $props();
</script>

<section class="site-faq" aria-labelledby="faq-heading">
  <h2 id="faq-heading">{heading}<span>.</span></h2>
  {#key questions}
    <Accordion items={questions} idPrefix="faq" />
  {/key}
</section>

<style>
  .site-faq {
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(0, 1.25fr);
    gap: clamp(32px, 5vw, 90px);
    align-items: start;
    width: var(--guide-frame, var(--site-frame, 90%));
    max-width: var(--site-frame-max, 1720px);
    margin-inline: auto;
    padding-block: clamp(44px, 4vw, 74px);
  }
  :global(.service-guide) .site-faq { margin-bottom: clamp(24px, 3vw, 52px); }
  h2 {
    margin: 0;
    max-width: 13ch;
    font: 520 clamp(34px, 3.2vw, 54px)/1.07 var(--site-font);
    letter-spacing: -.05em;
  }
  h2 span { color: var(--red); }
  .site-faq :global(.faq-item button) {
    padding: clamp(18px, 1.5vw, 26px) 0;
    font-size: clamp(17px, 1.3vw, 22px);
    font-weight: 470;
    gap: 12px;
  }
  .site-faq :global(.answer) { padding: 0 36px 22px 0; }
  @media (max-width: 760px) {
    .site-faq { grid-template-columns: 1fr; gap: 22px; padding-block: 36px; }
    h2 { font-size: clamp(26px, 7.5vw, 36px); max-width: none; }
    .site-faq :global(.faq-item button) { font-size: clamp(16px,4.2vw,18px); min-height: 60px; }
    .site-faq :global(.chevron) { margin: 0; width: 18px; height: 18px; }
    .site-faq :global(.answer) { padding-right: 12px; }
  }
</style>
