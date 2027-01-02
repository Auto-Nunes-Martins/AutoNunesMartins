<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ArrowRight, Car, Clock, ListChecks, Tag } from 'lucide-svelte';
  import type { SmartAlerts } from '$lib/server/dashboard';

  interface Props {
    alerts: SmartAlerts;
  }

  let { alerts }: Props = $props();

  const items = $derived(
    [
      alerts.stockAged > 0 && {
        icon: Car,
        action: 'Rever viaturas',
        count: alerts.stockAged,
        label:
          (alerts.stockAged === 1 ? 'disponível há mais de ' : 'disponíveis há mais de ') +
          (alerts.stockAgingDays ?? 60) +
          ' dias',
        href: crmPath('/viaturas?agedStock=true'),
      },
      alerts.tasksDueOrOverdue > 0 && {
        icon: ListChecks,
        action: 'Organizar tarefas',
        count: alerts.tasksDueOrOverdue,
        label:
          alerts.tasksDueOrOverdue === 1
            ? 'tarefa para hoje ou em atraso'
            : 'tarefas para hoje ou em atraso',
        href: crmPath('/tarefas?attention=due'),
      },
      alerts.remindersToday > 0 && {
        icon: Clock,
        action: 'Consultar lembretes',
        count: alerts.remindersToday,
        label: alerts.remindersToday === 1 ? 'lembrete para hoje' : 'lembretes para hoje',
        href: crmPath('/tarefas?attention=reminders'),
      },
      // Draft vehicles have entered stock, typically through a trade-in,
      // but still have no price. Show a warning because they are waiting
      // for the owner to decide on a price before publication.
      alerts.draftVehicles > 0 && {
        icon: Tag,
        action: 'Completar fichas',
        count: alerts.draftVehicles,
        label: alerts.draftVehicles === 1 ? 'rascunho por completar' : 'rascunhos por completar',
        href: crmPath('/viaturas?status=DRAFT'),
      },
    ].filter(
      (x): x is { icon: typeof Car; action: string; count: number; label: string; href: string } =>
        Boolean(x),
    ),
  );

  const hasAny = $derived(items.length > 0);
</script>

{#if hasAny}
  <section class="alerts" class:compact={items.length > 3} aria-label="Alertas do painel">
    <h3>A acompanhar</h3>
    {#each items as item (item.href)}
      <a href={item.href} class="alert-card">
        <span class="symbol" aria-hidden="true"><item.icon size={17} /></span>
        <span class="summary"
          ><span class="label"><strong>{item.count}</strong> {item.label}</span><small
            >{item.action}</small
          ></span
        >
        <ArrowRight size={15} class="arrow" aria-hidden="true" />
      </a>
    {/each}
  </section>
{/if}

<style>
  .alerts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
    column-gap: var(--dash-gap);
    border-block: 1px solid var(--dash-line);
  }
  h3 {
    display: none;
  }
  small {
    display: none;
  }
  @container dashboard (width >= 1040px) {
    h3 {
      display: flex;
      align-items: center;
      font: 600 15px/1.35 var(--font-sans);
      letter-spacing: -0.02em;
      min-height: 40px;
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .alert-card::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      background: radial-gradient(
        ellipse at var(--beam-x, 50%) var(--beam-y, 50%),
        color-mix(in srgb, var(--color-text) 8%, transparent),
        transparent 80%
      );
      transition: opacity 340ms;
    }
    .alert-card:hover::before {
      opacity: 1;
    }
    .alerts {
      display: flex;
      flex-direction: column;
      border: 0;
      border-left: 1px solid var(--dash-line);
      padding-left: var(--dash-gap);
    }
    a + a {
      border-top: 1px solid var(--dash-line);
    }
    .alerts a {
      min-height: 68px;
      gap: 10px;
      padding-inline: 6px;
    }
    .alerts:not(.compact) small {
      display: block;
      margin-top: 3px;
      color: var(--color-text-muted);
      font: 440 12px/1.35 var(--font-sans);
    }
    .alerts a:is(:hover, :focus-visible) small {
      color: var(--color-text);
    }
    .alerts .symbol {
      width: 38px;
      height: 38px;
      flex-shrink: 0;
      margin-right: 2px;
      background: linear-gradient(145deg, var(--color-bg-3), var(--color-bg-1));
    }
    .alerts .label {
      font-weight: 550;
      letter-spacing: -0.01em;
    }
    .alerts.compact a {
      min-height: 51px;
    }
  }
  a {
    display: flex;
    align-items: center;
    padding: 8px 4px;
    min-height: 44px;
    position: relative;
    gap: 6px;
  }
  a:is(:hover, :focus-visible) .symbol {
    color: var(--color-text);
  }
  .symbol {
    width: 32px;
    height: 32px;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
    margin-right: 6px;
    display: grid;
    place-items: center;
  }
  strong {
    font: 650 14px/1.1 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .label {
    font: 500 13px/1.4 var(--font-sans);
    color: color-mix(in srgb, var(--color-text) 88%, transparent);
  }
  a :global(.arrow) {
    color: var(--color-text-muted);
    margin-left: auto;
  }
  a:is(:hover, :focus-visible) {
    background-color: color-mix(in srgb, var(--color-text) 4%, transparent);
  }
  a:is(:hover, :focus-visible) .label {
    color: var(--color-text);
  }
  a:is(:hover, :focus-visible) :global(.arrow) {
    color: var(--color-text);
  }
  a:focus-visible {
    outline: 2px solid var(--color-warning);
    outline-offset: -3px;
  }
  @container dashboard (width < 700px) {
    a {
      min-height: 44px;
      padding-block: 10px;
      gap: 6px;
    }
    strong {
      font-size: 14px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a:is(:hover, :focus-visible) .symbol {
      translate: 2px 0;
    }
    a:is(:hover, :focus-visible) :global(.arrow) {
      translate: 2px -2px;
    }
    a,
    .label,
    .symbol,
    small,
    a :global(.arrow) {
      transition:
        background-color 0.22s,
        color 0.2s,
        translate 0.33s var(--ease-brand);
    }
  }
  :global(.dashboard[data-view="agenda"]) .alerts,
  :global(.dashboard[data-view="cockpit"]) .alerts {
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));
    gap:0 12px;
    padding:0;
    border:0;
  }
  :global(.dashboard:is([data-view="agenda"],[data-view="cockpit"])) .alerts h3 {display:none;}
  :global(.dashboard:is([data-view="agenda"],[data-view="cockpit"])) .alerts .alert-card {display:flex;align-items:center;padding:11px 6px;border:0;border-bottom:1px solid var(--dash-line);gap:10px;}
  :global(.dashboard:is([data-view="agenda"],[data-view="cockpit"])) .alert-card .symbol {width:32px;height:32px;flex-shrink:0;margin:0;}
  :global(.dashboard:is([data-view="agenda"],[data-view="cockpit"])) .alerts .alert-card .summary small {display:block;margin-top:3px;font:400 12px/1.3 var(--font-sans);color:var(--color-text-muted);}
  :global(.dashboard[data-view="agenda"]) .alerts .label {font-weight:550;}
  :global(.dashboard[data-view="cockpit"]) .alerts {border-top:1px solid var(--dash-line);padding-top:2px;}
  :global(.dashboard[data-view="cockpit"]) .alerts .alert-card {border-bottom:0;}
</style>
