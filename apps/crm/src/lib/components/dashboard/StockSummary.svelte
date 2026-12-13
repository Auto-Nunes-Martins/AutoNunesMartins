<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { formatEUR } from '$lib/utils/format';
  import { ChevronRight } from 'lucide-svelte';
  import type { DashboardAnalytics } from '$lib/server/dashboard';
  let { stock }: { stock: DashboardAnalytics['stock'] } = $props();
  const states = [
    ['AVAILABLE', 'Disponíveis', 'var(--color-success)'],
    ['RESERVED', 'Reservadas', 'var(--color-warning)'],
    ['DOCS_PENDING', 'Documentos pendentes', 'var(--color-danger)'],
  ] as const;
  const total = $derived(stock.reduce((n, r) => n + r.count, 0));
  const priced = $derived(stock.reduce((n, r) => n + r.priced, 0));
  const value = $derived(stock.reduce((n, r) => n + Math.round(Number(r.value) * 100), 0) / 100);
</script>

<section class="stock" aria-label="Stock atual">
  <div class="summary">
    <strong>{total} {total === 1 ? 'viatura' : 'viaturas'} em stock</strong>
    <span>PVP total · {formatEUR(priced || !total ? value : null)}</span>
    {#if priced < total}<small>{total - priced} sem preço</small>{/if}
  </div>
  <div class="states">
    {#each states as [status, label, color]}
      {@const count = stock.find((s) => s.status === status)?.count ?? 0}
      <a href={crmPath('/viaturas?status=' + status)} style:--tone={color}>
        <span>{label}</span>
        <strong>{count}</strong>
        <ChevronRight size={15} />
        <i style:--share={(total ? count / total : 0) * 100 + '%'}></i>
      </a>
    {/each}
  </div>
</section>

<style>
  .stock {
    container: stock / inline-size;
    display: flex;
    flex-wrap: wrap;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    overflow: hidden;
  }
  .summary {
    flex: 1 1 270px;
    display: grid;
    gap: 4px;
    padding: 20px;
    align-content: center;
    background: linear-gradient(120deg, var(--color-bg-3), transparent);
  }
  strong {
    font: 700 20px/1.2 var(--font-sans);
    letter-spacing: -0.03em;
  }
  span,
  small {
    font: 500 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  small {
    font-size: 12px;
  }
  .states {
    flex: 3 1 610px;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  a {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-content: center;
    align-items: center;
    gap: 10px;
    padding: 18px;
    border-left: 1px solid var(--color-border);
  }
  a:hover {
    background: var(--color-interaction-hover);
  }
  a :global(svg) {
    color: var(--color-text-muted);
  }
  i {
    grid-column: 1/-1;
    border-radius: 4px;
    height: 4px;
    background: linear-gradient(
      to right,
      var(--tone) var(--share),
      var(--color-border) var(--share)
    );
  }
  @container stock (width < 620px) {
    .states {
      grid-template-columns: 1fr;
    }
    a {
      border-left: 0;
      border-top: 1px solid var(--color-border);
      padding: 14px 18px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a {
      transition: background-color 180ms;
    }
    a :global(svg) {
      transition: translate 200ms var(--ease-brand);
    }
    a:hover :global(svg) {
      translate: 2px;
    }
  }
</style>
