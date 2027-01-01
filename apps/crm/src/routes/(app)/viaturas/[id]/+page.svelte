<script lang="ts">
  import SaleDocuments from '$lib/components/vehicle/SaleDocuments.svelte';
  import ReservationPanel from '$lib/components/vehicle/ReservationPanel.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import BrandLogo from '$lib/components/vehicle/BrandLogo.svelte';
  import { crmPath } from '$lib/paths';
  import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publishedVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import {
    ArrowRightLeft,
    MessagesSquare,
    Calendar,
    CalendarPlus,
    Car,
    Check,
    FileText,
    Files,
    History,
    Pencil,
    Star,
    Tag,
  } from 'lucide-svelte';
  import FacebookPublication from '$lib/components/vehicle/FacebookPublication.svelte';
  import VehiclePublicationSummary from '$lib/components/vehicle/VehiclePublicationSummary.svelte';
  import { websiteVisibility } from '$lib/vehicles/websiteVisibility';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import VehicleSpecifications from '$lib/components/vehicle/VehicleSpecifications.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import PhotoGallery from '$lib/components/vehicle/PhotoGallery.svelte';
  import ExpenseTable from '$lib/components/vehicle/ExpenseTable.svelte';
  import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';
  import ProfitCard from '$lib/components/vehicle/ProfitCard.svelte';
  import { formatDate, formatEUR, formatLisbonDateTime } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let reserving = $state(false);
  // Reactive: when SvelteKit re-runs the load function after a form action,
  // `data` is reassigned and these derived values pick up the new vehicle.
  const v = $derived(data.vehicle);
  const created = $derived(formatLisbonDateTime(v.createdAt));
  const edited = $derived(
    !created || Date.parse(v.updatedAt) > Date.parse(v.createdAt)
      ? formatLisbonDateTime(v.updatedAt)
      : null,
  );
  const highlightStatus = $derived(data.homepageHighlight);
  const highlightLabel = $derived({
    live: 'Ver destaque',
    hidden: 'Rever destaque',
    unknown: 'Ver destaques',
    none: 'Destacar viatura',
  }[highlightStatus]);

  const lisbonDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' });
  const stockDays = $derived(
    (Date.parse(lisbonDate.format(new Date())) - Date.parse(v.acquisitionDate.slice(0, 10))) / 86400000,
  );
  const canSell = $derived(!v.sale && ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(v.status));

  const docFlags = [
    { key: 'financing', label: 'Financiamento' },
    { key: 'imt', label: 'IMT' },
    { key: 'registration', label: 'Registo' },
    { key: 'docs', label: 'Documentação' },
  ];
  const pendingDocs = $derived(
    docFlags.filter((f) => v.pendingDocFlags?.[f.key as keyof typeof v.pendingDocFlags] === true),
  );
  const pendingCount = $derived(pendingDocs.length);
  const docsKnown = $derived(v.pendingDocFlags != null);
  const deliveryLabels: Record<string, string> = {
    PENDING: 'Entrega pendente',
    SCHEDULED: 'Entrega agendada',
    DELIVERED: 'Entregue',
  };
</script>

<svelte:head>
  <title>{v.brand} {v.model} · Auto Nunes Martins</title>
</svelte:head>

