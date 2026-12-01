<script lang="ts">
  import BrandLogo from '$lib/components/vehicle/BrandLogo.svelte';
  import { crmPath } from '$lib/paths';
  import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import {
    ArrowRightLeft,
    ArrowUpRight,
    Calendar,
    CalendarPlus,
    Car,
    Check,
    FileText,
    Fuel as FuelIcon,
    Gauge,
    History,
    Pencil,
    Star,
    Tag,
  } from 'lucide-svelte';
  import VehiclePublicationSummary from '$lib/components/vehicle/VehiclePublicationSummary.svelte';
  import { websiteVisibility } from '$lib/vehicles/websiteVisibility';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import SpecRow from '$lib/components/brand/SpecRow.svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import PhotoGallery from '$lib/components/vehicle/PhotoGallery.svelte';
  import ExpenseTable from '$lib/components/vehicle/ExpenseTable.svelte';
  import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';
  import ProfitCard from '$lib/components/vehicle/ProfitCard.svelte';
  import { formatDate, formatEUR, formatKm, formatLisbonDateTime } from '$lib/utils/format';
  import type { PageData } from './$types';
  import type { HighlightStatus } from '$lib/highlights/highlightStatus';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  // Reactive: when SvelteKit re-runs the load function after a form action,
  // `data` is reassigned and these derived values pick up the new vehicle.
  const v = $derived(data.vehicle);
  const created = $derived(formatLisbonDateTime(v.createdAt));
  const edited = $derived(
    !created || Date.parse(v.updatedAt) > Date.parse(v.createdAt)
      ? formatLisbonDateTime(v.updatedAt)
      : null,
  );
  const highlightStatus = $derived(
    data.homepageHighlight ??
      Promise.resolve(data.isFeatured).then<HighlightStatus>((featured) =>
        featured ? 'live' : 'none',
      ),
  );

  const FUEL_LABELS: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido Plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };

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

