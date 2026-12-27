<script lang="ts">
  import { ParkingSquare, ScanEye, DoorOpen, Luggage, Armchair, Volume2 } from 'lucide-svelte';

  const situations = [
    {
      label: 'Cidade',
      tips: [
        [ParkingSquare, 'Experimente estacionar num espaço parecido com o que usa todos os dias.'],
        [ScanEye, 'Ao sair de marcha-atrás, veja se consegue observar os dois lados da rua.'],
      ],
    },
    {
      label: 'Família',
      tips: [
        [DoorOpen, 'Leve a cadeira de criança e confirme o espaço que sobra à frente.'],
        [Luggage, 'Experimente colocar o carrinho de bebé na bagageira com a prateleira montada.'],
      ],
    },
    {
      label: 'Viagens',
      tips: [
        [Armchair, 'Ajuste o banco e o volante. Veja se os ombros ficam apoiados ao conduzir.'],
        [Volume2, 'Num percurso conhecido, desligue o rádio e compare o ruído dentro do carro.'],
      ],
    },
  ] as const;

  let current = $state(0);
</script>

<div class="situations" role="group" aria-label="Utilização habitual do carro">
  {#each situations as situation, i}
    <button type="button" aria-pressed={i === current} onclick={() => (current = i)}>
      {situation.label}
    </button>
  {/each}
</div>
<div class="tips" aria-live="polite" aria-atomic="true">
  {#each situations as situation, i}
    <ul class:active={current === i} aria-hidden={i !== current}>
      {#each situation.tips as [Icon, tip]}
        <li><Icon size={23} strokeWidth={1.6} aria-hidden="true" />{tip}</li>
      {/each}
    </ul>
  {/each}
</div>

<style>
  .situations {
    display: flex;
    gap: clamp(16px, 2.5vw, 36px);
    border-bottom: 1px solid var(--line);
  }
  button {
    min-height: 46px;
    margin-bottom: -1px;
    padding: 1px 2px 0;
    color: var(--muted);
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    cursor: pointer;
    font: inherit;
    font-weight: 500;
    letter-spacing: -0.025em;
  }
  button[aria-pressed='true'] {
    color: var(--text);
    border-color: var(--red);
  }
  button:hover {
    color: var(--text);
  }
  .tips {
    display: grid;
    margin-block: 22px 10px;
  }
  ul {
    grid-area: 1 / 1;
    margin: 0;
    padding: 0;
    visibility: hidden;
    opacity: 0;
  }
  ul.active {
    visibility: visible;
    opacity: 1;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: start;
    gap: 15px;
    text-wrap: pretty;
  }
  li + li {
    margin-top: 17px;
  }
  li :global(svg) {
    margin-top: 2px;
    color: var(--text);
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition:
        color 180ms,
        border-color 180ms;
    }
    .active li {
      animation: enter 320ms ease-out both;
    }
    .active li + li {
      animation-delay: 55ms;
    }
    @keyframes enter {
      from {
        opacity: 0.3;
        translate: 8px 0;
      }
    }
  }
</style>
