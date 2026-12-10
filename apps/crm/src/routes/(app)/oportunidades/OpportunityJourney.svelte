<script lang="ts">
  import { ArrowLeft, Check, ChevronDown, Flag, X } from 'lucide-svelte';
  import type { OpportunityDetail, OpportunityStage } from '@anm/types';

  let {
    item,
    stages,
    back,
  }: { item: OpportunityDetail; stages: OpportunityStage[]; back: string } = $props();
  const active = $derived(item.state === 'OPEN');
  const sold = $derived(item.state === 'WON' && !!item.sale && !item.sale.cancelledAt);
  const outcome = $derived(
    sold
      ? 'Venda registada'
      : item.state === 'LOST'
        ? 'Perdida'
        : item.state === 'VOID' || item.sale?.cancelledAt
          ? item.sale
            ? 'Venda anulada'
            : 'Venda removida'
          : item.state === 'WON'
            ? 'Venda por confirmar'
            : 'Venda',
  );
  const confirmed = $derived(new Set(item.stageProgress?.reachedIds ?? [item.stage.id]));
  const steps = $derived([
    ...stages.map((stage) => {
      const current = stage.id === item.stage.id;
      const reached = current || confirmed.has(stage.id);
      return {
        id: stage.id,
        name: stage.name,
        current: current && active,
        reached,
        outcome: false,
        status: current
          ? active
            ? 'Etapa atual'
            : 'Última etapa atingida'
          : reached
            ? 'Passagem registada'
            : 'Sem passagem registada',
        detail: current
          ? active
            ? 'É a etapa atual desta oportunidade.'
            : 'Foi a última etapa comercial registada antes do encerramento.'
          : reached
            ? 'O histórico regista a passagem por esta etapa.'
            : 'O histórico disponível não regista passagem por esta etapa.',
      };
    }),
    {
      id: '',
      name: outcome,
      current: !active,
      reached: sold,
      outcome: true,
      status: active ? 'Sem venda registada' : 'Desfecho',
      detail: active
        ? 'A oportunidade continua aberta. Ainda não há uma venda associada.'
        : sold
          ? 'A venda associada está registada e ativa.'
          : item.state === 'LOST'
            ? 'A oportunidade foi encerrada como perdida.'
            : outcome === 'Venda anulada'
              ? 'A venda associada foi anulada.'
              : outcome === 'Venda removida'
                ? 'A venda anteriormente associada foi removida.'
                : 'O registo de venda carece de confirmação.',
    },
  ]);
  let width = $state(0);
  const compact = $derived(
    (width > 0 && width < 520) || stages.length > 4 || stages.some((s) => s.name.length > 26),
  );
  let expanded = $state(false);
  let inspected = $state<string | null>(null);
  const selected = $derived(steps.find((step) => step.id === inspected));
</script>

