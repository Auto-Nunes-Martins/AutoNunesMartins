<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ChevronRight, Car, Clock, ListChecks, Tag } from 'lucide-svelte';
  import type { SmartAlerts } from '$lib/server/dashboard';

  interface Props {
    alerts: SmartAlerts;
  }

  let { alerts }: Props = $props();

  const items = $derived(
    [
      alerts.stockAged > 0 && {
        icon: Car,
        label: `${alerts.stockAged} viatura${alerts.stockAged === 1 ? '' : 's'} em stock há mais de ${alerts.stockAgingDays ?? 60} dias`,
        href: crmPath('/viaturas?agedStock=true'),
      },
      alerts.tasksDueOrOverdue > 0 && {
        icon: ListChecks,
        label: `${alerts.tasksDueOrOverdue} tarefa${alerts.tasksDueOrOverdue === 1 ? '' : 's'} para hoje ou em atraso`,
        href: crmPath('/tarefas?attention=due'),
      },
      alerts.remindersToday > 0 && {
        icon: Clock,
        label: `${alerts.remindersToday} lembrete${alerts.remindersToday === 1 ? '' : 's'} para hoje`,
        href: crmPath('/tarefas?attention=reminders'),
      },
      // Draft vehicles have entered stock, typically through a trade-in,
      // but still have no price. Show a warning because they are waiting
      // for the owner to decide on a price before publication.
      alerts.draftVehicles > 0 && {
        icon: Tag,
        label: `${alerts.draftVehicles} ${alerts.draftVehicles === 1 ? 'rascunho' : 'rascunhos'} por completar`,
        href: crmPath('/viaturas?status=DRAFT'),
      },
    ].filter((x): x is { icon: typeof Car; label: string; href: string } => Boolean(x)),
  );

  const hasAny = $derived(items.length > 0);
</script>

{#if hasAny}
  <section class="alerts" aria-label="Alertas do painel">
    {#each items as item (item.href)}
      <a href={item.href} class="alert-card status-surface" data-tone="warning">
        <span class="symbol" aria-hidden="true"><item.icon size={17} /></span>
        <span class="label">{item.label}</span>
        <ChevronRight size={15} class="arrow" aria-hidden="true" />
      </a>
    {/each}
  </section>
{/if}

<style>
  .alerts {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr));gap:12px}
  .alert-card {
    --status-fade-strength: 8%;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 12px 14px;
    border-radius: var(--radius-card);
  }
  .symbol {
    display: grid;
    place-items: center;
    flex: 0 0 34px;
    height: 34px;
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--status-accent) 10%, transparent);
    color: var(--status-accent);
  }
  .label { flex: 1; min-width: 0; font-size: 13px; font-weight: 550; line-height: 1.5; }
  .alert-card :global(.arrow) { flex: none; color: var(--color-text-muted); }
  .alert-card:is(:hover, :focus-visible) { border-color: color-mix(in srgb, var(--status-accent) 42%, var(--color-border)); }
  .alert-card:is(:hover, :focus-visible) :global(.arrow) { color: var(--status-accent); }
  .alert-card:focus-visible {
    outline: 2px solid var(--color-warning);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .alert-card { transition: border-color 180ms ease; }
    .alert-card :global(.arrow) { transition: color 180ms ease, transform 180ms ease; }
    .alert-card:is(:hover, :focus-visible) :global(.arrow) { transform: translateX(2px); }
  }
</style>
