<script lang="ts">
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import SaleDocuments from '$lib/components/vehicle/SaleDocuments.svelte';
  import ReservationPanel from '$lib/components/vehicle/ReservationPanel.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import { brand } from '$lib/brand/config';
  import { fuels } from '$lib/components/vehicle/stock';
  import StockComparison from '$lib/components/vehicle/StockComparison.svelte';
  import { crmPath } from '$lib/paths';
  import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publishedVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import {
    ArrowRightLeft,
    ArrowDown,
    ArrowRight,
    CalendarPlus,
    Car,
    Receipt,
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

  import Button from '$lib/components/common/Button.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import PhotoGallery from '$lib/components/vehicle/PhotoGallery.svelte';
  import ExpenseTable from '$lib/components/vehicle/ExpenseTable.svelte';
  import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';
  import ProfitCard from '$lib/components/vehicle/ProfitCard.svelte';
  import { formatDate, formatEUR, formatKm, formatLisbonDateTime } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let reserving = $state(false);
  // Reactive: when SvelteKit re-runs the load function after a form action,
  // `data` is reassigned and these derived values pick up the new vehicle.
  const v = $derived(data.vehicle);
  let now = $state(Date.now());
  const activeOffer = $derived(v.offer && Date.parse(v.offer.validUntil) > now ? v.offer : null);
  $effect(() => {
    if (!activeOffer) return;
    const timeout = setTimeout(
      () => (now = Date.now()),
      Math.min(Math.max(0, Date.parse(activeOffer.validUntil) - Date.now() + 40), 2147483647),
    );
    return () => clearTimeout(timeout);
  });
  const created = $derived(formatLisbonDateTime(v.createdAt));
  const edited = $derived(
    !created || Date.parse(v.updatedAt) > Date.parse(v.createdAt)
      ? formatLisbonDateTime(v.updatedAt)
      : null,
  );
  const highlightStatus = $derived(data.homepageHighlight);
  const highlightLabel = $derived(
    {
      live: 'Ver destaque',
      hidden: 'Rever destaque',
      unknown: 'Ver destaques',
      none: 'Destacar no site',
    }[highlightStatus],
  );

  const lisbonDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' });
  const stockDays = $derived(
    (Date.parse(lisbonDate.format(new Date())) - Date.parse(v.acquisitionDate.slice(0, 10))) /
      86400000,
  );
  const stateOnly = $derived(v.status === 'RESERVED' && !v.reservation);
  const canHighlight = $derived(
    data.access?.editCatalog && websiteVisibility(v).visible && !!vehiclePrincipalPath(v),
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
  <title>{v.brand} {v.model} · {brand.name}</title>
</svelte:head>

<section class="vehicle-detail">
  <div class="vehicle-stage">
    {@render gallery()}
    <div class="vehicle-heading">
      <div class="header-status">
        {#if v.licensePlate}<VehiclePlate plate={v.licensePlate} />{/if}
        <StatusBadge status={v.status} appearance="dot" />
        {#if (v.status === 'AVAILABLE' || v.status === 'RESERVED') && !v.sale && !v.soldDate}
          <div class="present">
            {#key v.id}<StockComparison
                single
                items={[{ id: v.id, brand: v.brand, model: v.model, licensePlate: v.licensePlate }]}
              />{/key}
          </div>
        {/if}
      </div>
      <div class="vehicle-title">
        <h1>{v.brand} {v.model}</h1>
        <div class="spec-run">
          <span>{v.year}</span>
          {#if v.mileage != null}<span>{formatKm(v.mileage)}</span>{/if}
          <span>{fuels[v.fuel]}</span>
          {#if v.publicTransmission}<span
              >{v.publicTransmission === 'AUTOMATIC' ? 'Automática' : 'Manual'}</span
            >{/if}
        </div>
      </div>
      <div class="vehicle-actions">
        <div class="asking-price" class:draft-rate={v.status === 'DRAFT'}>
          {#if v.sale}
            <span>Preço de venda</span>
            <strong class="num-value">{formatEUR(v.sale.salePrice)}</strong>
          {:else if activeOffer}
            <span>Em campanha · até {formatLisbonDateTime(activeOffer.validUntil)}</span>
            <strong class="num-value">{formatEUR(activeOffer.price)}</strong>
            <small>Preço base {formatEUR(v.salePrice)}</small>
          {:else if v.salePrice && Number(v.salePrice) > 0}
            <span
              >{v.status === 'DRAFT'
                ? 'Preço indicado'
                : v.publicPriceOnRequest
                  ? 'Preço base · sob consulta no site'
                  : v.basePriceOnly
                    ? 'Preço base'
                    : 'PVP'}</span
            >
            <strong class="num-value">{formatEUR(v.salePrice)}</strong>
          {:else}
            <span>Preço de venda</span><strong>Por definir</strong>
          {/if}
        </div>
        {#if v.status === 'DRAFT'}
          <div class="draft-stage">
            <p>
              Ainda fora do stock.{#if data.access?.editCatalog}
                Confirma os dados para a disponibilizar.{/if}
            </p>
            {#if v.photos.length}<small
                >{v.photos.length === 1 ? '1 fotografia' : v.photos.length + ' fotografias'}</small
              >{/if}
            {#if data.access?.editCatalog}
              <Button
                variant="primary"
                class="finish-draft"
                href={crmPath(
                  data.access.createVehicle
                    ? '/viaturas/nova?viatura=' + v.id
                    : '/viaturas/' + v.id + '/editar',
                )}
              >
                Completar ficha <ArrowRight size={17} />
              </Button>
            {/if}
          </div>
        {:else if data.access?.editCatalog}
          <Button
            variant="outline"
            class="edit-vehicle-action"
            neutralFeedback={false}
            href={crmPath(`/viaturas/${v.id}/editar`)}
          >
            <Pencil size={16} />Editar
          </Button>
        {/if}
        {#if canSell}
          {#if v.reservation}
            <p class="reservation-state">
              Reserva de <a href={crmPath('/clientes/' + v.reservation.customer.id)}
                >{v.reservation.customer.name}</a
              >
              · {Number(v.reservation.deposit) > 0
                ? 'Sinal ' + formatEUR(v.reservation.deposit)
                : 'Sem sinal'}
            </p>
          {:else if stateOnly}
            <p class="reservation-state">
              Marcada como reservada. Sem registo de cliente ou sinal associado à reserva.
            </p>
          {/if}
          <div class="sale-actions">
            <Button
              variant="outline"
              class="reserve-vehicle-action"
              hasPopup="dialog"
              onclick={() => (reserving = true)}
            >
              <CalendarPlus size={17} />{v.reservation
                ? 'Ver reserva'
                : stateOnly
                  ? 'Gerir reserva'
                  : 'Reservar'}
            </Button>
            <Button
              variant="primary"
              class="sell-vehicle-action"
              href={crmPath(`/viaturas/${v.id}/vender`)}
            >
              Vender viatura <ArrowRight size={18} />
            </Button>
          </div>
        {:else if v.sale}
          <a class="sale-ref" href={crmPath('/vendas/' + v.sale.id + '#entrega')}>
            <div>
              <small>{deliveryLabels[v.sale.deliveryStatus] ?? 'Venda registada'}</small><strong
                >{v.sale.customer.name}</strong
              >
            </div>
            <span>Ver venda <ArrowRight size={17} /></span>
          </a>
        {/if}
      </div>
      {#if v.description?.trim() || pendingCount}
        <section class="next-steps" aria-label="Acompanhamento da viatura">
          {#if v.description?.trim()}<div class="vehicle-notes">
              <FileText size={17} aria-hidden="true" />
              <p>{v.description}</p>
            </div>{/if}
          {#if pendingCount}
            <a class="pending" href="#estado-documentos"
              ><Files size={17} />{pendingDocs.length === 1 && pendingDocs[0]?.key === 'docs'
                ? 'Rever documentação'
                : pendingDocs.map((doc) => doc.label).join(' · ') + ' em falta'}
              <ArrowDown size={16} /></a
            >
          {/if}
        </section>
      {/if}
      <div class="shortcuts">
        {#if v.licensePlate}<a
            class="requests"
            aria-label="Pedidos por matrícula"
            href={crmPath('/oportunidades?filtro=todas&q=' + encodeURIComponent(v.licensePlate))}
          >
            <ModuleIcon type="oportunidades" size={17} /><span>Pedidos</span><span class="by-plate"
              >por matrícula</span
            >
          </a>{/if}
        <a href="#contas"><Receipt size={17} />Contas</a>
        <a href="#estado-documentos"><Files size={17} />Documentos</a>
      </div>
      <div class="channel-row">
        {@render channels()}
      </div>
      {#if !data.access?.editCatalog && websiteVisibility(v).state === 'blocked'}
        <p class="vehicle-public-status">{websiteVisibility(v).detail}</p>
      {/if}
      <div class="vehicle-dates">
        {#if !v.soldDate && v.status !== 'DRAFT' && canSell && stockDays >= 0}
          <span class="stock-days">{stockDays} {stockDays === 1 ? 'dia' : 'dias'} em stock</span>
        {/if}
        <span
          >Adquirida em <time datetime={v.acquisitionDate.slice(0, 10)}
            >{formatDate(v.acquisitionDate)}</time
          ></span
        >
        {#if v.soldDate}
          <span
            >Vendida em <time datetime={v.soldDate.slice(0, 10)}>{formatDate(v.soldDate)}</time
            ></span
          >
        {/if}
      </div>
    </div>
  </div>
  {#if canSell}
    {#key v.id}<ReservationPanel
        {stateOnly}
        bind:open={reserving}
        reservation={v.reservation}
        vehicleLabel={`${v.brand} ${v.model}${v.licensePlate ? ' · ' + v.licensePlate : ''}`}
      />{/key}
  {/if}
  {#if data.access?.socialPublishing && !data.access.editCatalog && websiteVisibility(v).visible}
    {#await data.signedPhotos then photos}
      <FacebookPublication
        socialOnly
        id={v.id}
        details={v}
        {photos}
        online={true}
        publicationHistory={data.facebookHistory ?? undefined}
      />
    {:catch}<p role="status">Não foi possível carregar as fotografias para publicação.</p>{/await}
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
    <div class="vehicle-sidebar">
      <Panel>
        <PanelHeader icon={Car} title="Especificações" />
        {#key v.id}<VehicleSpecifications vehicle={v} />{/key}
        {#if v.vin}<div class="vehicle-vin">VIN · {v.vin}</div>{/if}
      </Panel>

      <section
        class="vehicle-document-status"
        id="estado-documentos"
        tabindex="-1"
        aria-label="Documentação da viatura"
      >
        {#if !docsKnown || pendingCount === 0}
          <div class="document-summary">
            <FileText size={17} aria-hidden="true" />
            <p>
              {docsKnown
                ? 'Sem pendências documentais'
                : 'Não foi possível confirmar as pendências documentais.'}
            </p>
            {#if data.access?.editCatalog}<a href={crmPath(`/viaturas/${v.id}/editar#documentos`)}
                >Atualizar</a
              >{/if}
          </div>
        {:else}
          <Panel>
            <PanelHeader icon={Files} title="Documentos pendentes" wrapTitle>
              {#snippet actions()}
                <span class="pending-count"
                  >{pendingCount}<span class="sr-only"
                    >{pendingCount === 1 ? ' PENDENTE' : ' PENDENTES'}</span
                  ></span
                >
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
    </div>
    <section class="money-group" id="contas" aria-label="Contas da viatura" tabindex="-1">
      <!-- Profit card -->
      <ProfitCard
        hasOffer={!!activeOffer}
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

      {#key v.id}<ExpenseTable
          expenses={v.expenses}
          total={v.expensesTotal}
          vehicleStatus={v.status}
        />{/key}
    </section>
  </div>

  {#if v.sale}
    {@const saleId = v.sale.id}
    <Panel>
      <PanelHeader
        icon={Tag}
        title="Venda registada"
        meta={deliveryLabels[v.sale.deliveryStatus]}
        wrapTitle
      >
        {#snippet actions()}
          <Button variant="outline" size="sm" href={crmPath(`/vendas/${saleId}`)}>Ver venda</Button>
        {/snippet}
      </PanelHeader>
      <div class="sale-information grid grid-cols-1 md:grid-cols-3 gap-5 text-[14px]">
        <div>
          <div class="crm-field-caption mb-1">Cliente</div>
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
          <div class="crm-field-caption mb-1">Data</div>
          <time datetime={v.sale.saleDate.slice(0, 10)}>{formatDate(v.sale.saleDate)}</time>
        </div>
        <div>
          <div class="crm-field-caption mb-1">Valor</div>
          <div class="num-value text-[18px]">
            {formatEUR(v.sale.salePrice)}
          </div>
        </div>
      </div>
    </Panel>
    <SaleDocuments scope="sale" id={saleId} />
  {/if}
  {#if data.currentUser?.role === 'ADMIN'}<VehicleDeletePanel
      id={v.id}
      brand={v.brand}
      model={v.model}
      blocked={!!v.sale}
    />{/if}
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
          <div
            title="Última alteração guardada na ficha, incluindo fotografias, estado e publicação"
          >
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

{#snippet gallery()}
  {#key v.id}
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
          addPhotosHref={data.access?.editCatalog && v.status !== 'DRAFT'
            ? crmPath(`/viaturas/${v.id}/editar#fotografias`)
            : undefined}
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
  {/key}
{/snippet}
{#snippet channels()}
  <div class="publication-tools vehicle-publication-frame">
    <VehiclePublicationSummary
      embedded
      vehicle={v}
      history={data.facebookHistory ?? undefined}
      publicHref={publishedVehicleUrl(PUBLIC_WEBSITE_URL, v)}
    />
    {#if canHighlight}
      <a
        class="highlight-action"
        class:featured-vehicle-action={highlightStatus === 'live'}
        href={crmPath(`/site/destaques?viatura=${encodeURIComponent(v.id)}`)}
        aria-label={highlightLabel}
        title="Gerir destaques da página inicial do site"
      >
        <Star
          size={16}
          aria-hidden="true"
          fill={highlightStatus === 'live' ? 'currentColor' : 'none'}
        />
        <span>{highlightLabel}</span>
      </a>
    {/if}
  </div>
{/snippet}

<style>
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
  .pending-doc-body,
  .pending-document-list {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px 16px;
  }
  .pending-doc-body {
    justify-content: space-between;
    padding: 14px var(--record-pad);
  }
  .pending-document-list {
    flex: 1 1 145px;
  }
  .vehicle-document-status {
    --pending: var(--color-warning);
  }
  .vehicle-document-status :global(.panel-header) {
    background: linear-gradient(
      105deg,
      color-mix(in srgb, var(--pending) 11%, var(--color-bg-1)),
      var(--color-bg-1)
    );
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
    .vehicle-document-status :global(a) {
      min-height: 44px;
    }
  }

  .vehicle-detail {
    --record-pad: clamp(16px, 1.55vw, 24px);
    padding-block: 22px 40px;
    display: grid;
    gap: 22px;
    align-content: start;
    color: var(--color-text);
    min-width: 0;
  }
  .vehicle-stage {
    display: grid;
    grid-template-columns: minmax(0, 1.13fr) minmax(388px, 1fr);
    align-items: start;
    gap: clamp(25px, 3.8vw, 66px);
  }
  .vehicle-heading {
    display: grid;
    gap: 15px;
    align-content: start;
    min-width: 0;
  }
  .header-status,
  .spec-run,
  .vehicle-dates,
  .publication-tools,
  .channel-row,
  .highlight-action,
  .sale-ref,
  .sale-ref span,
  .next-steps a,
  .vehicle-notes,
  .shortcuts,
  .shortcuts a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .header-status {
    flex-wrap: wrap;
    gap: 6px 14px;
  }
  .header-status .present {
    margin-left: auto;
  }
  h1 {
    font: 735 clamp(31px, 2.95vw, 46px)/1.15 var(--font-display);
    letter-spacing: -0.026em;
    word-spacing: 0.027em;
    overflow-wrap: anywhere;
    max-width: 23ch;
  }
  .spec-run,
  .vehicle-dates {
    flex-wrap: wrap;
    gap: 6px 13px;
    color: var(--color-text-muted);
    font: 530 14px/1.45 var(--font-sans);
  }
  .spec-run {
    margin-top: 11px;
    font-size: 16px;
  }
  .spec-run span + span::before,
  .vehicle-dates span + span::before {
    content: '';
    display: inline-block;
    width: 3px;
    height: 3px;
    border-radius: 3px;
    background: var(--color-text-faint);
    vertical-align: middle;
    margin-right: 13px;
  }
  .stock-days {
    color: var(--color-text);
    font-weight: 655;
  }
  .vehicle-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px 10px;
  }
  .asking-price {
    display: grid;
    gap: 3px;
  }
  .asking-price span,
  .asking-price small,
  .sale-ref small {
    font: 540 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .asking-price strong {
    font: 675 clamp(28px, 2.4vw, 36px)/1.16 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.022em;
    color: var(--color-text);
  }
  .asking-price.draft-rate {
    grid-column: 1/-1;
  }
  .draft-stage {
    grid-column: 1/-1;
    display: grid;
    gap: 3px;
    color: var(--color-text);
    font: 580 14px/1.5 var(--font-sans);
  }
  .draft-stage small {
    font: 520 13px/1.38 var(--font-sans);
    color: var(--color-text-muted);
  }
  .draft-stage :global(.finish-draft) {
    margin-top: 11px;
    max-width: 380px;
  }
  .reservation-state {
    grid-column: 1/-1;
    color: var(--color-text-muted);
    font: 535 14px/1.45 var(--font-sans);
    overflow-wrap: anywhere;
  }
  .reservation-state a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .sale-actions {
    grid-column: 1/-1;
    display: grid;
    grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr);
    gap: 10px;
  }
  .vehicle-actions :global(.crm-action) {
    min-height: 46px;
    padding: 0 16px;
    font: 665 15px/1.34 var(--font-sans);
    border-radius: 26px !important;
    border: none;
    gap: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .vehicle-actions :global(.crm-action:not(.sell-vehicle-action, .finish-draft)) {
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  .vehicle-actions :global(.crm-action:not(.sell-vehicle-action, .finish-draft):hover) {
    background: var(--color-bg-3);
    color: var(--brand-text);
  }
  .vehicle-actions :global(.edit-vehicle-action) {
    place-self: end;
    min-height: 44px;
  }
  .shortcuts {
    flex-wrap: wrap;
    gap: 4px 18px;
    font: 625 14px/1.35 var(--font-sans);
  }
  .shortcuts .by-plate {
    margin-left: -4px;
  }
  .shortcuts a,
  .highlight-action {
    min-height: 44px;
    line-height: 1.35;
  }
  .shortcuts a :global(svg) {
    color: var(--color-text-muted);
  }
  .channel-row {
    flex-wrap: wrap;
  }
  .channel-row:not(:has(.publication-tools > *)) {
    display: none;
  }
  .channel-row .publication-tools {
    min-height: 0;
    border: 0;
    background: transparent;
    padding: 0;
    gap: 14px;
    flex-wrap: wrap;
  }
  .channel-row :global(.published-channels) {
    margin: 0;
    padding: 0;
  }
  .highlight-action {
    padding: 0 13px;
    font: 645 13px/1.4 var(--font-sans);
    background: var(--color-bg-1);
    border-radius: 30px;
  }
  .highlight-action :global(svg) {
    color: var(--color-text-muted);
  }
  .highlight-action.featured-vehicle-action :global(svg) {
    color: var(--color-warning);
  }
  .next-steps,
  .sale-ref {
    display: grid;
    align-content: start;
    gap: 0;
    overflow-wrap: anywhere;
  }
  .next-steps {
    font: 535 14px/1.5 var(--font-sans);
    background: var(--color-bg-1);
    border-radius: 16px;
    padding: 1px 14px;
  }
  .next-steps .vehicle-notes {
    padding: 11px 0;
    align-items: start;
    gap: 10px;
  }
  .next-steps .vehicle-notes :global(svg) {
    flex: none;
    margin-top: 3px;
    color: var(--color-text-muted);
  }
  .next-steps p {
    white-space: pre-line;
  }
  .pending {
    min-height: 44px;
    font-weight: 625;
    color: var(--color-warning);
  }
  .pending :global(svg) {
    flex: none;
  }
  .pending :global(svg:last-child) {
    margin-left: auto;
  }
  .sale-ref {
    grid-column: 1/-1;
    display: flex;
    justify-content: space-between;
    padding: 15px;
    border-radius: 17px;
    background: var(--color-bg-1);
  }
  .sale-ref strong {
    display: block;
    font: 690 17px/1.35 var(--font-display);
  }
  .sale-ref span {
    font: 630 14px/1.35 var(--font-sans);
    color: var(--brand-text);
    white-space: nowrap;
    flex: none;
  }
  .vehicle-public-status {
    font: 500 14px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .vehicle-stage
    :is(.shortcuts a, .highlight-action, .sale-ref, .pending):is(:hover, :focus-visible),
  .vehicle-stage .shortcuts a:hover :global(svg) {
    color: var(--brand-text);
  }
  .vehicle-stage :is(.shortcuts a, .highlight-action, .sale-ref, .pending):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
    border-radius: 10px;
  }
  .vehicle-media {
    position: relative;
    min-width: 0;
  }
  .vehicle-media :global(.detail-gallery) {
    position: relative;
    background: transparent;
    border: 0;
    border-radius: 22px !important;
  }
  .vehicle-media :global(.detail-gallery .public-crop) {
    aspect-ratio: 1.5;
    border-radius: 22px;
    isolation: isolate;
  }
  .vehicle-media :global(.detail-gallery > .panel-header) {
    position: absolute;
    top: 15px;
    left: 15px;
    z-index: 3;
    pointer-events: none;
    min-height: 31px;
    padding: 0 11px;
    background: #0b0c10bb;
    border: none;
    gap: 8px;
    border-radius: 25px;
    display: flex;
    align-items: center;
  }
  .vehicle-media
    :global(
      .detail-gallery
        .panel-header
        :is(.panel-icon, .panel-heading-title, .gallery-tools, .gallery-tools b)
    ) {
    color: white;
    background: none;
    border: 0;
    box-shadow: none;
    padding: 0;
    font: 610 12px/1.3 var(--font-sans);
  }
  .vehicle-media :global(.panel-icon) {
    width: 17px;
    height: 17px;
  }
  .vehicle-media :global(.panel-icon svg) {
    width: 16px;
    height: 16px;
  }
  .vehicle-media :global(.thumbnail-frame) {
    margin-top: 10px;
    border: none;
  }
  .vehicle-media :global(.gallery-placeholder) {
    border-radius: 22px;
    min-height: 196px;
    aspect-ratio: 1.9;
    background: var(--color-bg-1);
  }
  .vehicle-media :global(.detail-gallery:has(.gallery-placeholder) > .panel-header) {
    position: absolute;
    clip-path: inset(50%);
    height: 1px;
    min-height: 0;
    overflow: hidden;
  }
  .vehicle-media :global(.gallery-placeholder a) {
    font-weight: 655;
    color: var(--brand-text);
    min-height: 44px;
  }
  .vehicle-media :global(.detail-gallery .panel-header .panel-icon) {
    flex-basis: 16px;
  }
  .vehicle-media :global(.detail-gallery .panel-header > div) {
    gap: 6px;
  }
  .vehicle-media :global(.detail-gallery .panel-header .gallery-tools) {
    font-size: 13px;
  }
  .vehicle-media :global(.detail-gallery .panel-header .panel-heading-title) {
    position: absolute;
    clip-path: inset(50%);
    overflow: hidden;
    width: 1px;
    height: 1px;
  }
  .vehicle-overview {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 22px;
    align-items: start;
  }
  .vehicle-sidebar {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .vehicle-detail :global(.panel-surface) {
    border: none;
    box-shadow: none;
  }
  .vehicle-vin {
    font: 540 14px/1.45 var(--font-sans);
    padding: 12px var(--record-pad) 17px;
    overflow-wrap: anywhere;
    color: var(--color-text-muted);
  }
  .sale-information {
    padding: var(--record-pad);
    overflow-wrap: anywhere;
  }
  .vehicle-record-history,
  .vehicle-record-times,
  .vehicle-record-times > div,
  .vehicle-record-times dt {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
    font: 525 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .vehicle-record-times {
    gap: 14px 26px;
  }
  .vehicle-record-times dd {
    color: var(--color-text);
  }
  .money-group,
  #estado-documentos {
    scroll-margin: 20px;
  }
  .money-group {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  @media (max-width: 1100px) {
    .vehicle-stage {
      gap: 24px;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
    .vehicle-heading {
      gap: 11px;
    }
    .spec-run {
      font-size: 14px;
    }
    .vehicle-media :global(.detail-gallery .public-crop) {
      aspect-ratio: 1.24;
    }
    .vehicle-actions :global(.crm-action) {
      font-size: 14px;
      padding-inline: 12px;
    }
    .vehicle-dates {
      font-size: 13px;
    }
    .shortcuts {
      gap: 4px 15px;
      font-size: 13px;
    }
  }
  @media (max-width: 869px) {
    .vehicle-detail {
      padding-top: 10px;
      gap: 15px;
    }
    .vehicle-stage,
    .vehicle-overview {
      grid-template-columns: minmax(0, 1fr);
      gap: 13px;
    }
    .vehicle-media :global(.detail-gallery .public-crop) {
      aspect-ratio: 1.88;
      border-radius: 19px;
    }
    .vehicle-media :global(.detail-gallery > .panel-header) {
      top: 10px;
      left: 10px;
    }
    .vehicle-media :global(.gallery-placeholder) {
      min-height: 127px;
      aspect-ratio: 2.72;
      gap: 6px;
      padding: 13px;
    }
    .header-status {
      gap: 4px 9px;
    }
    .vehicle-heading {
      gap: 10px;
    }
    h1 {
      font-size: clamp(22px, 6.32vw, 32px);
      max-width: 25ch;
    }
    .vehicle-title .spec-run {
      margin-top: 6px;
      gap: 4px 9px;
    }
    .spec-run span + span::before {
      margin-right: 9px;
    }
    .asking-price strong {
      font-size: clamp(23px, 6.6vw, 29px);
    }
    .vehicle-actions {
      gap: 11px 8px;
    }
    .vehicle-actions :global(.crm-action) {
      padding: 0 12px;
      font-size: 14px;
    }
    .sale-actions {
      gap: 9px;
    }
    .shortcuts {
      gap: 0 17px;
      font-size: 13px;
    }
    .shortcuts .by-plate {
      display: none;
    }
    .shortcuts a {
      gap: 5px;
    }
    .vehicle-dates {
      font-size: 13px;
      gap: 4px 8px;
    }
    .vehicle-dates span + span::before {
      margin-right: 8px;
    }
    .vehicle-record-history {
      padding-bottom: 10px;
    }
    .money-group,
    #estado-documentos {
      scroll-margin: 70px;
    }
  }
  @media (max-width: 385px) {
    .header-status {
      gap: 5px 8px;
    }
    .channel-row .publication-tools {
      gap: 6px;
    }
    .channel-row .highlight-action,
    .channel-row :global(.site-link) {
      padding-inline: 9px;
      gap: 6px;
    }
    .header-status :global(.status-line) {
      font-size: 12px;
      gap: 5px;
    }
    .header-status :global(.one) {
      padding-inline: 9px;
      font-size: 12px;
      gap: 4px;
    }
    .header-status :global(.one svg) {
      display: none;
    }
    .vehicle-actions :global(.crm-action) {
      font-size: 13px;
      padding: 0 9px;
      gap: 5px;
    }
    .vehicle-actions :global(.reserve-vehicle-action svg) {
      display: none;
    }
    .vehicle-actions :global(.edit-vehicle-action) {
      padding: 0 13px;
    }
    .shortcuts {
      gap: 0 12px;
    }
    .shortcuts a {
      min-width: 50px;
    }
    .shortcuts a :global(svg) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-stage :global(:is(a, button)) {
      transition:
        background 0.18s ease,
        color 0.18s ease;
    }
    .vehicle-stage :global(:is(a, button)) :global(svg) {
      transition: transform 0.19s var(--ease-brand);
    }
    .vehicle-stage :global(:is(a, button)):global([data-crm-press]) :global(svg) {
      transform: scale(0.84);
    }
    .vehicle-stage .sale-ref:hover :global(svg),
    .vehicle-actions :global(.sell-vehicle-action:hover svg) {
      transform: translate(1px, -1px);
    }
  }
</style>
