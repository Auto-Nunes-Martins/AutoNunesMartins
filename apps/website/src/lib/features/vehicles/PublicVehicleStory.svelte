<script lang="ts">
  import type { PublicVehicle } from '$lib/publicVehicles';
  import Accordion from '../ui/Accordion.svelte';
  import { Check } from 'lucide-svelte';

  let { vehicle }: { vehicle: PublicVehicle } = $props();
  const equipment = $derived([
    ...new Set(
      (vehicle.specifications?.equipment ?? []).map((item) =>
        item.trim().replace(/^(?:✅|✓|✔)\uFE0F?\s*/u, '').trim(),
      ).filter(Boolean),
    ),
  ]);
  const questions = $derived([
    {
      question:
        vehicle.availability === 'RESERVED'
          ? 'Esta viatura está reservada. E agora?'
          : 'Como preparar uma visita?',
      answer:
        vehicle.availability === 'RESERVED'
          ? 'Antes de se deslocar, pergunte ao stand se a reserva se mantém. Pode também explorar as viaturas com preços próximos no fim desta página.'
          : `Confirme a disponibilidade do ${vehicle.brand} ${vehicle.model} e combine o dia e a hora com o stand. Se pretende fazer um ensaio de condução, pergunte antecipadamente pelas condições.`,
    },
    {
      question: ['ELECTRIC', 'PLUGIN_HYBRID'].includes(vehicle.fuel)
        ? 'O que perguntar sobre a bateria e o carregamento?'
        : vehicle.fuel === 'HYBRID'
          ? 'O que perguntar sobre o sistema híbrido?'
          : vehicle.fuel === 'LPG'
            ? 'O que confirmar sobre o sistema GPL?'
            : 'Que informação de manutenção devo pedir?',
      answer: ['ELECTRIC', 'PLUGIN_HYBRID'].includes(vehicle.fuel)
        ? 'Peça informação sobre o estado da bateria, os cabos incluídos e as opções de carregamento desta unidade. Confirme a autonomia e as condições de qualquer cobertura aplicável.'
        : vehicle.fuel === 'HYBRID'
          ? 'Peça os registos de manutenção e informação sobre o estado da bateria do sistema híbrido. Confirme as condições de qualquer cobertura aplicável a esta unidade.'
          : vehicle.fuel === 'LPG'
            ? 'Pergunte pelos registos de manutenção do sistema GPL e pela documentação e inspeções aplicáveis ao depósito e à instalação.'
            : 'Peça os registos de manutenção disponíveis, a data e a quilometragem da última intervenção e as próximas operações previstas. Confirme também a inspeção e a documentação da viatura.',
    },
    {
      question: 'O que confirmar antes de decidir?',
      answer: `${vehicle.price === null ? 'Peça o preço e as condições de venda por escrito.' : 'Confirme por escrito o preço final e o que está incluído.'} Esclareça as condições de entrega e de garantia aplicáveis. Na visita, verifique o estado da viatura e experimente os equipamentos que são importantes para si.`,
    },
  ]);
</script>

<div class="public-story">
  {#if equipment.length}
    <section class="story-section" aria-labelledby="vehicle-equipment-title">
      <h2 id="vehicle-equipment-title">Equipamento<span>.</span></h2>
      <ul>
        {#each equipment as item}<li>
            <Check size={16} strokeWidth={1.7} aria-hidden="true" />{item}
          </li>{/each}
      </ul>
    </section>
  {/if}

  <section class="story-section visit" aria-labelledby="vehicle-visit-title">
    <h2 id="vehicle-visit-title">Antes da visita<span>.</span></h2>
    {#key vehicle.slug}<Accordion items={questions} idPrefix={'visit-' + vehicle.slug} />{/key}
  </section>
</div>

<style>
  .public-story { grid-column: 1; min-width: 0; }
  .story-section { padding-block: clamp(32px, 3.2vw, 52px); }
  .visit { border-top: 1px solid var(--line); }
  h2 {
    margin: 0 0 22px;
    font: var(--site-heading-weight) clamp(25px, 2.2vw, 36px)/1.15 var(--site-font);
    letter-spacing: var(--site-heading-track);
  }
  h2 span, li :global(svg) { color: var(--red); }
  ul {
    display: grid;
    gap: 16px 36px;
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: flex;
    gap: 10px;
    font-size: clamp(15px, 1.15vw, 17px);
    line-height: 1.5;
    letter-spacing: var(--site-copy-track);
    overflow-wrap: anywhere;
  }
  li :global(svg) { flex-shrink: 0; margin-top: .24em; }
  .visit :global(.answer > p) { max-width: 58ch; }
  @media (min-width: 701px) {
    ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>
