<script lang="ts">
  import ModelName from '$lib/components/vehicle/ModelName.svelte';
  import { page } from '$app/stores';
  const isAdmin = $derived($page.data?.currentUser?.role === 'ADMIN');
  import StockPhoto from './StockPhoto.svelte';
  import { readyToShow, comparisonLimit, fuels, type StockChoice, type StockMode } from './stock';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Columns2, Plus, Minus, FileText, Check, Tag, Trash2 } from 'lucide-svelte';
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
    selection: StockChoice[];
    selecting: boolean;
    mode: StockMode;
    pick: (vehicle: VehicleListItem) => void;
  }

  let { items, mode, selecting, selection, pick }: Props = $props();
  function chosen(v: VehicleListItem) {
    return selection.some((item) => item.id === v.id);
  }
  function tap(event: MouseEvent, v: VehicleListItem) {
    if (!selecting || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    pick(v);
  }
  let now = $state(Date.now());
  $effect(() => {
    const next = Math.min(
      ...items.flatMap((v) =>
        v.offer && Date.parse(v.offer.validUntil) > now ? [Date.parse(v.offer.validUntil)] : [],
      ),
    );
    if (!Number.isFinite(next)) return;
    const timeout = setTimeout(
      () => (now = Date.now()),
      Math.min(Math.max(0, next - Date.now() + 30), 2147483647),
    );
    return () => clearTimeout(timeout);
  });
  let deleteTarget = $state<VehicleListItem | null>(null);
  let deleteOpen = $state(false);
  let deleteOpener: HTMLButtonElement | null = null;

  function destination(vehicle: VehicleListItem) {
    return crmPath(
      vehicle.status === 'DRAFT' && $page.data?.access?.editCatalog
        ? $page.data?.access?.createVehicle
          ? `/viaturas/nova?viatura=${vehicle.id}`
          : `/viaturas/${vehicle.id}/editar`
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
    if (readyToShow(vehicle))
      actions.push({
        label: chosen(vehicle) ? 'Retirar da comparação' : 'Comparar',
        icon: Columns2,
        disabled: !chosen(vehicle) && selection.length >= comparisonLimit,
        onselect: () => pick(vehicle),
      });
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
    editHref={!$page.data?.access?.editCatalog
      ? undefined
      : v.status === 'DRAFT'
        ? destination(v)
        : crmPath(`/viaturas/${v.id}/editar`)}
    actions={actionsFor(v)}
    {compact}
  />
{/snippet}

{#snippet price(v: VehicleListItem)}
  {#if v.offer && Date.parse(v.offer.validUntil) > now}
    <span class="offer-price" title={'Preço base · ' + formatEUR(v.salePrice)}
      ><small>Campanha</small><strong data-stock-price={v.id}>{formatEUR(v.offer.price)}</strong
      ></span
    >
  {:else if v.salePrice != null && Number(v.salePrice) > 0}
    {#if v.basePriceOnly || v.publicPriceOnRequest}<span class="price-note"
        >{#if v.publicPriceOnRequest}Sob consulta<span class="base"> · base</span>{:else}Preço base{/if}</span
      >{/if}
    <strong data-stock-price={v.id} title="Preço de venda">{formatEUR(v.salePrice)}</strong>
  {:else}<span class="price-note">Preço por definir</span>{/if}
{/snippet}
{#snippet pickButton(v: VehicleListItem)}
  {@const active = chosen(v)}
  {@const eligible = readyToShow(v)}
  {@const disabled = !eligible || (!active && selection.length >= comparisonLimit)}
  <button
    class="pick"
    type="button"
    aria-pressed={active}
    {disabled}
    title={!eligible
      ? 'Apenas viaturas disponíveis e reservadas'
      : disabled
        ? 'Retire uma viatura para escolher outra'
        : active
          ? 'Retirar da comparação'
          : 'Juntar à comparação'}
    aria-label={(active ? 'Retirar da seleção · ' : 'Selecionar · ') +
      v.brand +
      ' ' +
      v.model +
      ' ' +
      (v.licensePlate ?? '')}
    onclick={() => pick(v)}
  >
    <span
      >{#if active}<Check size={17} strokeWidth={2.6} />{:else if !eligible}<Minus
          size={16}
        />{:else}<Plus size={16} />{/if}</span
    >
  </button>
{/snippet}
{#snippet tile(v: VehicleListItem, index: number)}
  <div class="exposure">
    <div class="photo-plane" data-stock-photo={v.id}>
      <StockPhoto vehicle={v} priority={index < 4} />
    </div>
    <div class="overlay">
      <div class="state">
        <StatusBadge status={v.status} appearance="dot" /><WebsiteStatus
          vehicle={v}
          compact
          liveOnly
        />
      </div>
      {#if v.licensePlate}<span class="plate">{v.licensePlate}</span>{/if}
    </div>
  </div>
  <div class="data">
    <strong><ModelName value={v.brand + ' ' + v.model} /></strong>
    <div class="spec">
      <span>{v.year}</span>
      {#if v.mileage != null}<span>{formatInt(v.mileage)} km</span>{/if}
      <span>{fuels[v.fuel]}</span>
    </div>
    <div class="value">
      {@render price(v)}
      {#if v.isTradeIn}<TradeInBadge />{/if}
    </div>
  </div>
{/snippet}

{#if mode === 'photos'}
  <div class="catalogue">
    {#each items as v, i (v.id)}
      {@const eligible = readyToShow(v)}
      {@const disabled = !eligible || (!chosen(v) && selection.length >= comparisonLimit)}
      <article
        class="entry"
        class:chosen={chosen(v)}
        class:selecting
        class:unavailable={selecting && disabled}
      >
        {#if selecting}
          <button
            type="button"
            class="view"
            aria-pressed={chosen(v)}
            {disabled}
            aria-label={(chosen(v) ? 'Retirar da seleção · ' : 'Selecionar · ') +
              v.brand +
              ' ' +
              v.model +
              ' ' +
              (v.licensePlate ?? '')}
            title={disabled
              ? eligible
                ? 'Retire uma viatura para escolher outra'
                : 'Apenas viaturas disponíveis e reservadas'
              : undefined}
            onclick={() => pick(v)}
          >
            {@render tile(v, i)}
            <span class="choice"
              >{#if chosen(v)}<Check size={17} strokeWidth={2.5} />{:else if disabled}<Minus
                  size={16}
                />{:else}<Plus size={18} />{/if}</span
            >
          </button>
        {:else}
          <a class="view" href={destination(v)}>{@render tile(v, i)}</a>
          <div class="car-actions">{@render rowActions(v, true)}</div>
        {/if}
      </article>
    {/each}
  </div>
{:else}
  <div class="crm-list-stack md:hidden">
    {#each items as v, i (v.id)}
      <article
        class:chosen={chosen(v)}
        use:linkedRow
        class="crm-list-card inventory-card linked-row"
      >
        <a
          href={destination(v)}
          onclick={(event) => tap(event, v)}
          class="row-link mobile-vehicle-link"
        >
          <div class="vehicle-photo mobile-vehicle-photo" data-stock-photo={v.id}>
            <StockPhoto vehicle={v} priority={i < 6} />
          </div>
          <div class="identity">
            <span class="crm-list-title vehicle-title line-clamp-2" title={v.brand + ' ' + v.model}
              >{v.brand} {v.model}</span
            >
            <div class="facts">
              <span>{v.year}</span>
              {#if v.mileage != null}<span>{formatInt(v.mileage)} km</span>{/if}
              <span>{fuels[v.fuel]}</span>
            </div>
          </div>
          <div class="mobile-vehicle-footer">
            <span class="mobile-id" title={v.licensePlate ?? v.vin ?? undefined}
              >{v.licensePlate ?? v.vin ?? 'Sem matrícula'}</span
            >
            <div class="vehicle-price">{@render price(v)}</div>
          </div>
          <div class="mobile-vehicle-tags">
            <StatusBadge status={v.status} appearance="dot" />
            {#if v.isTradeIn}<TradeInBadge />{/if}
            <WebsiteStatus vehicle={v} compact liveOnly />
          </div>
        </a>
        <div class="mobile-vehicle-actions">
          {#if selecting}{@render pickButton(v)}{:else}{@render rowActions(v, true)}{/if}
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
          <th class="text-left px-4 py-3"> Viatura </th>
          <th class="text-left px-4 py-3"> Ano </th>
          <th class="text-right px-4 py-3"> Km </th>
          <th class="text-right px-4 py-3"> Aquisição </th>
          <th class="text-right px-4 py-3"> PVP </th>
          <th class="text-left px-4 py-3"> Estado </th>
          <th class="w-36 px-4 py-3 text-right">Ações</th>
        </tr>
      </thead>
      <tbody>
        {#each items as v, i (v.id)}
          {@const plate = v.licensePlate?.trim()}
          {@const vin = v.vin?.trim()}
          <tr use:linkedRow class:chosen={chosen(v)} class="linked-row">
            <td class="px-4 py-3">
              <a
                href={destination(v)}
                onclick={(event) => tap(event, v)}
                class="row-link flex items-center gap-3"
              >
                <div class="vehicle-photo desktop-vehicle-photo" data-stock-photo={v.id}>
                  <StockPhoto vehicle={v} priority={i < 9} />
                </div>
                <div class="vehicle-name">
                  <BrandLogo name={v.brand} size={16} />
                  <span
                    class="crm-list-title vehicle-name-text vehicle-title min-w-0 line-clamp-2 wrap-break-word"
                    title={v.brand + ' ' + v.model}>{v.brand} {v.model}</span
                  >
                  {#if plate || vin}
                    <div class="vehicle-identifiers font-mono text-[10.5px] tracking-[0.04em]">
                      {#if plate}<span class="vehicle-plate tracking-[0.18em]">{plate}</span>{/if}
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
              {@render price(v)}
            </td>
            <td class="px-4 py-3">
              <div class="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={v.status} />
                {#if v.isTradeIn}<TradeInBadge />{/if}
                <WebsiteStatus vehicle={v} compact liveOnly />
              </div>
            </td>
            <td class="px-4 py-3 text-right">
              {#if selecting}{@render pickButton(v)}{:else}{@render rowActions(v)}{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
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
    .linked-row:hover:not(
        :has(:global(.row-actions :is(.edit-link, .more-button, .action-popover):hover))
      )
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

  .catalogue {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
    gap: 26px 20px;
    padding: 4px 3px 22px;
  }
  .entry {
    position: relative;
    display: grid;
    grid-template-columns: 100%;
    min-width: 0;
    container: car/inline-size;
  }
  .view {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    text-align: left;
    color: var(--color-text);
    border-radius: 19px;
    cursor: pointer;
  }
  .view:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .photo-plane {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
  }
  .exposure {
    position: relative;
    aspect-ratio: 1.75;
    overflow: hidden;
    border-radius: 20px;
    background: var(--color-bg-2);
    isolation: isolate;
  }
  .overlay {
    position: absolute;
    bottom: 0;
    inset-inline: 0;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 32px 13px 10px;
    gap: 7px;
    /* Keep the entire caption above 4.5:1 on white paint, even if a status wraps. */
    background: linear-gradient(to top, #080c16e6, #080c16a8 calc(100% - 32px), transparent);
    color: white;
  }
  .overlay :global(.status-line) {
    min-width: 0;
    line-height: 1.2;
    color: white;
    font-weight: 625;
    gap: 6px;
    min-height: 21px;
    text-shadow: 0 1px 3px #0008;
  }
  .overlay :global(.status-line::before) {
    background: color-mix(in srgb, var(--status-color), white 28%);
  }
  .state {
    display: flex;
    align-items: center;
    gap: 1px 14px;
    min-width: 0;
    flex-wrap: wrap;
  }
  .entry .overlay .state :global(.website-status.live) {
    border: 0;
    background: transparent;
    color: white;
    --state-tag-height: 21px;
    --state-tag-padding: 0;
    gap: 5px;
    text-shadow: 0 1px 3px #0009;
  }
  @container car (width<265px) {
    .state {
      gap: 0 9px;
    }
    .value .base {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .overlay {
      padding-inline: 10px;
    }
    .entry .overlay .state :global(.website-status.live > span) {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
  }
  .plate {
    font: 620 13px/1.5 var(--font-sans);
    background: #070b1454;
    letter-spacing: 0.028em;
    padding: 1px 5px;
    border-radius: 5px;
    flex-shrink: 0;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .car-actions {
    position: absolute;
    inset: auto 0 0 auto;
  }
  .car-actions :global(.more-button) {
    width: 44px;
    height: 44px;
    min-width: 44px;
    background: var(--color-bg-1);
    border-radius: 50%;
    border: 0;
    color: var(--color-text);
  }
  .car-actions :global(.more-button svg) {
    width: 19px;
    height: 19px;
  }
  .data {
    padding: 14px 2px 0;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .data > strong {
    display: block;
    font: 735 clamp(17px, 1.22vw, 21px)/1.32 var(--font-display);
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }
  .spec {
    margin-block: 5px 3px;
    display: flex;
    align-items: baseline;
    gap: 3px 11px;
    flex-wrap: wrap;
    font: 520 14px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .spec span + span::before {
    content: '';
    display: inline-block;
    width: 3px;
    height: 3px;
    vertical-align: middle;
    border-radius: 50%;
    background: var(--color-text-faint);
    margin-right: 11px;
  }
  .value {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    flex-wrap: wrap;
    padding-right: 49px;
    margin-top: auto;
  }
  .value strong {
    font: 690 20px/1.28 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.015em;
  }
  .value > .price-note {
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.3;
    text-wrap: pretty;
  }
  .value > .price-note:has(+ strong) {
    flex: 1 1 4.8em;
    order: 1;
    padding-left: 1px;
  }
  .pick,
  .pick span,
  .choice {
    display: grid;
    place-items: center;
    flex: none;
    margin-left: auto;
    border-radius: 50%;
  }
  .pick {
    width: 44px;
    height: 44px;
    cursor: pointer;
  }
  .pick span,
  .choice {
    width: 33px;
    height: 33px;
    background: var(--color-bg-1);
    color: var(--color-text);
    margin: 0;
  }
  .choice {
    position: absolute;
    top: 11px;
    left: 11px;
    box-shadow: 0 2px 6px #00000017;
  }
  .pick:disabled,
  .view:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .entry.chosen .choice,
  .pick[aria-pressed='true'] span {
    background: var(--action);
    color: var(--action-ink);
  }
  .entry.chosen .exposure {
    outline: 3px solid var(--action);
    outline-offset: -3px;
  }
  .inventory-card.chosen,
  .crm-list-table > tbody > tr.chosen > td {
    background: var(--brand-wash, var(--color-interaction-hover));
  }
  @media (hover: hover) {
    .car-actions :global(.more-button:hover),
    .pick:hover:not(:disabled) span {
      background: var(--color-text);
      color: var(--color-bg-1);
    }
    .view:not(:disabled):hover .data > strong {
      color: var(--brand-text);
    }
    .view:not(:disabled):hover .exposure :global(img) {
      scale: 1.045;
    }
  }
  .view:global([data-crm-press]) .exposure :global(img) {
    scale: 1.018;
    filter: brightness(0.86);
  }
  .view:global([data-crm-press]) .exposure {
    scale: 0.983;
  }
  .view:global([data-crm-press]) .data > strong {
    color: var(--brand-text);
  }
  .pick:global([data-crm-press]) span {
    scale: 0.86;
  }
  @media (prefers-reduced-motion: no-preference) {
    .exposure,
    .data > strong,
    .pick span {
      transition:
        scale 0.24s var(--ease-brand),
        color 0.19s,
        outline 0.2s,
        background 0.16s;
    }
    .entry.chosen .choice :global(svg) {
      animation: select 0.23s var(--ease-brand);
    }
    @keyframes select {
      from {
        transform: scale(0.62) rotate(-24deg);
      }
    }
  }
  @media (max-width: 767px) {
    .catalogue {
      gap: 20px 14px;
      padding-top: 1px;
    }
    .exposure {
      aspect-ratio: 1.96;
    }
    .value strong {
      font-size: 21px;
    }
    .data > strong {
      font-size: 18px;
    }
    .spec {
      margin-bottom: 1px;
    }
    .vehicle-photo {
      border-radius: 13px;
    }
  }
  @media (min-width: 768px) and (max-width: 1099px) {
    .catalogue {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 22px 14px;
    }
    .spec {
      column-gap: 5px;
      font-size: 13px;
    }
    .spec span + span::before {
      margin-right: 5px;
    }
    .exposure {
      aspect-ratio: 1.46;
    }
    .value strong {
      font-size: 18px;
    }
    .crm-list-table td,
    .crm-list-table th {
      padding-inline: 7px;
    }
    .desktop-vehicle-photo {
      width: 74px;
      height: 56px;
    }
    .vehicle-name {
      min-width: 130px;
    }
  }

  .inventory-card .mobile-vehicle-link {
    display: grid;
    grid-template-columns: clamp(72px, 23vw, 115px) minmax(0, 1fr);
    column-gap: 12px;
    row-gap: 5px;
    align-items: start;
  }
  .inventory-card .vehicle-photo {
    width: 100%;
    height: auto;
    aspect-ratio: 1.32;
    align-self: start;
    border-radius: 12px;
  }
  .inventory-card .identity {
    padding-right: 41px;
    min-width: 0;
  }
  .inventory-card .vehicle-title {
    font: 685 15px/1.26 var(--font-display);
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }
  .facts,
  .mobile-vehicle-tags,
  .mobile-vehicle-footer {
    display: flex;
    align-items: center;
    gap: 3px 8px;
    flex-wrap: wrap;
  }
  .facts {
    color: var(--color-text-muted);
    font: 535 12px/1.38 var(--font-sans);
    margin-top: 5px;
  }
  .facts span + span::before {
    content: '·';
    margin-right: 8px;
  }
  .inventory-card .mobile-vehicle-footer {
    grid-column: 2;
    grid-row: 2;
    justify-content: space-between;
    font: 665 15px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
    padding-top: 0;
  }
  .mobile-id {
    font: 620 13px/1.4 var(--font-sans);
    letter-spacing: 0.015em;
    overflow-wrap: anywhere;
  }
  .mobile-vehicle-tags {
    grid-row: 2;
    grid-column: 1;
    align-self: center;
  }
  .mobile-vehicle-tags :global(.status-line) {
    font: 610 12px/1.38 var(--font-sans);
    gap: 5px;
  }
  .mobile-vehicle-tags :global(.status-line::before) {
    width: 6px;
    height: 6px;
  }
  .mobile-vehicle-tags :global(.website-status.compact) {
    --state-tag-size: 11px;
    --state-tag-radius: 22px;
    --state-tag-height: 20px;
    --state-tag-padding: 1px 5px;
    --state-tag-font: var(--font-sans);
    --state-tag-transform: none;
    --state-tag-spacing: 0;
    border: 0;
  }
  .mobile-vehicle-actions {
    top: 9px;
  }
  .mobile-vehicle-actions :global(.more-button) {
    background: transparent !important;
    min-width: 44px;
    width: 44px;
    height: 44px;
    border-radius: 50% !important;
    border: none !important;
  }
  .mobile-vehicle-actions :global(.more-button svg) {
    width: 20px;
    height: 20px;
  }
  .mobile-vehicle-actions
    :global(.more-button:is(:hover, [aria-expanded='true'], [data-crm-press])) {
    background: var(--color-bg-1) !important;
  }
  .mobile-vehicle-footer .vehicle-price {
    margin-left: auto;
    font: 655 17px/1.3 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .offer-price {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: baseline;
    color: var(--brand-text);
  }
  .offer-price small,
  .price-note {
    display: block;
    color: var(--color-text-muted);
    font: 535 12px/1.35 var(--font-sans);
  }
  .offer-price small {
    font-weight: 620;
    color: var(--brand-text);
  }
  .vehicle-price .offer-price {
    display: block;
  }
  [data-stock-price] {
    display: inline-block;
    white-space: nowrap;
  }
  .vehicle-price strong,
  .vehicle-price .offer-price strong {
    font-weight: inherit;
  }
  .value .offer-price {
    flex-direction: row-reverse;
    justify-content: flex-end;
    align-items: center;
    gap: 2px 10px;
  }
  @media (max-width: 370px) {
    .inventory-card .mobile-vehicle-link {
      column-gap: 9px;
    }
    .mobile-vehicle-tags :global(.status-line) {
      font-size: 11px;
      gap: 3px;
    }
    .inventory-card .vehicle-title {
      font-size: 14px;
    }
    .mobile-vehicle-tags :global(.website-status.compact svg) {
      display: none;
    }
    .mobile-id {
      font-size: 12px;
    }
    .mobile-vehicle-footer .vehicle-price {
      font-size: 16px;
    }
    .facts span:last-child {
      display: none;
    }
  }
  @media (max-width: 767px) {
    .crm-list-stack .inventory-card {
      padding: 10px 0;
    }
    .mobile-vehicle-actions {
      top: 5px;
    }
    .inventory-card .mobile-vehicle-link {
      row-gap: 3px;
    }
    .inventory-card .mobile-vehicle-tags :global(.status-line) {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .inventory-card .vehicle-photo {
      aspect-ratio: 1.55;
    }
    .mobile-vehicle-tags {
      align-self: start;
      padding-top: 3px;
    }
  }
</style>
