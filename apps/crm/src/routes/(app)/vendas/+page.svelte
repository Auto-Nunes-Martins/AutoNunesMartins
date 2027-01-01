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

  function setParam(name: string, value: string | undefined) {
    navigation.set(name, value, name === 'q');
  }

  const hasFilters = $derived(
    Boolean(
      data.filters.q ||
      data.filters.origin ||
      data.filters.websiteContact ||
      data.filters.deliveryStatus ||
      data.filters.dateFrom ||
      data.filters.dateTo,
    ),
  );

  const followUp = $derived(data.filters.followUp === '1');
  function clearFilters() {
    navigation.clear(followUp ? {} : { vista: 'analise' });
  }

  type SortBy = NonNullable<SaleListParams['sortBy']>;
  const sortBy = $derived(data.filters.sortBy ?? 'saleDate');
  const sortDir = $derived(data.filters.sortDir ?? 'desc');

  function setSort(by: SortBy) {
    navigation.setMany({
      sortBy: by,
      sortDir: sortBy === by && sortDir === 'desc' ? 'asc' : 'desc',
    });
  }
</script>

<svelte:head>
  <title>Vendas · Auto Nunes Martins</title>
</svelte:head>

{#snippet sortHeading(by: SortBy, label: string, accessibleLabel: string)}
  <SortHeading
    {label}
    {accessibleLabel}
    direction={sortBy === by ? sortDir : undefined}
    onclick={() => setSort(by)}
  />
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

<section class="list-frame registry vendas pb-12">
  <ListHeading title="Vendas" exportUrl={crmPath('/vendas/export')} query={$page.url.search}>
    <Button variant="outline" href={crmPath('/vendas/anuladas')}>
      <ReceiptText size={16} aria-hidden="true" />
      <span class="action-text">Vendas anuladas</span>
    </Button>
  </ListHeading>

  <ListFilterBar
    compact
    label="Pesquisar vendas"
    placeholder="Viatura, cliente, NIF ou fatura"
    value={data.filters.q ?? ''}
    onSearch={(value) => setParam('q', value || undefined)}
    onCommit={navigation.flush}
    onClear={hasFilters ? clearFilters : undefined}
    active={[
      [
        data.filters.origin && saleOriginLabels[data.filters.origin],
        () => navigation.set('origin', undefined),
      ],
      [
        data.filters.dateFrom && 'Desde ' + formatDate(data.filters.dateFrom),
        () => navigation.set('dateFrom', undefined),
      ],
      [
        data.filters.dateTo && 'Até ' + formatDate(data.filters.dateTo),
        () => navigation.set('dateTo', undefined),
      ],
      [
        data.filters.websiteContact === '1' && 'Com pedido pelo website',
        () => navigation.set('websiteContact', undefined),
      ],
    ]}
  >
    <DatePresets
      from={data.filters.dateFrom}
      to={data.filters.dateTo}
      onChange={(dateFrom, dateTo) => navigation.setMany({ dateFrom, dateTo })}
    />
    <div class="list-filter-fields">
      <label class:applied={Boolean(data.filters.origin)}>
        <span class="crm-field-caption mb-1">Origem do negócio</span>
        <select
          value={data.filters.origin ?? ''}
          onchange={(e) => setParam('origin', e.currentTarget.value)}
          class="crm-filter-select list-filter-control"
        >
          <option value="">Todas as origens</option>
          {#each saleOriginSchema.options as value (value)}
            <option {value}>{saleOriginLabels[value]}</option>
          {/each}
        </select>
      </label>

      <label class:applied={Boolean(data.filters.dateFrom)}>
        <span class="crm-field-caption mb-1"> Venda desde </span>
        <DateInput
          value={data.filters.dateFrom ?? ''}
          oncommit={(date) => setParam('dateFrom', date || undefined)}
          class="list-filter-control"
        />
      </label>

      <label class:applied={Boolean(data.filters.dateTo)}>
        <span class="crm-field-caption mb-1"> Venda até </span>
        <DateInput
          value={data.filters.dateTo ?? ''}
          oncommit={(date) => setParam('dateTo', date || undefined)}
          class="list-filter-control"
        />
      </label>
    </div>
    <label class="contact-filter">
      <input
        type="checkbox"
        checked={data.filters.websiteContact === '1'}
        onchange={(e) => setParam('websiteContact', e.currentTarget.checked ? '1' : undefined)}
      />
      Só com pedido pelo website
    </label>
  </ListFilterBar>

  <nav class="deliveries" aria-label="Entregas">
    {#each [{ value: undefined, label: 'Todas' }, { value: 'PENDING', label: 'Por marcar' }, { value: 'SCHEDULED', label: 'Agendadas' }, { value: 'DELIVERED', label: 'Entregues' }] as tab}
      <button
        aria-pressed={(data.filters.deliveryStatus || undefined) === tab.value}
        onclick={() => setParam('deliveryStatus', tab.value)}>{tab.label}</button
      >
    {/each}
  </nav>
  <ListFreshness snapshot={$listView} />
  <!-- Streamed table -->
  <Panel results busy={$listView.updating} switching={$listView.switching}>
    {#snippet header()}
      {#await $listView.value ?? data.list}
        <ListCount updating />
      {:then list}
        <div class="view-mode" role="group" aria-label="Leitura das vendas">
          <button
            type="button"
            aria-pressed={followUp}
            onclick={() => navigation.set('vista', 'acompanhamento')}>Acompanhamento</button
          >
          <button
            type="button"
            aria-pressed={!followUp}
            onclick={() => navigation.set('vista', 'analise')}>Resultados</button
          >
          <span role="status"
            >{#if $listView.updating}…{:else if !list._error}{list.total}<span class="wide"
                >{list.total === 1 ? ' venda' : ' vendas'}</span
              >{/if}</span
          >
        </div>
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
          title={data.filters.deliveryStatus === 'SCHEDULED' && !data.filters.q
            ? 'Sem entregas agendadas'
            : 'Nenhuma venda encontrada'}
          description={hasFilters
            ? data.filters.deliveryStatus === 'SCHEDULED' && !data.filters.q
              ? 'Consulte as entregas que ainda faltam marcar ou altere os filtros.'
              : 'Altere os filtros para ver mais resultados.'
            : 'Ainda não foram registadas vendas. Registe a primeira a partir de uma viatura disponível.'}
        >
          {#snippet actions()}
            {#if data.filters.deliveryStatus === 'SCHEDULED'}<Button
                size="md"
                href={crmPath('/vendas?deliveryStatus=PENDING')}>Entregas por marcar</Button
              >{/if}
            {#if hasFilters}
              <Button variant="outline" size="md" onclick={clearFilters}>Limpar filtros</Button>
            {/if}
          {/snippet}
        </EmptyState>
      {:else}
        {#if followUp}
          <div class="handover-list">
            {#each list.items as sale (sale.id)}
              {@const info = sale.progress}
              {@const due = info?.remaining}
              {@const url = crmPath('/vendas/' + sale.id)}
              {@const completed = sale.deliveryStatus === 'DELIVERED'}
              <article class="handover" use:linkedRow>
                <a class="deal-heading row-link" href={url}>
                  {@render vehicleThumbnail(sale.vehicle)}
                  <div>
                    <strong class="crm-list-title">{sale.vehicle.brand} {sale.vehicle.model}</strong
                    >
                    <p>
                      {sale.customer.name} ·
                      <span>{sale.vehicle.licensePlate ?? sale.vehicle.year}</span>
                    </p>
                  </div>
                </a>
                <a class="appointment" href={url + '#entrega'}>
                  <strong
                    >{completed
                      ? 'Entregue'
                      : sale.deliveryStatus === 'PENDING'
                        ? 'Marcar entrega'
                        : 'Entrega agendada'}</strong
                  >
                  {#if sale.deliveryDate}<time datetime={sale.deliveryDate}
                      >{formatDate(sale.deliveryDate)}</time
                    >
                  {:else}<span>Venda de {formatDate(sale.saleDate)}</span>{/if}
                </a>
                <a class="settle" href={url + '#recebimentos'}>
                  <span
                    >{due == null
                      ? 'Saldo por confirmar'
                      : due < 0
                        ? 'Crédito a rever'
                        : due === 0
                          ? 'Saldo'
                          : 'Por receber'}</span
                  >
                  <strong
                    >{due == null
                      ? 'Rever registos'
                      : due === 0
                        ? 'Liquidado'
                        : formatEUR(Math.abs(due) / 100)}</strong
                  >
                  {#if info?.lender != null && info.lender > 0}
                    <small>Financeira <span>{formatEUR(info.lender / 100)}</span></small>
                  {/if}
                </a>
                {#if info?.documents?.length}
                  <a class="outstanding" href={url + '#documentos'}
                    >Pendente · {info.documents.join(', ')}</a
                  >
                {:else if !completed && due != null && due > 0}
                  <a class="outstanding" href={url + '#recebimentos'}>Registar recebimento</a>
                {:else}
                  <a
                    class="outstanding"
                    class:quiet={completed}
                    href={completed ? url : url + '#entrega'}
                    >{completed ? 'Ver venda' : 'Gerir entrega'}</a
                  >
                {/if}
              </article>
            {/each}
          </div>
        {:else}
          <div class="crm-list-stack md:hidden">
            {#each list.items as s (s.id)}
              <a href={crmPath('/vendas/' + s.id)} class="crm-list-card row-link deal">
                <div class="deal-heading">
                  {@render vehicleThumbnail(s.vehicle)}
                  <div>
                    <strong class="crm-list-title">{s.vehicle.brand} {s.vehicle.model}</strong>
                    <p>
                      {s.customer.name} · <span>{s.vehicle.licensePlate ?? s.vehicle.year}</span>
                    </p>
                  </div>
                </div>
                <div class="deal-stage">
                  <StatusBadge status={s.deliveryStatus} />
                  {#if s.hasTradeIn}<span><ArrowRightLeft size={14} /> Retoma</span>{/if}
                  <time datetime={s.deliveryDate ?? s.saleDate}
                    >{s.deliveryDate ? 'Entrega' : 'Venda'} · {formatDate(
                      s.deliveryDate ?? s.saleDate,
                    )}</time
                  >
                </div>
                <div class="deal-values">
                  <div><small>Preço de venda</small><b>{formatEUR(s.salePrice)}</b></div>
                  <div class:loss={Number(s.realProfit) < 0}>
                    <small>Resultado estimado</small><b>{formatEUR(s.realProfit)}</b>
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
                  <th class="sale-vehicle-heading text-left px-4 py-3"> Viatura </th>
                  <th class="text-left px-4 py-3"> Cliente </th>
                  {@render sortHeading('saleDate', 'Data', 'Ordenar vendas por data')}
                  <th class="text-right px-4 py-3"> Compra </th>
                  {@render sortHeading('salePrice', 'Venda', 'Ordenar vendas por valor')}
                  <th class="text-right px-4 py-3"> Custo despesas </th>
                  <th class="text-right px-4 py-3"> IVA viatura </th>
                  <th
                    class="text-right px-4 py-3"
                    title="Comissão líquida de financiamento incluída no resultado"
                  >
                    Comissão líquida
                  </th>
                  {@render sortHeading('realProfit', 'Resultado', 'Ordenar vendas por lucro')}
                  <th class="text-left px-4 py-3"> Entrega </th>
                </tr>
              </thead>
              <tbody>
                {#each list.items as s (s.id)}
                  {@const isLoss = Number(s.realProfit) < 0}
                  <tr use:linkedRow class="linked-row">
                    <td class="px-4 py-3">
                      <a
                        href={crmPath(`/vendas/${s.id}`)}
                        class="row-link flex items-center gap-2.5"
                      >
                        {@render vehicleThumbnail(s.vehicle)}
                        <div class="min-w-0">
                          <div class="crm-list-title line-clamp-2 wrap-anywhere">
                            {s.vehicle.brand}
                            {s.vehicle.model}
                          </div>
                          <div
                            class="font-mono text-[10px] tracking-[0.04em] text-[var(--color-text-faint)] flex items-center gap-x-1 gap-y-0.5 flex-wrap mt-0.5"
                          >
                            <span
                              class="max-w-full truncate"
                              title={s.vehicle.licensePlate ?? s.vehicle.vin ?? undefined}
                            >
                              {#if s.vehicle.licensePlate || s.vehicle.vin}
                                <span class="text-[var(--color-text-muted)]"
                                  >{s.vehicle.licensePlate ?? s.vehicle.vin}</span
                                >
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
                        class="text-[var(--color-text)] hover:text-[var(--color-red)] transition-colors text-[13px] whitespace-normal break-words inline-block max-w-[200px]"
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
                <tr
                  class="border-t border-[var(--color-border)] bg-[var(--color-bg-2)] font-medium"
                >
                  <td colspan="3" class="px-4 py-3 crm-field-caption text-right">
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
                  <td
                    class="px-4 py-3 num-value text-[13px] text-right text-[var(--color-warning)]"
                  >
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
                  <td
                    class="px-4 py-3 num-value text-[16px] text-right text-[var(--color-success)]"
                  >
                    {formatEUR(list.totals.profit)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        {/if}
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
  .contact-filter:has(:checked),
  .contact-filter:hover {
    color: var(--color-text);
  }
  .contact-filter input {
    width: 17px;
    height: 17px;
    accent-color: var(--color-red);
  }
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
  .deliveries,
  .deal-heading,
  .deal-stage,
  .deal-stage span,
  .deal-values {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .deliveries {
    justify-content: flex-start;
    gap: clamp(10px, 2.7vw, 34px);
    border-bottom: 1px solid var(--color-border);
    flex-wrap: wrap;
  }
  .deliveries button {
    color: var(--color-text-muted);
    font: 600 clamp(12px, 3.3vw, 14px)/1.25 var(--font-sans);
    min-height: 44px;
  }
  .deliveries button[aria-pressed='true'] {
    color: var(--color-text);
    box-shadow: inset 0 -2px var(--color-red);
  }
  .deliveries button:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .deal {
    display: grid;
    gap: 10px;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .deal .sale-thumbnail {
    width: 72px;
    height: 48px;
  }
  .deal-heading p,
  .deal-values small,
  .deal-stage {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .deal-heading p {
    margin-top: 4px;
  }
  .deal-heading span {
    white-space: nowrap;
  }
  .deal-stage {
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .deal-stage span {
    gap: 4px;
  }
  .deal-stage time {
    margin-left: auto;
  }
  .deal-values {
    justify-content: space-between;
    font-size: 15px;
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }
  .deal-values div {
    display: grid;
    gap: 2px;
  }
  .deal-values div + div {
    text-align: right;
  }
  .deal-values .loss {
    color: var(--color-danger);
  }
  .deal-values b {
    font-weight: 600;
  }
  @media (max-width: 365px) {
    .deliveries {
      gap: 0;
      justify-content: space-between;
    }
    .deliveries button {
      font-size: 11.5px;
    }
  }
  .handover {
    display: grid;
    grid-template-columns: minmax(0, 1.8fr) minmax(140px, 0.8fr) minmax(144px, 0.8fr) minmax(
        106px,
        0.75fr
      );
    gap: 10px 24px;
    align-items: center;
    padding: 15px 0;
    border-bottom: 1px solid var(--color-border);
    font: 500 14px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .handover .sale-thumbnail {
    width: 96px;
    height: 62px;
    flex-shrink: 0;
  }
  .handover .deal-heading {
    min-width: 0;
  }
  .handover .appointment,
  .settle {
    display: grid;
    align-content: center;
    min-height: 44px;
  }
  .handover :is(.appointment span, .appointment time, .settle span, small) {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .handover strong {
    font-weight: 620;
  }
  .settle small span {
    white-space: nowrap;
  }
  .settle strong {
    font-size: 16px;
    letter-spacing: -0.02em;
  }
  .handover .outstanding {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    min-height: 44px;
    font-size: 13px;
    text-align: right;
  }
  .handover .outstanding {
    color: color-mix(in srgb, var(--color-red) 55%, var(--color-text));
    font-weight: 600;
  }
  .handover .quiet {
    color: var(--color-text-muted);
  }
  .handover a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .view-mode {
    display: flex;
    gap: 18px;
    align-items: center;
    border-bottom: 1px solid var(--color-border);
    flex-wrap: wrap;
  }
  .view-mode > span {
    margin-left: auto;
    font: 500 13px var(--font-sans);
    color: var(--color-text-muted);
  }
  @media (max-width: 450px) {
    .view-mode .wide {
      display: none;
    }
  }
  .view-mode button {
    font: 600 14px var(--font-sans);
    min-height: 44px;
    color: var(--color-text-muted);
  }
  .view-mode button[aria-pressed='true'] {
    color: var(--color-text);
    box-shadow: inset 0 -2px var(--color-text);
  }
  .view-mode button:hover {
    color: var(--color-text);
  }
  @media (max-width: 1100px) {
    .handover {
      grid-template-columns: 1fr 1fr;
      gap: 8px 6px;
      padding: 14px 0 6px;
    }
    .handover .deal-heading,
    .handover .outstanding {
      grid-column: 1/-1;
    }
    .handover .outstanding {
      justify-content: flex-start;
      text-align: left;
    }
    .handover .sale-thumbnail {
      width: 76px;
      height: 50px;
    }
    .settle {
      text-align: right;
    }
    .handover .appointment,
    .settle {
      align-content: start;
      align-self: start;
    }
    .handover .appointment {
      font-size: 13px;
    }
  }
</style>
