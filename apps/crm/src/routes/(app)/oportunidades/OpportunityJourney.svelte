<script lang="ts">
  import { Check, ChevronDown, Flag, X } from 'lucide-svelte';
  import Reveal from './Reveal.svelte';
  import type { OpportunityDetail, OpportunityStage } from '@anm/types';

  let {
    item,
    stages,
    onStage,
  }: { item: OpportunityDetail; stages: OpportunityStage[]; onStage: (stage: string) => void } =
    $props();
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
  let expanded = $state(false);
  let inspected = $state<string | null>(null);
  const selected = $derived(steps.find((step) => step.id === inspected));
  let lastDetail = $state<(typeof steps)[number]>();
  $effect(() => {
    if (selected) lastDetail = selected;
  });
</script>

<section class="journey" aria-label="Percurso comercial">
  <span class="label">{active ? 'Etapa atual' : 'Desfecho da oportunidade'}</span>
  <div class="phase">
    <h3>{active ? item.stage.name : outcome}</h3>
    <button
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
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  </div>
  <Reveal open={expanded} id="opportunity-stages">
    <div role="group" aria-label="Etapas comerciais">
      <ol>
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
      <Reveal id="opportunity-stage-detail" open={!!selected}>
        <p aria-live="polite">
          <strong>{lastDetail?.name ?? ''}</strong> · {lastDetail?.detail ?? ''}
        </p>
        {#if active && lastDetail && !lastDetail.outcome && !lastDetail.current}
          <button type="button" class="propose" onclick={() => selected && onStage(selected.id)}
            >Rever mudança para {lastDetail.name}</button
          >
        {/if}
      </Reveal>
      {#if item.stageProgress?.earlierNames.length}<p>
          Também registado no histórico · {item.stageProgress.earlierNames.join(' · ')}
        </p>{/if}
    </div>
  </Reveal>
</section>

<style>
  .journey {
    min-width: 0;
  }
  .label {
    font-size: 12px;
    color: var(--color-text-muted);
    font-weight: 550;
  }
  .phase {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0 10px;
    flex-wrap: wrap;
  }
  h3 {
    font: 700 19px/1.26 var(--font-display);
    overflow-wrap: anywhere;
  }
  .toggle,
  .propose {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    font-size: 13px;
    font-weight: 600;
    padding: 6px 8px;
    border-radius: var(--radius-btn);
    margin-inline-start: -8px;
    color: var(--color-text-muted);
    text-align: left;
  }
  .propose {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
    margin: 0;
  }
  .toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  ol {
    display: grid;
    list-style: none;
    padding: 0;
    margin: 6px 0;
  }
  li {
    position: relative;
    min-width: 0;
  }
  li:not(:last-child)::after {
    content: '';
    position: absolute;
    inset: 44px auto -9px 22px;
    border-left: 2px solid var(--color-border-strong);
    pointer-events: none;
  }
  .step {
    width: 100%;
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    text-align: start;
    padding: 5px 7px;
    min-height: 54px;
    border-radius: var(--radius-btn);
    font: 600 16px/1.3 var(--font-display);
    color: var(--color-text-muted);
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
    background: var(--action);
    border-color: var(--action-edge);
    color: var(--action-ink);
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
  p {
    color: var(--color-text-muted);
    font-size: 14px;
    margin-top: 8px;
    line-height: 1.55;
  }
  p strong {
    color: var(--color-text);
  }
  @media (hover: hover) {
    button:hover {
      background-color: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background-color 0.14s;
    }
    .toggle :global(svg) {
      transition: transform 190ms var(--ease-brand);
    }
  }
</style>
