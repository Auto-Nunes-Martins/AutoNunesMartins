<script lang="ts">
  import {
    ArrowRight,
    ChevronDown,
    Mail,
    Pencil,
    Phone,
    Undo2,
    FileCheck2,
    ChevronRight,
  } from 'lucide-svelte';
  import { page } from '$app/state';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import SaleRibbon from './SaleRibbon.svelte';
  import { saleBalance } from '$lib/components/sale/saleBalance';
  import { crmPath } from '$lib/paths';
  import { formatDate, formatKm } from '$lib/utils/format';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import SaleVehiclePhoto from '$lib/components/sale/SaleVehiclePhoto.svelte';
  import SaleDocuments from '$lib/components/vehicle/SaleDocuments.svelte';
  import SaleReceipts from '$lib/components/sale/SaleReceipts.svelte';
  import SaleInvoice from '$lib/components/sale/SaleInvoice.svelte';
  import SaleOriginEditor from '$lib/components/sale/SaleOriginEditor.svelte';
  import CancellationPanel from '$lib/components/sale/CancellationPanel.svelte';
  import SaleFollowUp from './SaleFollowUp.svelte';
  import SaleOutcome from './SaleOutcome.svelte';
  import SaleHistory from './SaleHistory.svelte';
  import type { PageData, ActionData } from './$types';

  let { data, form }: { data: PageData; form?: ActionData } = $props();
  const sale = $derived(data.sale);
  const car = $derived(sale.vehicle);
  const buyer = $derived(sale.customer);
  const trade = $derived(sale.tradeIn);
  const mayEditCar = $derived(data.access?.editCatalog !== false);
  let projection = $state<number | null | 'check'>(null);
  function showProjection(value: number | null | 'check') {
    projection = value;
  }
  let resolutionOpen = $state(false);
  const fuels: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };

  let expanded = $state(false);
  const tabs = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'documentos', label: 'Documentos' },
    { id: 'resultado', label: 'Resultado' },
    { id: 'historico', label: 'Histórico' },
  ] as const;
  type Tab = (typeof tabs)[number]['id'];
  const current = $derived.by(() => {
    if (page.url.hash === '#historico-do-negocio') return 'historico';
    if (
      page.url.hash === '#documentos' ||
      page.url.hash === '#recebimentos' ||
      page.url.hash === '#entrega'
    )
      return 'resumo';
    if (page.url.hash === '#ficheiros') return 'documentos';
    const name = page.url.searchParams.get('secao');
    return (
      tabs.find((tab) => tab.id === name)?.id ??
      (page.url.searchParams.has('activityPage') ? 'historico' : 'resumo')
    );
  });
  const incompleteTax = $derived(
    sale.expensesVatUnknown || (Number(sale.commission ?? 0) !== 0 && sale.commissionGross == null),
  );
  const balance = $derived(saleBalance(sale));
  function route(id: Tab) {
    const params = new URLSearchParams(page.url.searchParams);
    if (id === 'resumo') params.delete('secao');
    else params.set('secao', id);
    if (id !== 'historico') params.delete('activityPage');
    return page.url.pathname + (params.size ? '?' + params : '');
  }
</script>

<svelte:head><title>Venda · {car.brand} {car.model}</title></svelte:head>

