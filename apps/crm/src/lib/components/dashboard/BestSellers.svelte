<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ChevronRight, Trophy } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import type { BestSeller } from '$lib/server/dashboard';

  interface Props {
    items: BestSeller[];
  }

  let { items }: Props = $props();

  // Highest count drives the radial progress fill on each ai-score circle.
  const maxCount = $derived(items.reduce((m, r) => Math.max(m, r.count), 0));

  function pctFor(count: number): number {
    if (maxCount <= 0) return 0;
    return Math.max(8, Math.round((count / maxCount) * 100));
  }
</script>

<Panel>
  <PanelHeader
    variant="dashboard"
    icon={Trophy}
    title="Mais Vendidos · 12M"
    meta={`${items.length} ${items.length === 1 ? 'modelo' : 'modelos'}`}
    iconClass="text-[var(--color-warning)]"
  />

  {#if items.length === 0}
    <div
      class="best-sellers-body p-8 text-center crm-field-caption"
    >
      Sem dados suficientes
    </div>
  {:else}
    <div class="best-sellers-body">
      {#each items as item (item.rank)}
        {@const pct = pctFor(item.count)}
        <!-- .ai-row layout from the prototype: [circular score] · [name+detail] · [arrow] -->
        <a
          href={crmPath(`/viaturas?brand=${encodeURIComponent(item.brand)}`)}
          aria-label={`${item.rank}. ${item.brand} ${item.model}: ${item.count} vendidos nos últimos 12 meses`}
          class="grid items-center gap-3.5 px-5 py-3 border-b border-[var(--color-border)] last:border-b-0 hover:bg-[color-mix(in_oklab,var(--color-red)_4%,transparent)] transition-colors group"
          style="grid-template-columns: 40px 1fr auto;"
        >
          <!-- ai-score: conic-gradient ring with the rank inside, exactly like prototype -->
          <span
            class="relative inline-flex items-center justify-center h-[38px] w-[38px] rounded-full"
            style="background: conic-gradient(from -90deg, var(--color-red) {pct}%, var(--color-border) {pct}%);"
            aria-hidden="true"
          >
            <span class="absolute inset-[3px] rounded-full bg-[var(--color-bg-1)]" aria-hidden="true"
            ></span>
            <span class="num-value relative z-[1] text-[12px] text-[var(--color-text)]">
              {String(item.rank).padStart(2, '0')}
            </span>
          </span>

          <div class="min-w-0">
            <div
              class="font-display font-semibold text-[14px] tracking-[-0.005em] group-hover:text-[var(--color-red)] transition-colors"
            >
              {item.brand}
              {item.model}
            </div>
            <div class="font-mono text-[11px] text-[var(--color-text-faint)] mt-[2px]">
              <span class="num-value text-[11px]">{item.count}</span> vendidos · 12M
            </div>
          </div>

          <ChevronRight
            class="h-4 w-4 text-[var(--color-red)] group-hover:translate-x-0.5 transition-transform flex-shrink-0"
          />
        </a>
      {/each}
    </div>

    <!-- panel-ft footer (prototype line 1785-1788) -->
    <div
      class="flex items-center justify-between px-5 py-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-muted)]"
    >
      <span>Top {items.length} · últimos 12 meses</span>
      <a
        href={crmPath('/vendas?sortBy=realProfit&sortDir=desc')}
        class="inline-flex items-center gap-1.5 text-[var(--color-red)] font-semibold hover:underline"
      >
        Ver detalhes
        <ChevronRight class="h-3 w-3" />
      </a>
    </div>
  {/if}
</Panel>

<style>
  .best-sellers-body {
    background: var(--color-control, var(--color-bg-0));
  }
  a:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -3px;
  }
</style>
