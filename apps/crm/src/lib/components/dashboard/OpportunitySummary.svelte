<script lang="ts">
  import { ArrowUpRight, UserRound, UserRoundPlus, Clock3 } from 'lucide-svelte';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { crmPath } from '$lib/paths';
  import { formatInt } from '$lib/utils/format';

  let { data }: { data?: DashboardPayload['opportunities'] } = $props();
  const filters = [
    ['mine', 'As minhas', 'minhas', UserRound],
    ['unassigned', 'Sem responsável', 'sem-responsavel', UserRoundPlus],
    ['overdue', 'Em atraso', 'atrasadas', Clock3],
  ] as const;
</script>

<section class="opportunities" aria-labelledby="opportunity-title">
  <header>
    <h2 id="opportunity-title">Oportunidades</h2>
    <a class="open" href={crmPath('/oportunidades?filtro=abertas')}>
      {#if data?.open}{formatInt(data.open)} {data.open === 1 ? 'aberta' : 'abertas'}{:else}Ver
        todas{/if}
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  </header>
  {#if !data}
    <p>Resumo indisponível</p>
  {:else if !data.open}
    <p>Sem oportunidades abertas</p>
  {:else}
    <div class="pipeline" data-draw>
      {#each filters as [key, label, filter, Icon], i}
        <a
          class="line"
          class:urgent={key === 'overdue' && data[key] > 0}
          style:--n={i}
          href={crmPath('/oportunidades?filtro=' + filter)}
        >
          <div class="glyph">
            <Icon size={18} strokeWidth={1.7} aria-hidden="true" /><ArrowUpRight
              size={17}
              aria-hidden="true"
            />
          </div>
          <strong>{formatInt(data[key])}</strong>
          <span>{label}</span>
        </a>
      {/each}
    </div>
  {/if}
</section>

<style>
  .opportunities {
    container: pipeline/inline-size;
    min-width: 0;
  }
  header,
  .open,
  .glyph {
    display: flex;
    align-items: center;
    gap: 6px;
    justify-content: space-between;
  }
  header {
    flex-wrap: wrap;
  }
  h2 {
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  .open,
  p {
    font: 400 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .open {
    min-height: 40px;
  }
  .open:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  p {
    padding: 18px 0;
  }
  .pipeline {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-top: 14px;
    gap: clamp(8px, 2.4cqi, 20px);
  }
  .line {
    display: flex;
    flex-direction: column;
    position: relative;
    gap: 5px;
    border-top: 1px solid var(--dash-line);
    padding: 13px 10px 12px;
    color: var(--color-text);
    isolation: isolate;
  }
  .line::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, currentColor 5%, transparent),
      transparent
    );
    z-index: -1;
  }
  .line::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(
      ellipse at var(--beam-x, 50%) var(--beam-y, 50%),
      currentColor,
      transparent 75%
    );
  }
  .line:hover::after {
    opacity: 0.1;
  }
  .line.urgent {
    color: var(--color-danger);
    border-color: color-mix(in srgb, currentColor 55%, var(--dash-line));
  }
  .glyph {
    margin-bottom: 5px;
    color: var(--color-text-muted);
  }
  .urgent .glyph {
    color: inherit;
  }
  .glyph :global(svg:last-child) {
    opacity: 0;
  }
  strong {
    font: 650 clamp(30px, 7cqi, 42px)/1.06 var(--font-display);
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
  }
  .line span {
    color: var(--color-text);
    font: 500 clamp(13px, 2.3cqi, 15px)/1.3 var(--font-sans);
  }
  .line:is(:hover, :focus-visible)::before {
    background-color: color-mix(in srgb, currentColor 6%, transparent);
  }
  .line:is(:hover, :focus-visible) .glyph :global(svg:last-child) {
    opacity: 1;
  }
  @media (hover: none) {
    .glyph :global(svg:last-child) {
      opacity: 0.82;
    }
  }
  @container pipeline (width < 412px) {
    .pipeline {
      grid-template-columns: 1fr;
      gap: 0;
      margin-top: 8px;
    }
    .line {
      display: grid;
      grid-template-columns: 26px minmax(0, 1fr) max-content 16px;
      align-items: center;
      gap: 10px;
      padding: 12px 6px;
    }
    .glyph {
      display: contents;
    }
    .glyph :global(svg:last-child) {
      grid-area: 1/4;
      opacity: 0.8;
    }
    strong {
      grid-area: 1/3;
      font-size: 23px;
    }
    .line span {
      grid-area: 1/2;
    }
    .line::before {
      background: none;
    }
    .line.urgent::before {
      background: linear-gradient(
        to left,
        color-mix(in srgb, currentColor 7%, transparent),
        transparent
      );
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .pipeline:not([data-waiting]) .line {
      animation: appear 500ms var(--ease-brand) calc(var(--n) * 60ms) backwards;
    }
    @keyframes appear {
      from {
        opacity: 0.3;
        translate: 0 7px;
      }
    }
    .line::before,
    .line::after,
    .open,
    .line strong,
    a :global(svg) {
      transition:
        background-color 260ms,
        color 240ms,
        opacity 260ms,
        translate 380ms var(--ease-brand);
    }
    .line:is(:hover, :focus-visible) strong {
      translate: 0 -2px;
    }
    .open:is(:hover, :focus-visible) :global(svg),
    .line:is(:hover, :focus-visible) .glyph :global(svg:last-child) {
      translate: 2px -2px;
    }
  }
</style>
