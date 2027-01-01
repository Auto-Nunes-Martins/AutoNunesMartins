<script lang="ts">
  import { page } from '$app/stores';
  const isAdmin = $derived($page.data?.currentUser?.role === 'ADMIN');
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Car, FileText, Check, Tag, Trash2 } from 'lucide-svelte';
  import type { ComponentProps } from 'svelte';
  import BrandLogo from './BrandLogo.svelte';
  import VehicleDeleteDialog from './VehicleDeleteDialog.svelte';
  import RowActions from '$lib/components/common/RowActions.svelte';
  import WebsiteStatus from './WebsiteStatus.svelte';
  import TradeInBadge from './TradeInBadge.svelte';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import { formatDate, formatEUR, formatInt } from '$lib/utils/format';
  import type { VehicleListItem } from '$lib/server/vehicles';

  interface Props {
    items: VehicleListItem[];
  }

  let { items }: Props = $props();
  let deleteTarget = $state<VehicleListItem | null>(null);
  let deleteOpen = $state(false);
  let deleteOpener: HTMLButtonElement | null = null;

  function destination(vehicle: VehicleListItem) {
    return crmPath(
      vehicle.status === 'DRAFT' && $page.data?.access?.editCatalog
        ? ($page.data?.access?.createVehicle ? `/viaturas/nova?viatura=${vehicle.id}` : `/viaturas/${vehicle.id}/editar`)
        : `/viaturas/${vehicle.id}`,
    );
  }

  function actionsFor(vehicle: VehicleListItem) {
    const actions: ComponentProps<typeof RowActions>['actions'] =
      vehicle.status === 'DRAFT' && $page.data?.access?.editCatalog
        ? [{ label: 'Completar ficha', href: destination(vehicle), icon: Tag }]
        : [
            { label: 'Ver ficha', href: destination(vehicle), icon: FileText },
            ...(['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(vehicle.status)
              ? [
                  {
                    label: 'Registar venda',
                    href: crmPath(`/viaturas/${vehicle.id}/vender`),
                    icon: Check,
                  },
                ]
              : []),
          ];
    if (isAdmin)
      actions.push({
        label: vehicle.status === 'DRAFT' ? 'Eliminar rascunho' : 'Eliminar viatura',
        icon: Trash2,
        danger: true,
        disabled: !!vehicle.sale,
        title: vehicle.sale ? 'Esta viatura tem uma venda associada.' : undefined,
        onselect: (trigger) => {
          deleteOpener = trigger;
          deleteTarget = vehicle;
          deleteOpen = true;
        },
      });
    if (
      $page.data?.access?.editCatalog &&
      ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(vehicle.status)
    ) {
      actions.splice(1, 0, {
        label: 'Alterar preço',
        href: crmPath('/viaturas/' + vehicle.id + '/editar#preco'),
        icon: Tag,
      });
    }
    return actions;
  }
</script>

{#snippet rowActions(v: VehicleListItem, compact = false)}
  <RowActions
    label={`${v.brand} ${v.model}${v.licensePlate ? ` · ${v.licensePlate}` : ''}`}
    editHref={!$page.data?.access?.editCatalog ? undefined : v.status === 'DRAFT' ? destination(v) : crmPath(`/viaturas/${v.id}/editar`)}
    actions={actionsFor(v)}
    {compact}
  />
{/snippet}

<div class="crm-list-stack md:hidden">
  {#each items as v (v.id)}
    <article use:linkedRow class="crm-list-card inventory-card linked-row">
      <a
        href={destination(v)}
        class="row-link mobile-vehicle-link grid min-w-0 items-center gap-x-3 gap-y-2"
      >
        <div
          class="vehicle-photo mobile-vehicle-photo"
        >
          {#if v.thumbnailUrl}
            <img
              src={v.thumbnailUrl}
              use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
              alt=""
              class="h-full w-full object-cover"
              loading="lazy"
            />
          {:else}
            <Car size={22} />
          {/if}
        </div>
        <div class="min-w-0 flex-1 space-y-1">
          <span
            class="crm-list-title vehicle-title line-clamp-2 wrap-break-word"
            title={v.brand + ' ' + v.model}
          >
            {v.brand}
            {v.model}
          </span>
          <span
            class="block wrap-break-word text-[12px] leading-snug text-[var(--color-text-muted)]"
            title={v.licensePlate ?? v.vin ?? undefined}
          >
            {#if v.licensePlate || v.vin}{v.licensePlate ?? v.vin} ·
            {/if}{v.year}{#if v.mileage != null}
              · <span class="whitespace-nowrap">{formatInt(v.mileage)} km</span>{/if}
          </span>
        </div>
        <div class="mobile-vehicle-footer col-span-full flex flex-wrap items-center gap-x-2 gap-y-1">
          <div class="mobile-vehicle-tags flex flex-wrap items-center gap-1.5">
            <StatusBadge status={v.status} />
            {#if v.isTradeIn}<TradeInBadge />{/if}
            <WebsiteStatus vehicle={v} compact liveOnly />
          </div>
          {#if v.salePrice}
            <span class="vehicle-price ml-auto" title="PVP">
              {formatEUR(v.salePrice)}
            </span>
          {/if}
        </div>
      </a>
      <div class="mobile-vehicle-actions">
        {@render rowActions(v, true)}
      </div>
    </article>
  {/each}
</div>

<!--
  Desktop (md+): the original wide table. Wrapped so it never renders on
  mobile (saves the layout from horizontal-scrolling its way off-screen).
-->
<!-- Native horizontal scrolling by keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="crm-list-scroll hidden md:block overflow-x-auto"
  tabindex="0"
  role="region"
  aria-label="Viaturas — tabela com deslocamento horizontal"
>
  <table class="crm-list-table crm-table w-full text-[13px]">
    <thead>
      <tr>
        <th
          class="text-left px-4 py-3"
        >
          Viatura
        </th>
        <th
          class="text-left px-4 py-3"
        >
          Ano
        </th>
        <th
          class="text-right px-4 py-3"
        >
          Km
        </th>
        <th
          class="text-right px-4 py-3"
        >
          Aquisição
        </th>
        <th
          class="text-right px-4 py-3"
        >
          PVP
        </th>
        <th
          class="text-left px-4 py-3"
        >
          Estado
        </th>
        <th
          class="w-36 px-4 py-3 text-right"
          >Ações</th
        >
      </tr>
    </thead>
    <tbody>
      {#each items as v (v.id)}
        {@const plate = v.licensePlate?.trim()}
        {@const vin = v.vin?.trim()}
        <tr
          use:linkedRow
          class="linked-row"
        >
          <td class="px-4 py-3">
            <a href={destination(v)} class="row-link flex items-center gap-3">
              <div
                class="vehicle-photo desktop-vehicle-photo"
              >
                {#if v.thumbnailUrl}
                  <img
                    src={v.thumbnailUrl}
                    use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
                    alt=""
                    class="h-full w-full object-cover"
                    loading="lazy"
                  />
                {:else}
                  <Car size={22} />
                {/if}
              </div>
              <div class="vehicle-name">
                <BrandLogo name={v.brand} size={16} />
                <span
                  class="crm-list-title vehicle-name-text vehicle-title min-w-0 line-clamp-2 wrap-break-word"
                  title={v.brand + ' ' + v.model}
                  >{v.brand} {v.model}</span
                >
                {#if plate || vin}
                  <div
                    class="vehicle-identifiers font-mono text-[10.5px] tracking-[0.04em]"
                  >
                    {#if plate}<span
                        class="vehicle-plate tracking-[0.18em]"
                        >{plate}</span
                      >{/if}
                    {#if vin}<span class="vehicle-vin" title={vin}>{vin}</span>{/if}
                  </div>
                {/if}
              </div>
            </a>
          </td>
          <td class="px-4 py-3 num-value text-[13px]">{v.year}</td>
          <td class="px-4 py-3 num-value text-[13px] text-right">
            {v.mileage == null ? '' : formatInt(v.mileage)}
          </td>
          <td class="px-4 py-3 num-value text-[12px] text-right text-[var(--color-text-muted)]">
            {formatDate(v.acquisitionDate)}
          </td>
          <td class="vehicle-price px-4 py-3 text-right">
            {v.salePrice ? formatEUR(v.salePrice) : '—'}
          </td>
          <td class="px-4 py-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={v.status} />
              {#if v.isTradeIn}<TradeInBadge />{/if}
              <WebsiteStatus vehicle={v} compact liveOnly />
            </div>
          </td>
          <td class="px-4 py-3 text-right">
            {@render rowActions(v)}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

{#if deleteTarget}<VehicleDeleteDialog
    id={deleteTarget.id}
    brand={deleteTarget.brand}
    model={deleteTarget.model}
    blocked={!!deleteTarget.sale}
    draftOnly={deleteTarget.status === 'DRAFT'}
    bind:open={deleteOpen}
    oncancel={() => {
      if (deleteOpener?.isConnected) deleteOpener.focus();
    }}
  />{/if}

<style>
  .inventory-card {
    position: relative;
  }
  .mobile-vehicle-link {
    grid-template-columns: auto minmax(0, 1fr) 40px;
    row-gap: 6px;
  }
  .mobile-vehicle-actions {
    position: absolute;
    inset-block-start: 12px;
    inset-inline-end: 0;
  }
  .vehicle-photo {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    overflow: hidden;
    border-radius: 7px;
    background: var(--color-bg-2);
    color: var(--color-text-faint);
  }
  .mobile-vehicle-photo {
    width: clamp(78px, 25vw, 124px);
    aspect-ratio: 3 / 2;
  }
  .mobile-vehicle-footer {
    padding-top: 2px;
  }
  .mobile-vehicle-tags :global(.vehicle-state-chip) {
    --state-tag-height: 22px;
    --state-tag-padding: 2px 5px;
    --state-tag-size: 12px;
    white-space: nowrap;
  }
  .desktop-vehicle-photo {
    width: 96px;
    height: 64px;
  }
  .vehicle-name {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr);
    align-items: center;
    column-gap: 9px;
    min-width: 0;
  }
  .vehicle-name-text {
    grid-area: 1 / 2;
  }
  .vehicle-title {
    font-size: 15px;
  }
  @media (hover: hover) {
    .linked-row:hover:not(:has(:global(.row-actions :is(.edit-link, .more-button, .action-popover):hover)))
      .vehicle-title {
      color: var(--color-red);
    }
  }
  .vehicle-identifiers {
    grid-area: 2 / 2;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    margin-top: 3px;
    color: var(--color-text-muted);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .vehicle-plate {
    white-space: nowrap;
  }
  .vehicle-vin {
    min-width: 0;
    color: var(--color-text-faint);
  }
  .vehicle-price {
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: 15px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