<section class="vehicle-detail pt-8 pb-12 space-y-6">
  <!-- Header -->
  <div class="vehicle-heading crm-record-heading">
    <div class="header-status">
      <div class="vehicle-tags mb-2 flex flex-wrap items-center gap-2">
        <StatusBadge status={v.status} />
        {#if v.licensePlate}
          <!-- Stylized Portuguese license plate with the authentic blue prefix. -->
          <span
            class="inline-flex items-center font-mono text-[10px] uppercase tracking-[0.18em] border border-[var(--color-border-strong)] overflow-hidden"
            style="border-radius: 3px;"
            title="Matrícula portuguesa"
          >
            <span class="bg-[#154e91] text-white font-bold text-[9px] tracking-[0.12em] px-1.5 py-1"
              >PT</span
            >
            <span class="px-2 py-1 tracking-[0.18em] text-[var(--color-text)]">
              {v.licensePlate}
            </span>
          </span>
        {/if}
        {#if v.vin}<span
            class="vehicle-vin font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--color-text-faint)]"
          >
            VIN {v.vin}
          </span>{/if}
      </div>
      <VehiclePublicationSummary vehicle={v} history={data.currentUser?.role === 'ADMIN' ? data.facebookHistory : undefined} />
    </div>
    <div class="min-w-0">
      <div class="vehicle-title">
        <div class="vehicle-brand-mark"><BrandLogo name={v.brand} size={36} /></div>
        <div class="min-w-0">
          <PageTitle text={`${v.brand} `} accent={v.model} size="lg" />
          <p class="vehicle-dates">
            <Calendar size={14} aria-hidden="true" />
            <span>Adquirida em <time datetime={v.acquisitionDate.slice(0, 10)}>{formatDate(v.acquisitionDate)}</time></span>
            {#if v.soldDate}
              <span>Vendida em <time datetime={v.soldDate.slice(0, 10)}>{formatDate(v.soldDate)}</time></span>
            {/if}
          </p>
        </div>
      </div>
      {#if data.currentUser?.role !== 'ADMIN' && websiteVisibility(v).state === 'blocked'}
        <p class="vehicle-public-status mt-2 text-[13px] text-[var(--color-text-muted)]">
          {websiteVisibility(v).detail}
        </p>
      {/if}
    </div>
    <div class="vehicle-actions flex flex-wrap items-center gap-2">
      {#if websiteVisibility(v).visible && v.publicSlug}
        <a
          class="public-view-link"
          href={publicVehicleUrl(PUBLIC_WEBSITE_URL, v.publicSlug)}
          target="_blank"
          rel="noreferrer"
        >
          <span class="public-view-text">Ver ficha pública</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      {/if}
      {#await highlightStatus}
        <Button
          variant="outline"
          href={crmPath(`/site/destaques?viatura=${encodeURIComponent(v.id)}`)}
          ><Star class="h-4 w-4" />Ver destaques</Button
        >
      {:then status}
        <Button
          variant="outline"
          class={status === 'live' ? 'featured-vehicle-action' : ''}
          href={crmPath(`/site/destaques?viatura=${encodeURIComponent(v.id)}`)}
          ><Star class="h-4 w-4" fill={status === 'live' ? 'currentColor' : 'none'} />{status ===
          'live'
            ? 'Ver destaque'
            : status === 'hidden'
              ? 'Rever destaque'
              : status === 'unknown'
                ? 'Ver destaques'
                : 'Destacar viatura'}</Button
        >
      {:catch}<Button
          variant="outline"
          href={crmPath(`/site/destaques?viatura=${encodeURIComponent(v.id)}`)}
          ><Star class="h-4 w-4" />Ver destaques</Button
        >{/await}
      <Button
        variant="outline"
        class="edit-vehicle-action"
        href={crmPath(`/viaturas/${v.id}/editar`)}
      >
        <Pencil class="h-4 w-4" />
        Editar
      </Button>

      {#if !v.sale && ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(v.status)}
        <Button
          variant="primary"
          class="sell-vehicle-action"
          href={crmPath(`/viaturas/${v.id}/vender`)}
        >
          <Check class="h-4 w-4" />
          Vender viatura
        </Button>
      {/if}
    </div>
  </div>


  <!-- The DRAFT banner always appears first for an inventory vehicle that is not ready for sale because its price is missing. The CTA opens the publication flow, which requires a price and description. -->
  {#if v.status === 'DRAFT'}
    <a
      href={crmPath(`/viaturas/nova?viatura=${v.id}`)}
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
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div class="lg:col-span-7 min-w-0 space-y-6">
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

      {#if v.description?.trim()}<Panel>
          <PanelHeader icon={FileText} title="Notas" />
          <div class="vehicle-notes p-5 text-[14px] leading-relaxed text-[var(--color-text-muted)]">
            {v.description}
          </div>
        </Panel>{/if}
    </div>

    <div class="vehicle-sidebar lg:col-span-5 min-w-0 space-y-6">
      <!-- Specs -->
      <Panel>
        <PanelHeader icon={Car} title="Especificações" />
        <div class="vehicle-specs">
          <SpecRow
            icon={Tag}
            label="PVP"
            value={v.salePrice ? formatEUR(v.salePrice) : '—'}
            valueClass="num-value"
          />
          <SpecRow icon={Gauge} label="Quilometragem" value={formatKm(v.mileage)} />
          <SpecRow icon={Calendar} label="Ano" value={String(v.year)} />
          <SpecRow icon={FuelIcon} label="Combustível" value={FUEL_LABELS[v.fuel] ?? v.fuel} />
        </div>
      </Panel>

      <section class="vehicle-document-status" aria-label="Documentação da viatura">
        {#if !docsKnown || pendingCount === 0}
          <div class="document-summary">
            <FileText size={17} aria-hidden="true" />
            <p>{docsKnown ? 'Sem pendências documentais' : 'Não foi possível confirmar as pendências documentais.'}</p>
            <a href={crmPath(`/viaturas/${v.id}/editar#documentos`)}>Atualizar</a>
          </div>
        {:else}
          <Panel>
            <PanelHeader
              icon={FileText}
              title="Documentos pendentes"
              meta={`${pendingCount} ${pendingCount === 1 ? 'PENDENTE' : 'PENDENTES'}`}
            />
            <div class="pending-doc-body">
              <ul class="pending-document-list">
                {#each pendingDocs as document (document.key)}<li>
                    <FileText size={14} aria-hidden="true" />{document.label}
                  </li>{/each}
              </ul>
              <Button
                variant="outline"
                size="sm"
                href={crmPath(`/viaturas/${v.id}/editar#documentos`)}>Atualizar</Button
              >
            </div>
          </Panel>
        {/if}
      </section>
      <ExpenseTable expenses={v.expenses} vehicleStatus={v.status} />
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
      <div class="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-[14px]">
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
  {/if}
  <VehicleDeletePanel id={v.id} brand={v.brand} model={v.model} blocked={!!v.sale} />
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
    align-items: end;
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
  }
  .vehicle-vin {
    letter-spacing: 0.07em;
  }
  .vehicle-title {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .vehicle-brand-mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 52px;
    height: 52px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .vehicle-dates {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin-top: 8px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .vehicle-dates time {
    color: var(--color-text);
    font-weight: 550;
  }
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
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .vehicle-record-times dd {
    color: var(--color-text);
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .vehicle-notes {
    background: var(--color-control, var(--color-bg-0));
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .vehicle-specs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1px;
    background: var(--color-border);
  }
  .vehicle-specs :global(.spec-row) {
    padding: 14px 12px;
    background: var(--color-bg-1);
  }
  @media (max-width: 1023px) {
    .vehicle-heading {
      grid-template-columns: minmax(0, 1fr);
    }
    .vehicle-actions {
      width: 100%;
    }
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
      width: 44px;
      height: 44px;
    }
    .vehicle-title :global(h1) {
      min-width: 0;
      font-size: clamp(22px, 6.5vw, 28px);
      line-height: 1.1;
      overflow-wrap: anywhere;
    }
    .vehicle-tags {
      gap: 4px 6px;
    }
    .vehicle-vin {
      overflow-wrap: anywhere;
    }
    .vehicle-public-status {
      overflow-wrap: anywhere;
    }
    .vehicle-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: stretch;
      gap: 6px;
    }
    .vehicle-actions :global(a) {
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
    .vehicle-actions :global(a svg) {
      flex: none;
    }
    .vehicle-actions :global(a.sell-vehicle-action) {
      margin-inline: 0;
    }
    .vehicle-actions :global(a:last-child:nth-child(odd)) {
      grid-column: 1 / -1;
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
  .public-view-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    white-space: nowrap;
    font-size: 13px;
    text-decoration: none;
    color: var(--color-text);
  }
  .public-view-text {
    position: relative;
    text-decoration: none;
    text-underline-offset: 4px;
  }
  .public-view-text::after {
    content: '';
    position: absolute;
    left: 0;
    bottom: 0;
    width: 0;
    height: 1px;
    background: currentColor;
    transition: width 420ms ease;
  }
  .public-view-link:is(:hover, :focus-visible) .public-view-text::after {
    width: 100%;
  }
  .public-view-link:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
    border-radius: var(--radius-btn);
  }
  .vehicle-actions :global(.edit-vehicle-action) {
    border-color: var(--color-text-muted);
    background: var(--color-bg-2);
    font-weight: 600;
    color: var(--color-text);
  }
  .vehicle-actions :global(.edit-vehicle-action:hover) {
    border-color: var(--color-text);
  }
  .vehicle-actions :global(.sell-vehicle-action) {
    margin-left: auto;
  }
  .document-summary {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 4px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .document-summary p {
    min-width: 0;
  }
  .document-summary a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    flex-shrink: 0;
    text-decoration: underline;
    text-underline-offset: 3px;
    color: var(--color-text-muted);
  }
  .document-summary a:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .pending-doc-body {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 16px;
  }
  .pending-document-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    flex: 1;
    min-width: 150px;
  }
  .vehicle-document-status :global(h3) {
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
    line-height: 1.15;
  }
  .pending-document-list li {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 10px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 35%, var(--color-border));
    border-radius: var(--radius-btn);
    font-size: 12px;
    color: var(--color-warning);
    background: color-mix(in srgb, var(--color-warning) 7%, transparent);
  }
  .vehicle-actions :global(.featured-vehicle-action) {
    border-color: var(--color-warning);
    color: var(--color-warning);
  }
  .public-view-link {
    align-self: center;
    align-items: center;
    min-height: 44px;
    padding-block: 0;
    gap: 8px;
  }
  .public-view-link:focus-visible :global(svg) {
    transform: translate(3px, -3px);
  }
  @media (hover: hover) {
    .public-view-link:hover :global(svg) {
      transform: translate(3px, -3px);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .public-view-link :global(svg) {
      transition:
        transform 220ms ease,
        color 300ms ease;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .public-view-link :global(svg),
    .public-view-link:is(:hover, :focus-visible) :global(svg) {
      transition: none;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .public-view-text::after {
      transition: none;
    }
  }
  .public-view-link :global(svg) {
    position: relative;
    top: -1px;
  }
</style>