<section class="vehicle-detail pt-8 pb-12">
  <!-- Header -->
  <div class="vehicle-heading crm-record-heading">
    <div class="header-status">
      <div class="vehicle-tags flex flex-wrap items-center gap-2">
        {#if v.licensePlate}
          <VehiclePlate plate={v.licensePlate} />
        {/if}
        <StatusBadge status={v.status} appearance="dot" />
        {#if v.vin}<span
            class="vehicle-vin font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--color-text-faint)]"
          >
            VIN {v.vin}
          </span>{/if}
      </div>
      <div class="publication-tools vehicle-publication-frame">
        <VehiclePublicationSummary embedded vehicle={v} history={data.facebookHistory ?? undefined}
          publicHref={publishedVehicleUrl(PUBLIC_WEBSITE_URL, v)} />
        {#if data.access?.editCatalog}
          <a
            class="highlight-action"
            class:featured-vehicle-action={highlightStatus === 'live'}
            href={crmPath(`/site/destaques?viatura=${encodeURIComponent(v.id)}`)}
            aria-label={highlightLabel}
          >
            <Star size={16} aria-hidden="true" fill={highlightStatus === 'live' ? 'currentColor' : 'none'} />
            <span>{highlightStatus === 'none' ? 'Destacar' : highlightLabel}</span>
          </a>
        {/if}
      </div>
    </div>
    <div class="min-w-0">
      <div class="vehicle-title">
        <div class="vehicle-brand-mark" aria-hidden="true">
          <BrandLogo name={v.brand} size={46} />
          <Car size={25} />
        </div>
        <div class="min-w-0">
          <PageTitle text={`${v.brand} `} accent={v.model} size="lg" />
          <p class="vehicle-dates">
            <Calendar size={14} aria-hidden="true" />
            <span>Adquirida em <time datetime={v.acquisitionDate.slice(0, 10)}>{formatDate(v.acquisitionDate)}</time></span>
            {#if v.soldDate}
              <span>Vendida em <time datetime={v.soldDate.slice(0, 10)}>{formatDate(v.soldDate)}</time></span>
            {:else if (canSell || v.status === 'DRAFT') && stockDays >= 0}
              <span class="stock-days">{stockDays} {stockDays === 1 ? 'dia' : 'dias'} em stock</span>
            {/if}
          </p>
        </div>
      </div>
      {#if !data.access?.editCatalog && websiteVisibility(v).state === 'blocked'}
        <p class="vehicle-public-status mt-2 text-[13px] text-[var(--color-text-muted)]">
          {websiteVisibility(v).detail}
        </p>
      {/if}
    </div>
    <div class="vehicle-actions">
      <div class="asking-price">
        <span>PVP</span>
        {#if v.salePrice}
          <strong class="num-value">{formatEUR(v.salePrice)}</strong>
        {:else}
          <span>Por definir</span>
        {/if}
      </div>
      {#if data.access?.editCatalog}
        <Button
          variant="outline"
          class="edit-vehicle-action"
          neutralFeedback={false}
          href={crmPath(`/viaturas/${v.id}/editar`)}
        >
          <Pencil class="h-4 w-4" />
          Editar
        </Button>
      {/if}
      {#if canSell}
        <div class="sale-actions">
          <Button variant="outline" class="reserve-vehicle-action" hasPopup="dialog" onclick={() => reserving = true}>
            <CalendarPlus class="h-4 w-4" />{v.reservation ? 'Ver reserva' : 'Reservar'}
          </Button>
          <Button variant="primary" class="sell-vehicle-action" href={crmPath(`/viaturas/${v.id}/vender`)}>
            <Check class="h-4 w-4" />
            Vender viatura
          </Button>
        </div>
      {/if}
    </div>
  </div>

  {#if v.licensePlate || v.sale || pendingCount || v.description?.trim()}
    <section class="next-steps" aria-label="Acompanhamento da viatura">
      {#if v.description?.trim()}<p class="vehicle-notes"><FileText size={17} aria-hidden="true"/><span>{v.description}</span></p>{/if}
      <div>
        {#if v.sale}
          <a href={crmPath('/vendas/'+v.sale.id+'#entrega')}>{deliveryLabels[v.sale.deliveryStatus]??'Ver venda'}</a>
        {/if}
        {#if v.licensePlate}
          <a href={crmPath('/oportunidades?filtro=todas&q='+encodeURIComponent(v.licensePlate))}>
            <MessagesSquare size={16}/>Pedidos por matrícula
          </a>
        {/if}
        {#if pendingCount}
          <a class="pending" href="#estado-documentos">{pendingDocs.map(doc=>doc.label).join(' · ')} em falta</a>
        {/if}
      </div>
    </section>
  {/if}
  {#if canSell}
    {#key v.id}<ReservationPanel bind:open={reserving} reservation={v.reservation} vehicleLabel={`${v.brand} ${v.model}${v.licensePlate ? ' · ' + v.licensePlate : ''}`} />{/key}
  {/if}
  {#if data.access?.socialPublishing && !data.access.editCatalog && websiteVisibility(v).visible}
    {#await data.signedPhotos then photos}
      <FacebookPublication socialOnly id={v.id} details={v} photos={photos} online={true} publicationHistory={data.facebookHistory ?? undefined} />
    {:catch}<p role="status">Não foi possível carregar as fotografias para publicação.</p>{/await}
  {/if}

  <!-- The DRAFT banner always appears first for an inventory vehicle that is not ready for sale because its price is missing. The CTA opens the publication flow, which requires a price and description. -->
  {#if v.status === 'DRAFT' && data.access?.editCatalog}
    <a
      href={crmPath(data.access.createVehicle ? `/viaturas/nova?viatura=${v.id}` : `/viaturas/${v.id}/editar`)}
      class="vehicle-context-link flex items-center gap-3 p-4 pl-5 border bg-[color-mix(in_oklab,var(--color-warning)_8%,transparent)] hover:bg-[color-mix(in_oklab,var(--color-warning)_14%,transparent)] transition-colors group"
      style="border-radius: var(--radius-btn); border-color: color-mix(in oklab, var(--color-warning) 45%, transparent);"
    >
      <span
        class="inline-flex items-center justify-center h-9 w-9 rounded-full flex-shrink-0"
        style="background: color-mix(in oklab, var(--color-warning) 25%, transparent);"
      >
        <Tag class="h-4 w-4" style="color: var(--color-warning);" />
      </span>
      <div class="flex-1 min-w-0">
        <div class="font-display font-semibold text-[14px]" style="color: var(--color-warning);">
          Esta viatura está em rascunho
        </div>
        <div class="mt-0.5 text-[13px] leading-relaxed text-[var(--color-text-muted)]">
          Complete os dados e escolha se conclui apenas no CRM ou também publica no site. Enquanto
          estiver em rascunho não pode ser vendida nem aparece como disponível.
        </div>
      </div>
      <span
        class="text-xs font-semibold group-hover:translate-x-0.5 transition-transform flex-shrink-0"
        style="color: var(--color-warning);"
      >
        Completar ficha →
      </span>
    </a>
  {/if}

  <!--
    Provenance banner — only renders for vehicles that came into stock as a
    customer trade-in. Surfaces the link back to the originating sale so the
    dealer can follow consolidated profit across both deals (the future sale
    of this car + the sale that produced it).
  -->
  {#if v.sourceTradeIn}
    {@const origin = v.sourceTradeIn}
    <a
      href={crmPath(`/vendas/${origin.sale.id}`)}
      class="vehicle-context-link flex items-center gap-3 p-3 pl-4 border border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[color-mix(in_oklab,var(--color-warning)_6%,transparent)] hover:bg-[color-mix(in_oklab,var(--color-warning)_10%,transparent)] transition-colors group"
      style="border-radius: var(--radius-btn);"
    >
      <span
        class="inline-flex items-center justify-center h-8 w-8 rounded-full"
        style="background: color-mix(in oklab, var(--color-warning) 18%, transparent);"
      >
        <ArrowRightLeft class="h-4 w-4" style="color: var(--color-warning);" />
      </span>
      <div class="flex-1 min-w-0 text-[13px]">
        <span class="font-display font-semibold"
          >{origin.sale.cancelledAt
            ? origin.sale.cancellationDecision?.tradeInAction === 'KEEP'
              ? 'Retoma mantida · aquisição independente'
              : 'Retoma devolvida · histórico fora do stock'
            : 'Adquirido como retoma'}</span
        >
        <span class="text-[var(--color-text-muted)]">
          · na venda de {origin.sale.vehicle.brand}
          {origin.sale.vehicle.model}
          ({origin.sale.vehicle.year}) a {origin.sale.customer.name} em
          {formatDate(origin.sale.saleDate)}
          {#if origin.sale.cancelledAt}
            · venda anulada{/if}
        </span>
      </div>
      <span
        class="text-xs font-semibold text-[var(--color-warning)] group-hover:translate-x-0.5 transition-transform"
      >
        Ver venda →
      </span>
    </a>
  {/if}

  <!-- Top grid: gallery + spec/profit -->
  <div class="vehicle-overview">
    <div class="vehicle-media">
      {#await data.signedPhotos}
        <PhotoGallery
          vehicleId={v.id}
          vehicleName={`${v.brand} ${v.model}`}
          photos={[]}
          loading
          photoCount={v.photos.length}
          principalPath={vehiclePrincipalPath(v) ?? null}
          framing={v.galleryFraming ?? {}}
          editable={false}
        />
      {:then signedPhotos}
        <PhotoGallery
          vehicleId={v.id}
          vehicleName={`${v.brand} ${v.model}`}
          photos={signedPhotos}
          addPhotosHref={data.access?.editCatalog ? crmPath(`/viaturas/${v.id}/editar`) : undefined}
          principalPath={vehiclePrincipalPath(v) ?? null}
          framing={v.galleryFraming ?? {}}
          editable={false}
        />
      {:catch}
        <PhotoGallery
          vehicleId={v.id}
          vehicleName={`${v.brand} ${v.model}`}
          photos={[]}
          loadError
          photoCount={v.photos.length}
          principalPath={vehiclePrincipalPath(v) ?? null}
          framing={v.galleryFraming ?? {}}
          editable={false}
        />
      {/await}


    </div>

    <div class="vehicle-sidebar">
      <Panel>
        <PanelHeader icon={Car} title="Especificações" />
        {#key v.id}<VehicleSpecifications vehicle={v} />{/key}
      </Panel>

      <section class="vehicle-document-status" id="estado-documentos" tabindex="-1" aria-label="Documentação da viatura">
        {#if !docsKnown || pendingCount === 0}
          <div class="document-summary">
            <FileText size={17} aria-hidden="true" />
            <p>{docsKnown ? 'Sem pendências documentais' : 'Não foi possível confirmar as pendências documentais.'}</p>
            {#if data.access?.editCatalog}<a href={crmPath(`/viaturas/${v.id}/editar#documentos`)}>Atualizar</a>{/if}
          </div>
        {:else}
          <Panel>
            <PanelHeader icon={Files} title="Documentos pendentes" wrapTitle>
              {#snippet actions()}
                <span class="pending-count">{pendingCount}<span class="sr-only">{pendingCount === 1 ? ' PENDENTE' : ' PENDENTES'}</span></span>
              {/snippet}
            </PanelHeader>
            <div class="pending-doc-body">
              <ul class="pending-document-list">
                {#each pendingDocs as document (document.key)}<li>
                    {document.label}
                  </li>{/each}
              </ul>
              {#if data.access?.editCatalog}<Button
                variant="outline"
                size="sm"
                href={crmPath(`/viaturas/${v.id}/editar#documentos`)}>Atualizar</Button
              >{/if}
            </div>
          </Panel>
        {/if}
      </section>
      {#key v.id}<ExpenseTable expenses={v.expenses} total={v.expensesTotal} vehicleStatus={v.status} />{/key}
    </div>
  </div>

  <!-- Profit card -->
  <ProfitCard
    purchasePrice={v.purchasePrice}
    salePrice={v.salePrice}
    expensesTotal={v.expensesTotal}
    expensesVat={v.expensesVat}
    figures={v.figures}
    sale={v.sale
      ? {
          vatAmount: v.sale.vatAmount,
          commission: v.sale.commission,
          realProfit: v.sale.realProfit,
        }
      : null}
  />

  {#if v.sale}
    {@const saleId = v.sale.id}
    <Panel>
      <PanelHeader icon={Tag} title="Venda registada" meta={deliveryLabels[v.sale.deliveryStatus]} wrapTitle>
        {#snippet actions()}
          <Button variant="outline" size="sm" href={crmPath(`/vendas/${saleId}`)}>Ver venda</Button>
        {/snippet}
      </PanelHeader>
      <div class="sale-information grid grid-cols-1 md:grid-cols-3 gap-5 text-[14px]">
        <div>
          <div class="crm-field-caption mb-1">
            Cliente
          </div>
          <a
            href={crmPath(`/clientes/${v.sale.customer.id}`)}
            class="font-semibold hover:text-[var(--color-red)] transition-colors"
          >
            {v.sale.customer.name}
          </a>
          <div class="font-mono text-[11px] text-[var(--color-text-muted)] mt-0.5">
            NIF {v.sale.customer.nif}
          </div>
        </div>
        <div>
          <div class="crm-field-caption mb-1">
            Data
          </div>
          <time datetime={v.sale.saleDate.slice(0, 10)}>{formatDate(v.sale.saleDate)}</time>
        </div>
        <div>
          <div class="crm-field-caption mb-1">
            Valor
          </div>
          <div class="num-value text-[18px]">
            {formatEUR(v.sale.salePrice)}
          </div>
        </div>
      </div>
    </Panel>
    <SaleDocuments scope="sale" id={saleId} />
  {/if}
  {#if data.currentUser?.role === 'ADMIN'}<VehicleDeletePanel id={v.id} brand={v.brand} model={v.model} blocked={!!v.sale} />{/if}
  {#if created || edited}
    <section class="vehicle-record-history" aria-label="Registo no CRM">
      <dl class="vehicle-record-times">
        {#if created}
          <div>
            <dt>
              <span class="vehicle-record-icon" aria-hidden="true"><CalendarPlus size={16} /></span>
              Adicionada ao CRM
            </dt>
            <dd><time datetime={v.createdAt}>{created}</time></dd>
          </div>
        {/if}
        {#if edited}
          <div title="Última alteração guardada na ficha, incluindo fotografias, estado e publicação">
            <dt>
              <span class="vehicle-record-icon" aria-hidden="true"><History size={16} /></span>
              Última edição
            </dt>
            <dd><time datetime={v.updatedAt}>{edited}</time></dd>
          </div>
        {/if}
      </dl>
    </section>
  {/if}
</section>

<style>
  .vehicle-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px 20px;
  }
  .header-status {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
  }
  .header-status .vehicle-tags {
    margin: 0;
    column-gap: 14px;
  }
  .vehicle-vin {
    letter-spacing: 0.07em;
  }
  .vehicle-title {
    display: flex;
    align-items: center;
    gap: 19px;
  }
  .vehicle-title :global(h1 > span) { color: var(--color-red-soft); }
  .vehicle-brand-mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 64px;
    height: 53px;
    padding-inline-end: 17px;
    border-inline-end: 1px solid var(--color-border-strong);
    color: var(--color-text-muted);
  }
  .vehicle-brand-mark :global(img + svg) { display: none; }
  .vehicle-dates {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 7px;
    margin-top: 8px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .vehicle-dates time {
    color: var(--color-text);
    font-weight: 550;
  }
  .stock-days::before { content: '·'; margin-right: 7px; }
  .vehicle-record-history {
    padding-block-start: 16px;
    border-top: 1px solid var(--color-border);
    color: var(--color-text-muted);
  }
  .vehicle-record-times {
    display: flex;
    flex-wrap: wrap;
    gap: 12px clamp(18px, 4vw, 44px);
    font-size: 12px;
    line-height: 1.4;
  }
  .vehicle-record-times > div {
    position: relative;
    display: grid;
    gap: 2px;
    padding-inline-start: 42px;
  }
  .vehicle-record-icon {
    position: absolute;
    inset-inline-start: 0;
    inset-block-start: 50%;
    translate: 0 -50%;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--color-text) 5%, var(--color-bg-1));
  }
  .vehicle-record-times dd {
    color: var(--color-text);
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .vehicle-notes {
    display:flex;align-items:baseline;gap:8px;white-space:pre-line;
    overflow-wrap: anywhere;
    padding:0;
    color: color-mix(in srgb, var(--color-text) 62%, var(--color-text-muted));
    font: 500 14px/1.7 var(--font-sans);
  }
  .vehicle-detail {
    --record-pad: clamp(14px, 1.65vw, 22px);
    --record-gap: clamp(14px, 1.4vw, 20px);
    container: vehicle-sheet / inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--record-gap);
  }
  .vehicle-overview {
    display: grid;
    gap: var(--record-gap);
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  }
  .vehicle-media, .vehicle-sidebar {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--record-gap);
  }
  .vehicle-detail :global(.panel-header) {
    padding: 9px var(--record-pad);
    min-height: 58px;
    background: linear-gradient(110deg, color-mix(in srgb, var(--color-text) 7%, var(--color-bg-1)), var(--color-bg-1) 76%);
  }
  .vehicle-detail :global(.panel-icon) {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
    border: 0;
    border-radius: 6px;
    color: var(--color-text-muted);
    background: color-mix(in srgb, var(--color-text) 4%, transparent);
  }
  .vehicle-detail :global(.panel-heading-title) {
    font: 650 17px/1.3 var(--font-sans);
    letter-spacing: -.025em;
  }
  .vehicle-detail :global(.panel-meta) {
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    text-transform: none;
  }
  .sale-information { padding: var(--record-pad); overflow-wrap: anywhere; }
  .vehicle-actions :global(.crm-action) {
    font-weight: 600;
    padding-inline: 16px;
    min-height: 44px;
    height: auto;
  }
  .vehicle-actions :global(.crm-action:not(.sell-vehicle-action)) {
    background-color: var(--color-bg-1);
  }
  .vehicle-actions :global(.crm-action:not(.sell-vehicle-action) svg) { color: var(--color-text-muted); }
  .publication-tools {
    display: flex;
    align-items: center;
    margin-inline-start: auto;
  }
  .publication-tools:not(:has(> *)) { display: none; }
  .highlight-action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 44px;
    padding-inline: 13px;
    position: relative;
    isolation: isolate;
    border-radius: inherit;
    font: 600 12px var(--font-sans);
    color: var(--color-text);
    white-space: nowrap;
  }
  .publication-tools .highlight-action:not(:first-child)::before {
    content: '';
    position: absolute;
    inset: 10px auto 10px 0;
    width: 1px;
    background: var(--color-border-strong);
  }
  .highlight-action::after {
    content: '';
    position: absolute;
    inset: 5px;
    z-index: -1;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    opacity: 0;
  }
  .highlight-action:is(:hover, :focus-visible)::after { opacity: 1; }
  .highlight-action :global(svg) { color: var(--color-text-muted); }
  .highlight-action:is(:hover, :focus-visible, .featured-vehicle-action) :global(svg) { color: var(--color-warning); }
  .vehicle-actions, .sale-actions, .asking-price {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .asking-price {
    flex-wrap: wrap;
    align-items: baseline;
    color: var(--color-text-muted);
    font: 550 12px var(--font-sans);
  }
  .asking-price:not(:only-child) {
    padding-right: 22px;
    margin-right: 14px;
    border-right: 1px solid var(--color-border-strong);
  }
  .asking-price strong {
    color: var(--color-text);
    font: 700 29px/1.35 var(--font-display);
    letter-spacing: -.02em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .vehicle-actions :global(.crm-action.edit-vehicle-action) {
    border-color: var(--color-border-strong);
    background-color: var(--color-bg-2);
  }
  .vehicle-actions :global(.crm-action:not(.sell-vehicle-action):is(:hover, :focus-visible)) {
    background-color: var(--color-bg-2);
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
  .vehicle-actions :global(.crm-action:is(:hover, :focus-visible) svg) { color: currentColor; }
  .vehicle-actions :global(.crm-action.edit-vehicle-action:hover) {
    background-color: var(--color-bg-3);
  }
  @media (prefers-reduced-motion: no-preference) {
    .highlight-action::after { transition: opacity 180ms ease; }
    .highlight-action :global(svg),
    .vehicle-actions :global(.crm-action), .vehicle-actions :global(.crm-action svg),
    .vehicle-document-status :global(a) {
      transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease, transform 160ms var(--ease-brand);
    }
    .highlight-action:active :global(svg),
    .vehicle-actions :global(.crm-action:active svg) { transform: scale(.9); }
  }
  @container vehicle-sheet (1030px <= width < 1110px) {
    .vehicle-actions :global(.crm-action) { padding-inline: 12px; }
    .asking-price:not(:only-child) { padding-right: 16px; margin-right: 8px; }
    .asking-price strong { font-size: 26px; }
  }
  @container vehicle-sheet (width < 1030px) {
    .vehicle-heading { grid-template-columns: minmax(0, 1fr); }
    .vehicle-actions { width: 100%; flex-wrap: wrap; }
    .asking-price:not(:only-child) { padding: 0; margin-right: auto; border: 0; }
  }
  @container vehicle-sheet (width < 830px) {
    .vehicle-overview { grid-template-columns: minmax(0, 1fr); }
  }
  @container vehicle-sheet (width < 540px) {
    .vehicle-detail :global(.panel-heading-title) { font-size: 15px; }
    .vehicle-detail :global(.panel-header) { min-height: 54px; }
    .header-status { gap: 8px; }
    .header-status .vehicle-tags { flex: 1 1 140px; }
    .vehicle-tags { min-width: 0; }
    .vehicle-vin { flex-basis: 100%; }
    .header-status :global(.published-channels) { flex-shrink: 0; padding: 0 4px; }
    .header-status :global(.published-channels .caption),
    .header-status :global(.published-channels > .publication-label) { display: none; }
    .publication-tools :global(.site-link) { min-width: 36px; justify-content: center; }
    .highlight-action { width: 44px; padding: 0; }
    .highlight-action span { display: none; }
  }
  @container vehicle-sheet (width < 345px) {
    .vehicle-dates { display: grid; grid-template-columns: auto 1fr; }
    .vehicle-dates span { grid-column: 2; }
    .stock-days::before { content: none; }
  }
  @media (max-width: 767px) {
    .vehicle-detail {
      padding-top: 16px;
    }
    .vehicle-heading {
      gap: 12px;
    }
    .vehicle-title {
      gap: 10px;
    }
    .vehicle-brand-mark {
      width: 49px;
      height: 43px;
      padding-inline-end: 10px;
    }
    .vehicle-brand-mark :global(img) { max-width: 37px; max-height: 37px; }
    .vehicle-dates { font-size: 11px; gap: 4px 5px; }
    .stock-days::before { margin-right: 5px; }
    .vehicle-title :global(h1) {
      min-width: 0;
      font-size: clamp(22px, 6.5vw, 28px);
      line-height: 1.1;
      overflow-wrap: anywhere;
    }
    .header-status .vehicle-tags {
      gap: 5px 10px;
    }
    .vehicle-tags :global(.status-line) { font-size: 12px; gap: 6px; }
    .vehicle-vin {
      overflow-wrap: anywhere;
    }
    .vehicle-public-status {
      overflow-wrap: anywhere;
    }
    .vehicle-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 7px;
    }
    .asking-price strong { font-size: clamp(20px, 6.4vw, 25px); }
    .sale-actions {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
      gap: 7px;
    }
    .vehicle-actions :global(.crm-action) {
      min-width: 0;
      min-height: 44px;
      margin: 0;
      padding: 6px 8px;
      gap: 5px;
      justify-content: center;
      text-align: center;
      white-space: normal;
      font-size: 12px;
      line-height: 1.2;
    }
    .vehicle-actions :global(.crm-action svg) {
      flex: none;
    }
    .vehicle-context-link {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 5px 8px;
      padding: 10px;
      overflow-wrap: anywhere;
    }
    .vehicle-context-link > :last-child {
      grid-column: 2;
    }
  }
  .document-summary {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 5px var(--record-pad);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .document-summary p {
    min-width: 0;
  }
  .vehicle-document-status :global(a) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 36px;
    padding: 6px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    color: var(--color-text);
    font: 550 12px/1.35 var(--font-sans);
  }
  .vehicle-document-status :global(a:is(:hover, :focus-visible)) {
    border-color: var(--color-border-strong);
    background-color: var(--color-bg-2);
  }
  .pending-doc-body, .pending-document-list {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px 16px;
  }
  .pending-doc-body {
    justify-content: space-between;
    padding: 14px var(--record-pad);
  }
  .pending-document-list { flex: 1 1 145px; }
  .vehicle-document-status {
    --pending: var(--color-warning);
  }
  .vehicle-document-status :global(.panel-header) {
    background: linear-gradient(105deg, color-mix(in srgb, var(--pending) 11%, var(--color-bg-1)), var(--color-bg-1));
    border-bottom-color: color-mix(in srgb, var(--pending) 15%, var(--color-border));
  }
  .vehicle-document-status :global(.panel-icon) {
    background: color-mix(in srgb, var(--pending) 10%, transparent);
    color: var(--pending);
  }
  .pending-count {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    padding: 2px 7px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--color-warning) 10%, transparent);
    font-weight: 650;
    color: var(--color-warning);
  }
  .pending-document-list li {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 600 13px/1.45 var(--font-sans);
  }
  .pending-document-list li::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-warning);
  }
  @media (pointer: coarse) {
    .vehicle-document-status :global(a) { min-height: 44px; }
  }
  .next-steps {display:grid;gap:5px}
  .next-steps>div,.next-steps a{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .next-steps>div{gap:0 24px}
  .next-steps a{min-height:44px;font:580 14px/1.35 var(--font-sans)}
  .next-steps a:hover{text-decoration:underline;text-underline-offset:3px}
  .next-steps .pending{color:var(--color-warning)}
  #estado-documentos{scroll-margin-block:96px}
  .vehicle-notes :global(svg){flex:none;align-self:start;margin-top:3px}
</style>
