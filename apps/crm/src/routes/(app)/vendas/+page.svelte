<script lang="ts">
  import ListFreshness from '$lib/components/common/ListFreshness.svelte';
  import ListCount from '$lib/components/common/ListCount.svelte';
  import DatePresets from '$lib/components/common/DatePresets.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { page } from '$app/stores';
  import { ArrowRightLeft, Car, Receipt, ReceiptText } from 'lucide-svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import SortHeading from '$lib/components/common/SortHeading.svelte';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import type { DeliveryStatus } from '@anm/types';
  import { saleOriginLabels, saleOriginSchema } from '@anm/types/sale';
  import type { SaleListItem, SaleListParams } from '$lib/server/sales';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const listView = $derived(data.listView);
  const navigation = filterNavigation(() => $page.url);

  const DELIVERY_OPTIONS: { value: DeliveryStatus; label: string }[] = [
    { value: 'PENDING', label: 'Pendente' },
    { value: 'SCHEDULED', label: 'Agendada' },
    { value: 'DELIVERED', label: 'Entregue' },
  ];

  function setParam(name: string, value: string | undefined) {
    navigation.set(name, value, name === 'q');
  }

  const hasFilters = $derived(
    Boolean(
      data.filters.q || data.filters.origin || data.filters.websiteContact || data.filters.deliveryStatus || data.filters.dateFrom || data.filters.dateTo,
    ),
  );

  function clearFilters() {
    navigation.clear();
  }

  type SortBy = NonNullable<SaleListParams['sortBy']>;
  const sortBy = $derived(data.filters.sortBy ?? 'saleDate');
  const sortDir = $derived(data.filters.sortDir ?? 'desc');

  function setSort(by: SortBy) {
    navigation.setMany({ sortBy: by, sortDir: sortBy === by && sortDir === 'desc' ? 'asc' : 'desc' });
  }

</script>

<svelte:head>
  <title>Vendas · Auto Nunes Martins</title>
</svelte:head>