<section class="journey" bind:clientWidth={width} aria-label="Percurso comercial">
  <div class="topline">
    <span>{active ? 'Etapa atual' : 'Desfecho da oportunidade'}</span>
    <a class="back" href={back} aria-label="Lista de oportunidades"
      ><ArrowLeft size={16} />
      <span>Lista<span class="back-context"> de oportunidades</span></span></a
    >
  </div>
  <div class="phase">
    <h3>{active ? item.stage.name : outcome}</h3>
    {#if compact}<button
        type="button"
        class="toggle"
        aria-expanded={expanded}
        aria-controls="opportunity-stages"
        onclick={() => {
          expanded = !expanded;
          if (!expanded) inspected = null;
        }}
      >
        {expanded ? 'Recolher' : 'Ver percurso'}
        <ChevronDown size={17} aria-hidden="true" />
      </button>{/if}
  </div>
  <div
    hidden={compact && !expanded}
    role="group"
    aria-label="Etapas comerciais"
    id="opportunity-stages"
  >
    <ol class:compact>
      {#each steps as step (step.id)}
        <li
          aria-current={step.current ? 'step' : undefined}
          class:current={step.current}
          class:reached={step.reached}
          class:sold={sold && step.outcome}
        >
          <button
            type="button"
            class="step"
            aria-expanded={inspected === step.id}
            aria-controls="opportunity-stage-detail"
            onclick={() => (inspected = inspected === step.id ? null : step.id)}
            onkeydown={(e) => {
              if (e.key === 'Escape') inspected = null;
            }}
          >
            <span class="marker" aria-hidden="true">
              {#if step.outcome && !step.reached}{#if active}<Flag size={17} />{:else}<X
                    size={17}
                  />{/if}
              {:else if step.current && active}<i></i>{:else if step.reached}<Check
                  size={18}
                  strokeWidth={2.5}
                />{/if}
            </span>
            <span>{step.name}<span class="sr-only"> · {step.status}</span></span>
          </button>
        </li>
      {/each}
    </ol>
    <div id="opportunity-stage-detail" aria-live="polite">
      {#if selected}<p><strong>{selected.name}</strong> · {selected.detail}</p>{/if}
    </div>
    {#if item.stageProgress?.earlierNames.length}<p>
        Também registado no histórico · {item.stageProgress.earlierNames.join(' · ')}
      </p>{/if}
  </div>
</section>

<style>
  .journey {
    min-width: 0;
    padding-block: 0 12px;
  }
  .topline,
  .phase {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }
  .topline {
    color: var(--color-text-muted);
    font-weight: 550;
    font-size: 15px;
  }
  .back,
  .toggle {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
  }
  .back:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  h3 {
    font: 720 clamp(28px, 2.4vw, 36px)/1.15 var(--font-display);
    letter-spacing: -0.02em;
  }
  ol {
    margin: 18px 0 0;
    padding: 0;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    list-style: none;
  }
  li {
    position: relative;
    min-width: 0;
  }
  li:not(:last-child)::after {
    content: '';
    position: absolute;
    inset: 23px 4px auto 42px;
    border-top: 2px solid var(--color-border-strong);
    pointer-events: none;
  }
  .step {
    position: relative;
    display: grid;
    align-content: start;
    justify-items: start;
    gap: 8px;
    width: 100%;
    min-height: 78px;
    height: 100%;
    text-align: start;
    border-radius: var(--radius-btn);
    padding: 7px 5px;
    font: 590 17px/1.3 var(--font-display);
    color: var(--color-text-muted);
    box-shadow: none;
    overflow-wrap: anywhere;
  }
  .marker {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 2px solid var(--color-border-strong);
  }
  .reached .marker {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .current .step {
    color: var(--color-text);
    font-weight: 720;
  }
  .current .marker {
    background: var(--color-red);
    border-color: var(--color-red);
    color: white;
  }
  .current .marker i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: white;
  }
  .sold .marker {
    background: var(--color-success);
    border-color: var(--color-success);
    color: var(--color-bg-0);
  }
  .step[aria-expanded='true'] {
    background: var(--color-bg-2);
  }
  .toggle {
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    padding: 6px 12px;
    font-weight: 600;
  }
  .toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  ol.compact {
    grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
    grid-auto-flow: row;
    gap: 6px 0;
  }
  p {
    color: var(--color-text-muted);
    font-size: 15px;
    margin: 9px 0 0;
    line-height: 1.55;
  }
  p strong {
    color: var(--color-text);
  }
  .back:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background-color 140ms;
    }
    .toggle :global(svg) {
      transition: transform 150ms;
    }
  }
  @container detail (max-width:519px) {
    .back-context {
      display: none;
    }
    .phase {
      align-items: center;
    }
    ol.compact {
      grid-template-columns: 1fr;
      gap: 0;
      margin-top: 12px;
    }
    .step {
      grid-template-columns: 32px minmax(0, 1fr);
      align-content: center;
      align-items: center;
      min-height: 54px;
      padding: 4px 6px;
      gap: 12px;
    }
    li:not(:last-child)::after {
      inset: 44px auto -9px 21px;
      border: 0;
      border-left: 2px solid var(--color-border-strong);
    }
  }
</style>
