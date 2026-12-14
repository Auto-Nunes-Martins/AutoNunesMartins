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

  let active = $state<string>();
  const segments = $derived.by(() => {
    let offset = 0;
    return states.map(([status, label, color]) => {
      const row = stock.find((r) => r.status === status);
      const count = row?.count ?? 0;
      const share = total ? (100 * count) / total : 0;
      const part = {
        status,
        label,
        color,
        count,
        share,
        offset,
        price: row?.priced ? Number(row.value) : null,
      };
      offset += share;
      return part;
    });
  });
  const focus = $derived(segments.find((r) => r.status === active));
</script>

<section class="stock" aria-label="Stock atual">
  <header>
    <h3>Valor em stock</h3>
    <span class="sr-only">{total} {total === 1 ? 'viatura' : 'viaturas'} em stock</span>
  </header>
  <div class="summary">
    <div class="wheel" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="52" stroke="var(--color-border)" />
        {#each segments as segment}
          {#if segment.count}
            {@const arc =
              segment.share === 100 ? 100 : Math.max(segment.share * 0.5, segment.share - 1.1)}
            <circle
              cx="60"
              cy="60"
              r="52"
              pathLength="100"
              stroke={segment.color}
              class:muted={focus && focus !== segment}
              stroke-dasharray={arc + ' ' + (100 - arc)}
              stroke-dashoffset={-segment.offset}
            />
          {/if}
        {/each}
      </svg>
      <strong>{focus?.count ?? total}</strong><span
        >{focus ? Math.round(focus.share) + '%' : 'Viaturas'}</span
      >
    </div>
    <div class="values">
      <span>{focus?.label ?? 'PVP total'}</span>
      <b>{formatEUR(focus ? focus.price : priced || !total ? value : null)}</b>
      <small
        >{#if focus}PVP do grupo{:else if priced < total}{total - priced} sem preço{:else}Preço
          médio · {formatEUR(priced ? value / priced : null)}{/if}</small
      >
    </div>
  </div>
  {#each segments as group}
    <a
      href={crmPath('/viaturas?status=' + group.status)}
      style:--tone={group.color}
      onpointerenter={() => (active = group.status)}
      onpointerleave={() => (active = undefined)}
      onfocus={() => (active = group.status)}
      onblur={() => (active = undefined)}
    >
      <i></i>{group.label}<strong>{group.count}</strong><ChevronRight size={16} />
    </a>
  {/each}
</section>

<style>
  .stock {
    container: stock / inline-size;
    min-width: 0;
    background: linear-gradient(140deg, var(--color-bg-2), transparent 72%), var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    overflow: clip;
    display: flex;
    flex-direction: column;
  }
  h3 {
    margin: 20px 20px 0;
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  .summary {
    display: flex;
    align-items: center;
    gap: 6cqi;
    padding: 20px;
    flex: 1;
  }
  .wheel {
    position: relative;
    display: grid;
    align-content: center;
    justify-items: center;
    aspect-ratio: 1;
    width: min(34%, 148px);
    flex-shrink: 0;
  }
  svg {
    position: absolute;
    inset: 0;
    rotate: -90deg;
    width: 100%;
    height: 100%;
    fill: none;
    stroke-width: 9;
  }
  .muted {
    opacity: 0.22;
  }
  strong,
  b {
    font-variant-numeric: tabular-nums;
  }
  .wheel strong {
    font: 720 clamp(20px, 7cqi, 34px)/1.2 var(--font-sans);
    letter-spacing: -0.03em;
  }
  span,
  small {
    font: 500 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
  }
  b {
    display: block;
    font: 690 clamp(17px, 5.6cqi, 28px)/1.3 var(--font-sans);
    letter-spacing: -0.035em;
    margin: 4px 0;
    overflow-wrap: anywhere;
  }
  a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 20px;
    background: var(--color-control, var(--color-bg-0));
    border-top: 1px solid var(--color-border);
    font: 500 14px/1.5 var(--font-sans);
  }
  a strong {
    margin-left: auto;
  }
  i {
    height: 8px;
    width: 8px;
    border-radius: 3px;
    background: var(--tone);
  }
  a :global(svg) {
    color: var(--color-text-muted);
  }
  a:hover {
    background: var(--color-bg-2);
  }
  @container stock (width < 380px) {
    .summary {
      padding: 16px 14px;
      gap: 12px;
    }
    a {
      padding-inline: 14px;
    }
    small {
      font-size: 11px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    circle {
      transition:
        opacity 190ms,
        stroke-dasharray 320ms var(--ease-brand),
        stroke-dashoffset 320ms var(--ease-brand);
    }
    a {
      transition: background-color 180ms;
    }
  }
</style>