{#key JSON.stringify([sale.id, page.data.currentUser?.id ?? page.data.clerkUserId])}
  <article class="sale-record" aria-labelledby="sale-car">
    {#if sale.cancelledAt}
      <section class="void" aria-label="Venda anulada">
        <h2>Venda anulada a {formatDate(sale.cancelledAt)}</h2>
        {#if sale.cancellationReason}<p>{sale.cancellationReason}</p>{/if}
        <p>Os valores apresentados referem-se à venda original.</p>
      </section>
    {/if}

    <header class="hero" class:with-photo={!!data.coverPhoto}>
      {#if data.coverPhoto}
        <div class="cover">
          <SaleVehiclePhoto
            cover={data.coverPhoto}
            targetWidth={560}
            brand={car.brand}
            model={car.model}
            year={car.year}
          />
        </div>
      {/if}
      <div class="car">
        <div class="byline">
          <span
            >Venda de <time datetime={sale.saleDate.slice(0, 10)}>{formatDate(sale.saleDate)}</time
            ></span
          >
          {#if mayEditCar}
            <a
              href={crmPath('/viaturas/' + car.id + '/editar')}
              aria-label="Editar viatura e preços"
              title="Editar viatura e preços"
            >
              <Pencil size={16} aria-hidden="true" /><span>Editar viatura</span>
            </a>
          {/if}
        </div>
        <h1 id="sale-car">
          <a href={crmPath('/viaturas/' + car.id)} title="Ver viatura">
            <span
              >{car.brand}
              {#each car.model.split(' ') as word, i}{#if i}{' '}{/if}<span class="piece"
                  >{word}</span
                >{/each}</span
            >
            <ArrowRight size={19} aria-hidden="true" />
          </a>
        </h1>
        <div class="spec">
          {#if car.licensePlate}<VehiclePlate plate={car.licensePlate} />{/if}
          <span class="specs"
            >{#each [car.year, fuels[car.fuel] ?? car.fuel, car.mileage != null ? formatKm(car.mileage) : null].filter(Boolean) as item}
              <span>{item}</span>
            {/each}</span
          >
        </div>
      </div>
      <section aria-label="Comprador" class="buyer">
        <a class="buyer-link" href={crmPath('/clientes/' + buyer.id)} title="Ver cliente">
          <Portrait name={buyer.name} size={40} priority />
          <b>{buyer.name}</b>
          <ArrowRight size={17} aria-hidden="true" />
        </a>
        {#if buyer.phone || buyer.email}
          <div class="contacts">
            {#if buyer.phone}
              <a
                href={'tel:' + buyer.phone.replace(/[^\d+]/g, '')}
                aria-label={'Ligar ' + buyer.phone}
                title={buyer.phone}
              >
                <Phone size={17} aria-hidden="true" /><span>{buyer.phone}</span>
              </a>
            {/if}
            {#if buyer.email}
              <a
                href={'mailto:' + buyer.email}
                aria-label={'Enviar email para ' + buyer.email}
                title={buyer.email}
              >
                <Mail size={18} aria-hidden="true" /><span>{buyer.email}</span>
              </a>
            {/if}
          </div>
        {/if}
      </section>
    </header>
    <SaleRibbon {sale} {balance} projection={current === 'resumo' ? projection : null} />

    <nav
      class="tabs crm-switch"
      aria-label="Secções da venda"
      use:selectionTrack
      data-sveltekit-noscroll
      data-sveltekit-keepfocus
    >
      {#each tabs as tab}
        <a
          class:history-link={tab.id === 'historico'}
          aria-current={current === tab.id ? 'page' : undefined}
          href={route(tab.id)}>{tab.label}</a
        >
      {/each}
    </nav>

    <div class="section" hidden={current !== 'resumo'}>
      <div class="overview" class:cancelled={!!sale.cancelledAt} style="reading-flow: grid-rows">
        <SaleReceipts
          actor={page.data.currentUser?.id ?? page.data.clerkUserId ?? ''}
          {sale}
          {balance}
          onpreview={showProjection}
          documentsHref={route('documentos') + '#ficheiros'}
        >
          {#snippet tradeDetails()}
            {#if trade}
              <section class="trade" aria-label="Detalhes da retoma">
                <div class="trade-head">
                  <h3>{trade.brand} {trade.model}</h3>
                  <span>{trade.disposition === 'STOCK' ? 'Entrada em stock' : 'Para abate'}</span>
                </div>
                <p>
                  {[
                    trade.licensePlate,
                    trade.year,
                    fuels[trade.fuel] ?? trade.fuel,
                    formatKm(trade.mileage),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {#if trade.vin}<p>VIN <span class="vin">{trade.vin}</span></p>{/if}
                <p>
                  {sale.cancelledAt
                    ? 'Valor histórico atribuído nesta venda.'
                    : trade.disposition === 'STOCK'
                      ? 'O valor da retoma é o preço de compra em stock.'
                      : 'O custo da aquisição não afeta esta venda.'}
                </p>
                {#if trade.notes}<p class="notes">{trade.notes}</p>{/if}
                {#if trade.disposition === 'STOCK' && trade.resultingVehicleId}
                  <a href={crmPath('/viaturas/' + trade.resultingVehicleId)}
                    >Ver viatura no stock <ArrowRight size={15} aria-hidden="true" /></a
                  >
                {/if}
              </section>
            {/if}
          {/snippet}
        </SaleReceipts>
        <aside aria-label="Seguimento e dados do negócio">
          {#if !sale.cancelledAt}
            <div class="follow">
              <SaleFollowUp {sale} {form} {mayEditCar} />
              <a class="invoice-link" href={route('documentos') + '#ficheiros'}>
                <FileCheck2 size={19} aria-hidden="true" />
                <span
                  >{sale.invoice?.officialNumber
                    ? 'Fatura associada'
                    : sale.invoice?.status === 'VERIFY'
                      ? 'Emissão a confirmar'
                      : 'Sem fatura associada'}</span
                >
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            </div>
          {/if}
          <div class="extra">
            <button
              type="button"
              class="more"
              aria-controls="sale-information"
              aria-expanded={expanded}
              onclick={() => (expanded = !expanded)}
            >
              Dados do negócio <ChevronDown size={17} aria-hidden="true" />
            </button>
            <div id="sale-information" inert={!expanded}>
              <div>
                <dl>
                  <div>
                    <dt>Viatura</dt>
                    <dd>
                      {[
                        car.year,
                        fuels[car.fuel] ?? car.fuel,
                        car.mileage != null ? formatKm(car.mileage) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  </div>
                  <div>
                    <dt>Comprador</dt>
                    <dd>{sale.buyerType === 'COMERCIANTE' ? 'Comerciante' : 'Particular'}</dd>
                  </div>
                  {#if buyer.nif}<div>
                      <dt>NIF</dt>
                      <dd>{buyer.nif}</dd>
                    </div>{/if}
                  {#if car.vin}<div>
                      <dt>VIN</dt>
                      <dd class="vin">{car.vin}</dd>
                    </div>{/if}
                </dl>
                <SaleOriginEditor {sale} error={form?.attributionError} />
              </div>
            </div>
            {#if incompleteTax || Number(sale.realProfit) < 0}
              <a class="caution" href={route('resultado') + '#resultado'}>
                <span
                  >{[
                    incompleteTax ? 'Faltam dados de IVA' : '',
                    Number(sale.realProfit) < 0 ? 'Resultado estimado negativo' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}</span
                ><ChevronRight size={17} aria-hidden="true" />
              </a>
            {/if}
          </div>
        </aside>
      </div>
    </div>
    <div class="section" hidden={current !== 'documentos'}>
      <section class="files" aria-label="Fatura e documentação">
        <div class="billing"><SaleInvoice {sale} /></div>
        <div class="attachments"><SaleDocuments scope="sale" id={sale.id} besideInvoice /></div>
      </section>
    </div>
    <div class="section" id="resultado" tabindex="-1" hidden={current !== 'resultado'}>
      <SaleOutcome {sale} {form} />
    </div>
    <div class="section" hidden={current !== 'historico'}>
      <SaleHistory {sale} timeline={data.timeline} />
    </div>
    <div class="record-actions">
      <button
        type="button"
        class="correct"
        aria-haspopup="dialog"
        onclick={(event) => {
          // WebKit does not always focus a button activated by pointer before showModal().
          event.currentTarget.focus({ preventScroll: true });
          resolutionOpen = true;
        }}
      >
        <Undo2 size={15} aria-hidden="true" />Anular ou corrigir
      </button>
    </div>
    <CancellationPanel
      bind:open={resolutionOpen}
      {sale}
      context={data.resolutionContext}
      form={form && 'cancellation' in form ? form : null}
    />
  </article>
{/key}

<style>
  .sale-record {
    --rule: 1px solid var(--color-border);
    --muted: var(--color-text-muted);
    --ease: var(--ease-brand);
    --gutter: clamp(16px, 2.4vw, 36px);
    --pad: clamp(16px, 1.55vw, 24px);
    width: min(100%, 1260px);
    margin-inline: auto;
    min-width: 0;
    padding: 16px 0 42px;
    color: var(--color-text);
    font: 500 14px/1.5 var(--font-sans);
    font-variant-numeric: tabular-nums;
    container: sale / inline-size;
    overflow-wrap: anywhere;
  }
  .sale-record :global(:is(#recebimentos, #documentos, #historico-do-negocio, #entrega)),
  .sale-record :global(#ficheiros),
  #resultado {
    scroll-margin-top: calc(var(--sale-ribbon, 61px) + 14px);
  }
  .sale-record :global(:is(button, a, input, select, textarea):focus) {
    scroll-margin-block: calc(var(--sale-ribbon, 61px) + 18px) 25px;
  }
  /* Keep the full customer and vehicle in view when both payment actions fit below them. */
  @media (min-width: 1024px) and (min-height: 800px) {
    .sale-record :global(#recebimentos) {
      scroll-margin-top: min(380px, calc(100dvh - 500px));
    }
  }
  .sale-record :global(button),
  .sale-record a {
    -webkit-tap-highlight-color: transparent;
  }
  .sale-record :global(:where(h2)) {
    font: 700 21px/1.23 var(--font-display);
    letter-spacing: -0.02em;
  }
  .void {
    border-radius: 16px;
    padding: 18px;
    background: var(--color-bg-1);
    margin-bottom: 20px;
  }
  .void h2 {
    color: var(--color-danger);
  }
  .void p {
    margin-top: 5px;
  }
  .hero {
    display: grid;
    align-items: center;
    gap: 12px clamp(18px, 2cqi, 30px);
    grid-template-columns: 1fr minmax(270px, 0.68fr);
  }
  .hero.with-photo {
    grid-template-columns: clamp(190px, 23cqi, 288px) minmax(0, 1.3fr) minmax(245px, 0.86fr);
  }
  .cover {
    position: relative;
    isolation: isolate;
    width: 100%;
    height: 100%;
    min-height: 145px;
    border-radius: 22px;
    overflow: hidden;
    background: var(--color-bg-1);
  }
  .car {
    min-width: 0;
    padding-block: 4px 10px;
  }
  .byline,
  .byline a,
  .spec,
  .specs,
  .specs span,
  h1 a,
  .contacts,
  .contacts a,
  .buyer-link,
  .trade-head,
  .trade a,
  .correct,
  .invoice-link,
  .more,
  .caution {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .byline {
    min-height: 44px;
    justify-content: space-between;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }
  .byline a {
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
    font-weight: 620;
    border-radius: 28px;
  }
  h1 a {
    justify-content: space-between;
    min-height: 44px;
  }
  h1 {
    font: 730 clamp(23px, 2.52cqi, 33px)/1.16 var(--font-display);
    letter-spacing: -0.027em;
  }
  h1 a > span {
    text-wrap: balance;
  }
  .piece {
    display: inline-block;
    max-width: 100%;
  }
  h1 a :global(svg),
  .buyer-link :global(svg) {
    color: var(--muted);
    flex: none;
  }
  .spec {
    flex-wrap: wrap;
    gap: 7px 12px;
    color: var(--muted);
    font-size: 13px;
    margin-top: 12px;
  }
  .specs {
    flex-wrap: wrap;
    gap: 3px 12px;
  }
  .specs span {
    white-space: nowrap;
  }
  .buyer {
    border-left: var(--rule);
    padding: 4px 0 4px var(--gutter);
    min-width: 0;
  }
  .buyer-link {
    gap: 10px;
    font-size: clamp(17px, 1.5cqi, 21px);
    line-height: 1.26;
    min-height: 44px;
  }
  .buyer-link b {
    font-weight: 690;
  }
  .contacts {
    flex-wrap: wrap;
    gap: 0 12px;
    margin-top: 6px;
  }
  .contacts a {
    padding-right: 4px;
    min-height: 40px;
    color: var(--muted);
  }
  .contacts :global(svg) {
    flex: none;
  }
  .tabs {
    margin-block: 20px 24px;
    gap: 6px;
  }
  .tabs > a {
    min-height: 44px;
    padding-inline: 20px;
  }
  .section {
    min-width: 0;
  }
  .overview {
    display: grid;
    align-items: start;
    grid-template-columns: minmax(0, 1.14fr) minmax(0, 0.92fr);
    gap: 0 var(--gutter);
  }
  .overview :global(.ledger) {
    grid-area: 1/1;
  }
  aside {
    grid-area: 1/2;
    min-width: 0;
  }
  .follow {
    background: var(--color-bg-1);
    padding: var(--pad) var(--pad) 6px;
    border-radius: 22px;
  }
  .invoice-link,
  .more,
  .caution {
    min-height: 50px;
    font-weight: 620;
    font-size: 14px;
  }
  .invoice-link {
    border-top: var(--rule);
    gap: 10px;
    justify-content: start;
  }
  .invoice-link :global(svg:last-child),
  .caution :global(svg) {
    margin-left: auto;
    flex: none;
    color: var(--muted);
  }
  .more {
    width: 100%;
    justify-content: space-between;
    cursor: pointer;
    margin-top: 5px;
    font-weight: 670;
    font-size: 16px;
  }
  .more[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  #sale-information {
    display: grid;
    grid-template-rows: 1fr;
  }
  #sale-information[inert] {
    grid-template-rows: 0fr;
    visibility: hidden;
  }
  #sale-information > div {
    overflow: hidden;
  }
  #sale-information dl {
    margin-bottom: 10px;
  }
  dl > div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding-block: 8px;
    border-block-start: var(--rule);
  }
  dt {
    color: var(--muted);
  }
  dd {
    text-align: right;
    font-weight: 600;
  }
  .vin {
    letter-spacing: 0.03em;
  }
  .caution {
    color: var(--color-warning);
    border-top: var(--rule);
  }
  .trade {
    padding: 16px 18px;
    margin-block: 8px 14px;
    border-radius: 18px;
    background: var(--color-bg-1);
  }
  .trade-head {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .trade-head h3 {
    font: 690 18px/1.25 var(--font-display);
  }
  .trade p,
  .trade-head > span {
    font-size: 13px;
    color: var(--muted);
    margin-top: 4px;
  }
  .trade .notes {
    white-space: pre-wrap;
    color: var(--color-text);
  }
  .trade a {
    color: var(--brand-text);
    font-weight: 630;
    min-height: 44px;
  }
  .files {
    display: grid;
    grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.1fr);
    gap: var(--gutter);
    align-items: start;
  }
  .billing,
  .attachments {
    min-width: 0;
  }
  .record-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 30px;
  }
  .correct {
    font-size: 13px;
    min-height: 44px;
    cursor: pointer;
    color: var(--muted);
  }
  .sale-record
    :is(.buyer-link, .contacts a, .byline a, h1 a, .invoice-link, .more, .correct):global(
      [data-crm-press]
    ) {
    color: var(--brand-text);
  }
  @media (hover: hover) and (pointer: fine) {
    :is(.contacts a, .byline a, .invoice-link, .more, .buyer-link, h1 a):hover {
      color: var(--brand-text);
    }
    .trade a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .correct:hover {
      color: var(--color-danger);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    #sale-information {
      transition:
        grid-template-rows 0.24s var(--ease),
        visibility 0.24s ease;
    }
    .more :global(svg),
    .invoice-link :global(svg),
    h1 a :global(svg),
    .buyer-link :global(svg) {
      transition: transform 0.19s var(--ease);
    }
    a,
    .more,
    .correct {
      transition: color 0.18s ease;
    }
  }
  @media (max-width: 767px) {
    .sale-record {
      padding: 8px 0 18px;
      --gutter: 18px;
    }
    .sale-record :global(:is(#recebimentos, #documentos, #historico-do-negocio, #entrega)),
    .sale-record :global(#ficheiros),
    #resultado {
      scroll-margin-top: calc(var(--sale-ribbon, 61px) + 78px);
    }
    .sale-record :global(:is(button, a, input, select, textarea):focus) {
      scroll-margin-block: calc(var(--sale-ribbon, 61px) + 78px) var(--dock-clearance);
    }
    .sale-record :global(form) {
      scroll-margin-top: calc(var(--sale-ribbon, 61px) + 78px);
    }
    .sale-record:has(:global(.ribbon.keyboard)) {
      padding-bottom: max(55dvh, 310px);
    }
  }
  @container sale (max-width:850px) {
    .hero {
      grid-template-columns: 1fr;
      gap: 10px 15px;
    }
    .hero.with-photo {
      grid-template-columns: clamp(97px, 30cqi, 185px) minmax(0, 1fr);
    }
    .cover {
      min-height: 110px;
      border-radius: 18px;
    }
    .car {
      padding: 0 0 6px;
    }
    .byline {
      margin-block: -8px -2px;
      gap: 2px;
    }
    .byline a {
      margin-right: -8px;
    }
    .buyer {
      grid-column: 1/-1;
      display: flex;
      align-items: center;
      gap: 6px 12px;
      justify-content: space-between;
      padding: 0;
      border-left: 0;
    }
    .buyer-link {
      font-size: 17px;
    }
    .contacts {
      margin: 0;
      gap: 6px;
      flex-wrap: nowrap;
    }
    .contacts a {
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      justify-content: center;
      border-radius: 50px;
      background: var(--color-bg-1);
      color: var(--color-text);
    }
    .contacts a span {
      display: none;
    }
    .spec {
      margin-top: 7px;
    }
    .tabs {
      margin-block: 14px 18px;
      justify-content: space-between;
      gap: 0;
    }
    .tabs > a {
      padding-inline: clamp(4px, 2.1cqi, 15px);
      font-size: clamp(12px, 3.8cqi, 14px);
    }
    .overview,
    .files {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    aside {
      display: contents;
    }

    .overview :global(.ledger) {
      grid-area: 2/1;
    }
    .follow {
      display: contents;
    }
    .follow :global(.follow-up) {
      grid-area: 1/1;
    }
    .cancelled :global(.ledger) {
      grid-area: 1/1;
    }
    .invoice-link,
    .more,
    .caution {
      margin: 0;
      min-height: 44px;
    }
    .extra {
      margin-top: -11px;
    }
    .record-actions {
      justify-content: flex-start;
      margin-top: 16px;
    }
  }
  @container sale (max-width:549px) {
    .byline a span,
    .specs {
      display: none;
    }
    h1 {
      font-size: clamp(18px, 5.55cqi, 23px);
    }
    h1 a {
      gap: 6px;
      justify-content: flex-start;
    }
    h1 a :global(svg) {
      width: 16px;
    }
    .byline {
      font-size: 12px;
    }
  }
  @container sale (max-width:347px) {
    .hero {
      gap: 6px 11px;
    }
    .tabs {
      margin-block: 8px;
    }
    .overview {
      gap: 10px;
    }
    .cover {
      min-height: 96px;
    }
    .byline {
      margin-block: -10px -8px;
    }
    .car {
      padding-bottom: 2px;
    }
    .spec {
      margin-top: 5px;
    }
    .hero.with-photo {
      grid-template-columns: clamp(78px, 27cqi, 95px) minmax(0, 1fr);
    }
    .tabs {
      margin-inline: -6px;
    }
    .tabs > a {
      padding-inline: 5px;
      font-size: 12px;
    }
    .contacts {
      gap: 4px;
    }
    .buyer-link {
      gap: 7px;
      font-size: 16px;
    }
  }
</style>
