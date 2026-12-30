<script lang="ts">
  import { Check } from 'lucide-svelte';
  const delivery = [
    'Data e quilometragem da última revisão conhecida.',
    'Registo dos trabalhos e das peças substituídas.',
    'Próxima manutenção prevista, por data ou quilómetros.',
    'Chaves, manuais e acessórios incluídos na entrega.',
  ];

  let confirmed = $state<number[]>([]);
</script>

<p aria-live="polite" aria-atomic="true">
  <span>{confirmed.length} de {delivery.length}</span>
  {confirmed.length === delivery.length ? '· Tudo confirmado' : '· Marque o que já confirmou'}
</p>
<div class="progress" aria-hidden="true"><span style:width={confirmed.length / delivery.length * 100 + '%'}></span></div>
<ul>
  {#each delivery as item, i}
    <li>
      <label>
        <input type="checkbox" value={i} bind:group={confirmed} />
        <span class="mark"><Check size={16} strokeWidth={2.2} aria-hidden="true" /></span>
        {item}
      </label>
    </li>
  {/each}
</ul>

<style>
  p {
    margin: 0 0 7px;
    font-size: 15px;
    color: var(--muted);
  }
  p span {
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }
  .progress { background: var(--line); height: 2px; margin-block: 14px 6px; }
  .progress span { display: block; height: 100%; background: var(--red); }
  @media (prefers-reduced-motion: no-preference) {
    .progress span { transition: width 240ms ease; }
  }
  @media (scripting: none) { p, .progress { display: none; } }
  ul {
    padding: 0;
    margin: 0;
    list-style: none;
  }
  li + li {
    border-top: 1px solid var(--line);
  }
  label {
    position: relative;
    display: grid;
    grid-template-columns: 21px 1fr;
    align-items: start;
    gap: 14px;
    cursor: pointer;
    padding-block: 12px;
    text-wrap: pretty;
  }
  input {
    position: absolute;
    top: 14px;
    left: 0;
    width: 21px;
    height: 21px;
    margin: 0;
    cursor: pointer;
    opacity: 0;
  }
  .mark {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    margin-top: 2px;
    height: 21px;
    border: 1px solid var(--muted);
    border-radius: 4px;
    color: transparent;
  }
  label:hover .mark {
    border-color: var(--text);
  }
  input:checked + .mark {
    color: white;
    background: #d20d15;
    border-color: #d20d15;
  }
  input:focus-visible + .mark {
    outline: 2px solid var(--text);
    outline-offset: 3px;
  }
  @media (forced-colors: active) {
    input {
      opacity: 1;
    }
    .mark {
      visibility: hidden;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .mark {
      transition:
        background-color 200ms,
        border-color 200ms;
    }
    input:checked + .mark :global(svg) {
      animation: confirm 230ms ease-out;
    }
    @keyframes confirm {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0);
      }
    }
  }
</style>