{#snippet sortHeading(by: SortBy, label: string, accessibleLabel: string)}
  <SortHeading {label} {accessibleLabel} direction={sortBy === by ? sortDir : undefined} onclick={() => setSort(by)} />
{/snippet}

{#snippet vehicleThumbnail(vehicle: SaleListItem['vehicle'])}
  {@const src = vehicle.thumbnailUrl ?? vehicle.thumbnailOriginalUrl}
  <span class="sale-thumbnail" aria-hidden="true">
    <Car size={16} />
    {#if src}
      {#key src}
        <img
          {src}
          alt=""
          loading="lazy"
          decoding="async"
          use:photoFallback={vehicle.thumbnailOriginalUrl ?? null}
          onerror={(event) => event.currentTarget.classList.add('sale-photo-unavailable')}
          onload={(event) => event.currentTarget.classList.remove('sale-photo-unavailable')}
        />
      {/key}
    {/if}
  </span>
{/snippet}

<section class="list-frame pt-8 pb-12 space-y-6">
  <ListHeading title="Vendas" exportUrl={crmPath('/vendas/export')} query={$page.url.search}>
    <Button variant="outline" href={crmPath('/vendas/anuladas')}>
      <ReceiptText size={16} aria-hidden="true" />
      <span class="action-text">Vendas anuladas</span>
    </Button>
  </ListHeading>

  <ListFilterBar
    label="Pesquisar vendas"
    placeholder="Pesquisar por viatura, cliente, NIF ou número de fatura…"
    value={data.filters.q ?? ''}
    onSearch={(value) => setParam('q', value || undefined)}
    onCommit={navigation.flush}
    onClear={hasFilters ? clearFilters : undefined}
    active={[
      [data.filters.origin && saleOriginLabels[data.filters.origin], () => navigation.set('origin', undefined)],
      [DELIVERY_OPTIONS.find((option) => option.value === data.filters.deliveryStatus)?.label, () => navigation.set('deliveryStatus', undefined)],
      [data.filters.dateFrom && 'Desde ' + formatDate(data.filters.dateFrom), () => navigation.set('dateFrom', undefined)],
      [data.filters.dateTo && 'Até ' + formatDate(data.filters.dateTo), () => navigation.set('dateTo', undefined)],
      [data.filters.websiteContact === '1' && 'Com pedido pelo website', () => navigation.set('websiteContact', undefined)],
    ]}
  >
    <DatePresets from={data.filters.dateFrom} to={data.filters.dateTo}
      onChange={(dateFrom, dateTo) => navigation.setMany({dateFrom,dateTo})} />
    <div class="list-filter-fields">
      <label class:applied={Boolean(data.filters.origin)}>
        <span class="crm-field-caption mb-1">Origem do negócio</span>
        <select value={data.filters.origin ?? ''} onchange={(e) => setParam('origin', e.currentTarget.value)}
          class="crm-filter-select list-filter-control">
          <option value="">Todas as origens</option>
          {#each saleOriginSchema.options as value (value)}
            <option value={value}>{saleOriginLabels[value]}</option>
          {/each}
        </select>
      </label>
      <label class:applied={Boolean(data.filters.deliveryStatus)}>
        <span
          class="crm-field-caption mb-1"
        >
          Estado da entrega
        </span>
        <select
          value={data.filters.deliveryStatus ?? ''}
          onchange={(e) => setParam('deliveryStatus', e.currentTarget.value || undefined)}
          class="crm-filter-select list-filter-control"
        >
          <option value="">Todos os estados</option>
          {#each DELIVERY_OPTIONS as o (o.value)}
            <option value={o.value}>{o.label}</option>
          {/each}
        </select>
      </label>

      <label class:applied={Boolean(data.filters.dateFrom)}>
        <span
          class="crm-field-caption mb-1"
        >
          Venda desde
        </span>
        <DateInput
          value={data.filters.dateFrom ?? ''}
          oncommit={date => setParam('dateFrom', date || undefined)}
          class="list-filter-control"
        />
      </label>

      <label class:applied={Boolean(data.filters.dateTo)}>
        <span
          class="crm-field-caption mb-1"
        >
          Venda até
        </span>
        <DateInput
          value={data.filters.dateTo ?? ''}
          oncommit={date => setParam('dateTo', date || undefined)}
          class="list-filter-control"
        />
      </label>
    </div>
    <label class="contact-filter">
      <input type="checkbox" checked={data.filters.websiteContact === '1'}
        onchange={(e) => setParam('websiteContact', e.currentTarget.checked ? '1' : undefined)} />
      Só com pedido pelo website
    </label>
  </ListFilterBar>

  <ListFreshness snapshot={$listView} />
  <!-- Streamed table -->
  <Panel busy={$listView.updating}>
    {#snippet header()}
      {#await $listView.value ?? data.list}
        <ListCount updating />
      {:then list}
        <ListCount label={list._error ? undefined : list.total + (list.total === 1 ? ' registada' : ' registadas')} updating={$listView.updating} />
      {/await}
    {/snippet}
    {#await $listView.value ?? data.list}
      <div class="crm-list-stack">
        {#each Array(6) as _, i (i)}
          <div class="crm-list-card"><Skeleton width="100%" height="36px" /></div>
        {/each}
      </div>
    {:then list}
      {#if list._error}
        <div class="p-4">
          <InlineNotice title={list._error}>
            {#snippet actions()}<ErrorRecovery status={list._status ?? 503} />{/snippet}
          </InlineNotice>
        </div>
      {:else if list.items.length === 0}
        <EmptyState
          icon={Receipt}
          title="Nenhuma venda encontrada"
          description={hasFilters
            ? 'Ajusta os filtros para ver mais resultados.'
            : 'Ainda não foram registadas vendas. Cria a primeira a partir de uma viatura disponível.'}
        >
          {#snippet actions()}
            {#if hasFilters}
              <Button variant="outline" size="md" onclick={clearFilters}>Limpar filtros</Button>
            {/if}
          {/snippet}
        </EmptyState>
      {:else}
        <div class="crm-list-stack md:hidden">
          {#each list.items as s (s.id)}
            <a
              href={crmPath('/vendas/' + s.id)}
              class="crm-list-card row-link grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
            >
              <div class="min-w-0 space-y-1.5">
                <div class="flex min-w-0 items-center gap-2">
                  {@render vehicleThumbnail(s.vehicle)}
                  <div class="min-w-0">
                    <div class="crm-list-title line-clamp-2 wrap-anywhere">
                      {s.vehicle.brand} {s.vehicle.model}
                    </div>
                    <div class="truncate text-[11px] text-[var(--color-text-muted)]" title={s.customer.name}>
                      {s.vehicle.licensePlate ?? s.vehicle.year} · {s.customer.name}
                    </div>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge status={s.deliveryStatus} />
                  {#if s.hasTradeIn}<span
                      class="inline-flex items-center gap-1 text-[10px] text-[var(--color-warning)]"
                    >
                      <ArrowRightLeft class="h-3 w-3" /> Retoma
                    </span>{/if}
                </div>
              </div>
              <div class="text-right">
                <div
                  class="num-value text-[13px] {Number(s.realProfit) < 0
                    ? 'text-[var(--color-danger)]'
                    : 'text-[var(--color-success)]'}"
                  title="Resultado estimado"
                >
                  {formatEUR(s.realProfit)}
                </div>
                <div class="text-[11px] text-[var(--color-text-muted)]">
                  {formatDate(s.saleDate)}
                </div>
              </div>
            </a>
          {/each}
        </div>

        <!-- Desktop: sale amounts, costs and profit alongside delivery details. -->
        <!-- Keyboard access to native horizontal scrolling. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class="crm-list-scroll hidden md:block overflow-x-auto"
          tabindex="0"
          role="region"
          aria-label="Vendas — tabela com deslocamento horizontal"
        >
          <table class="crm-table crm-list-table sales-table w-full min-w-[1040px] text-[13px]">
            <thead>
              <tr>
                <th
                  class="sale-vehicle-heading text-left px-4 py-3"
                >
                  Viatura
                </th>
                <th
                  class="text-left px-4 py-3"
                >
                  Cliente
                </th>
                {@render sortHeading('saleDate', 'Data', 'Ordenar vendas por data')}
                <th
                  class="text-right px-4 py-3"
                >
                  Compra
                </th>
                {@render sortHeading('salePrice', 'Venda', 'Ordenar vendas por valor')}
                <th
                  class="text-right px-4 py-3"
                >
                  Custo despesas
                </th>
                <th
                  class="text-right px-4 py-3"
                >
                  IVA viatura
                </th>
                <th
                  class="text-right px-4 py-3"
                  title="Comissão líquida de financiamento incluída no resultado"
                >
                  Comissão líquida
                </th>
                {@render sortHeading('realProfit', 'Resultado', 'Ordenar vendas por lucro')}
                <th
                  class="text-left px-4 py-3"
                >
                  Entrega
                </th>
              </tr>
            </thead>
            <tbody>
              {#each list.items as s (s.id)}
                {@const isLoss = Number(s.realProfit) < 0}
                <tr use:linkedRow class="linked-row">
                  <td class="px-4 py-3">
                    <a href={crmPath(`/vendas/${s.id}`)} class="row-link flex items-center gap-2.5">
                      {@render vehicleThumbnail(s.vehicle)}
                      <div class="min-w-0">
                        <div
                          class="crm-list-title line-clamp-2 wrap-anywhere"
                        >
                          {s.vehicle.brand}
                          {s.vehicle.model}
                        </div>
                        <div
                          class="font-mono text-[10px] tracking-[0.04em] text-[var(--color-text-faint)] flex items-center gap-x-1 gap-y-0.5 flex-wrap mt-0.5"
                        >
                          <span class="max-w-full truncate" title={s.vehicle.licensePlate ?? s.vehicle.vin ?? undefined}>
                            {#if s.vehicle.licensePlate || s.vehicle.vin}
                              <span class="text-[var(--color-text-muted)]">{s.vehicle.licensePlate ?? s.vehicle.vin}</span>
                              ·
                            {/if}
                            {s.vehicle.year}
                          </span>
                          {#if s.hasTradeIn}
                            <!-- Same pill pattern as "Em destaque" on /viaturas/[id]:
                                 border + tinted bg + uppercase mono text. Visible
                                 on a scan without crowding the brand/model line. -->
                            <span
                              title="Esta venda envolveu uma retoma"
                              class="inline-flex items-center gap-1 px-1.5 py-0.5 border text-[var(--color-warning)] font-mono text-[9px] uppercase tracking-[0.18em]"
                              style="border-radius: var(--radius-btn); border-color: color-mix(in oklab, var(--color-warning) 45%, transparent); background: color-mix(in oklab, var(--color-warning) 12%, transparent);"
                            >
                              <ArrowRightLeft class="h-2.5 w-2.5" />
                              Retoma
                            </span>
                          {/if}
                        </div>
                      </div>
                    </a>
                  </td>
                  <td class="px-4 py-3">
                    <a
                      href={crmPath(`/clientes/${s.customer.id}`)}
                      class="text-[var(--color-text)] hover:text-[var(--color-red)] transition-colors text-[13px] truncate inline-block max-w-[180px]"
                    >
                      {s.customer.name}
                    </a>
                    <div
                      class="font-mono text-[10px] text-[var(--color-text-faint)] tracking-[0.04em]"
                    >
                      NIF {s.customer.nif}
                    </div>
                  </td>
                  <td
                    class="px-4 py-3 num-value text-[12px] text-right text-[var(--color-text-muted)]"
                  >
                    {formatDate(s.saleDate)}
                  </td>
                  <td class="px-4 py-3 num-value text-[13px] text-right">
                    {formatEUR(s.purchasePrice)}
                  </td>
                  <td class="px-4 py-3 num-value text-[13px] text-right">
                    {formatEUR(s.salePrice)}
                  </td>
                  <td
                    class="px-4 py-3 num-value text-[13px] text-right text-[var(--color-text-muted)]"
                  >
                    {formatEUR(s.expensesTotal)}
                  </td>
                  <td
                    class="px-4 py-3 num-value text-[13px] text-right text-[var(--color-warning)]"
                  >
                    {formatEUR(s.vatAmount)}
                  </td>
                  <td
                    class="px-4 py-3 num-value text-[13px] text-right {Number(s.commission) > 0
                      ? 'text-[var(--color-success)]'
                      : 'text-[var(--color-text-faint)]'}"
                  >
                    {Number(s.commission) > 0 ? formatEUR(s.commission) : '—'}
                  </td>
                  <td
                    class="px-4 py-3 num-value text-[13.5px] text-right {isLoss
                      ? 'text-[var(--color-danger)]'
                      : 'text-[var(--color-success)]'}"
                  >
                    {formatEUR(s.realProfit)}
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge status={s.deliveryStatus} />
                  </td>
                </tr>
              {/each}
            </tbody>
            <tfoot>
              <!-- Totals are computed by the backend across the FULL filtered
                   set (not the current page), so they don't change as the user
                   pages through results. -->
              <tr class="border-t border-[var(--color-border)] bg-[var(--color-bg-2)] font-medium">
                <td
                  colspan="3"
                  class="px-4 py-3 crm-field-caption text-right"
                >
                  Totais ({list.totals.count})
                </td>
                <td></td>
                <td class="px-4 py-3 num-value text-[13px] text-right">
                  {formatEUR(list.totals.revenue)}
                </td>
                <td
                  class="px-4 py-3 num-value text-[13px] text-right text-[var(--color-text-muted)]"
                >
                  {formatEUR(list.totals.expenses)}
                </td>
                <td class="px-4 py-3 num-value text-[13px] text-right text-[var(--color-warning)]">
                  {formatEUR(list.totals.vat)}
                </td>
                <td
                  class="px-4 py-3 num-value text-[13px] text-right {Number(
                    list.totals.commission,
                  ) > 0
                    ? 'text-[var(--color-success)]'
                    : 'text-[var(--color-text-faint)]'}"
                  title="Total de comissões líquidas de financiamento"
                >
                  {Number(list.totals.commission) > 0 ? formatEUR(list.totals.commission) : '—'}
                </td>
                <td class="px-4 py-3 num-value text-[16px] text-right text-[var(--color-success)]">
                  {formatEUR(list.totals.profit)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <Pagination
          currentPage={list.page}
          totalPages={list.totalPages}
          total={list.total}
          pageSize={list.pageSize}
        />
      {/if}
    {/await}
  </Panel>
</section>

<style>
  .contact-filter {
    display: inline-flex;
    width: fit-content;
    align-items: center;
    gap: 9px;
    min-height: 32px;
    color: var(--color-text-muted);
    font: 500 13px/1.4 var(--font-sans);
    cursor: pointer;
    transition: color 180ms ease;
  }
  .contact-filter:has(:checked), .contact-filter:hover { color: var(--color-text); }
  .contact-filter input { width: 17px; height: 17px; accent-color: var(--color-red); }
  .sale-thumbnail {
    position: relative;
    display: grid;
    place-items: center;
    width: 52px;
    aspect-ratio: 3 / 2;
    flex: none;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-control, var(--color-bg-0));
    color: var(--color-text-faint);
  }
  .sale-thumbnail img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: var(--color-control, var(--color-bg-0));
  }
  .sale-thumbnail img:global(.sale-photo-unavailable) {
    opacity: 0;
  }
  @media (max-width: 767px) {
    .sale-thumbnail {
      width: 46px;
    }
  }
  .sales-table :is(th, td) {
    padding-inline: 10px;
  }
  .sales-table tbody td {
    padding-block: 9px;
  }
  .sales-table th {
    white-space: normal;
  }
  .sale-vehicle-heading {
    min-width: 180px;
  }
</style>
