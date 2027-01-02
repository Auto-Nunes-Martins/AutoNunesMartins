<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { brand } from '$lib/brand/config';
  import type { PageData } from './$types';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import { Archive, ArrowRight } from 'lucide-svelte';
  let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>Vendas anuladas · {brand.name}</title></svelte:head>
<section class="list-frame archive">
  <CollectionTitle title="Vendas anuladas"
    >{#if data.list.total}{data.list.total}{/if}</CollectionTitle
  >
  {#if data.list.items.length}
    <p>Para consulta. Estas vendas ficam fora dos resultados e das exportações de vendas ativas.</p>
    <ul>
      {#each data.list.items as sale (sale.id)}
        <li>
          <a href={crmPath(`/vendas/${sale.id}`)}>
            <div class="identity">
              <strong>{sale.vehicle.brand} {sale.vehicle.model}</strong>
              <span
                >{[
                  sale.vehicle.licensePlate || sale.vehicle.vin || sale.vehicle.year,
                  sale.customer.name,
                ]
                  .filter(Boolean)
                  .join(' · ')}</span
              >
            </div>
            <div class="figure">
              <b><span class="sr-only">Valor à data da venda </span>{formatEUR(sale.salePrice)}</b>
              <span>{formatDate(sale.saleDate)}</span>
            </div>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </li>
      {/each}
    </ul>
    <Pagination
      currentPage={data.list.page}
      totalPages={data.list.totalPages}
      total={data.list.total}
      pageSize={data.list.pageSize}
    />
  {:else}
    <EmptyState
      icon={Archive}
      title="Ainda não há anulações"
      description="As vendas anuladas ficam aqui para consulta e saem dos resultados e das exportações de vendas ativas."
    >
      {#snippet actions()}
        <a class="open" href={crmPath('/vendas')}
          >Consultar vendas <ArrowRight size={16} aria-hidden="true" /></a
        >
      {/snippet}
    </EmptyState>
  {/if}
</section>

<style>
  .archive {
    padding-block: 18px 48px;
    max-width: 1080px;
  }
  p,
  span:not(.sr-only) {
    font: 520 14px/1.48 var(--font-sans);
    color: var(--color-text-muted);
  }
  p {
    margin-block-start: 12px;
  }
  ul {
    margin-top: 24px;
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  li a {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content auto;
    gap: 16px;
    align-items: center;
    padding: 16px 8px;
  }
  a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  a:global([data-crm-press]) {
    background: var(--brand-faint);
  }
  .identity,
  .figure {
    display: grid;
    gap: 5px;
  }
  .identity {
    overflow-wrap: anywhere;
  }
  .figure {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  b {
    font: 580 18px/1.4 var(--font-numeric);
    white-space: nowrap;
  }
  strong {
    font: 680 16px/1.4 var(--font-sans);
  }
  .open {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 0 18px;
    min-height: 44px;
    background: var(--color-text);
    color: var(--color-bg-1);
    font: 615 14px/1.4 var(--font-sans);
    border-radius: 24px;
  }
  .open:global([data-crm-press]) {
    background: var(--action);
    color: var(--action-ink);
  }
  @media (hover: hover) {
    a:hover :global(svg) {
      translate: 3px 0;
    }
    li a:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    a :global(svg) {
      transition:
        background 0.16s,
        translate 0.18s var(--ease-brand);
    }
  }
  @media (max-width: 540px) {
    li a {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 10px;
      padding-inline: 0;
    }
    li a :global(svg) {
      grid-column: 2;
      grid-row: 1/3;
    }
    .figure {
      display: flex;
      align-items: baseline;
      gap: 10px;
      justify-content: space-between;
      flex-wrap: wrap;
    }
  }
</style>
