<script lang="ts">
  import {
    ArrowUpRight,
    ChevronDown,
    Mail,
    Pencil,
    Phone,
    Undo2,
    FileCheck2,
    ChevronRight,
  } from 'lucide-svelte';
  import { page } from '$app/state';
  import { saleBalance } from '$lib/components/sale/saleBalance';
  import { crmPath } from '$lib/paths';
  import { formatDate, formatEUR, formatKm } from '$lib/utils/format';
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
    if (page.url.hash === '#documentos' || page.url.hash === '#recebimentos') return 'resumo';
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

{#key sale.id}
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
            targetWidth={960}
            brand={car.brand}
            model={car.model}
            year={car.year}
          />
        </div>
      {/if}
      <div class="hero-body">
        <div class="byline">
          <span
            >Venda de <time datetime={sale.saleDate.slice(0, 10)}>{formatDate(sale.saleDate)}</time
            ></span
          >
          {#if mayEditCar}
            <a
              href={crmPath('/viaturas/' + car.id + '/editar')}
              aria-label="Editar viatura e preços"
            >
              <Pencil size={15} aria-hidden="true" /><span
                >Editar viatura<span class="tail">{' '}e preços</span></span
              >
            </a>
          {/if}
        </div>
        <div class="car">
          <h1 id="sale-car">
            <a href={crmPath('/viaturas/' + car.id)} title="Ver viatura"
              ><span>{car.brand} {car.model}</span><ArrowUpRight size={20} aria-hidden="true" /></a
            >
          </h1>
          <div class="spec">
            {#if car.licensePlate}<VehiclePlate plate={car.licensePlate} />{/if}
            <span
              >{[car.year, fuels[car.fuel] ?? car.fuel, formatKm(car.mileage)]
                .filter(Boolean)
                .join(' · ')}</span
            >
          </div>
        </div>
        <div class="transaction">
          <section aria-label="Comprador" class="buyer">
            <span class="caption">Comprador</span>
            <a class="buyer-link" href={crmPath('/clientes/' + buyer.id)} title="Ver cliente"
              ><span>{buyer.name}</span><ArrowUpRight size={16} aria-hidden="true" /></a
            >
            {#if buyer.phone || buyer.email}
              <div class="contacts">
                {#if buyer.phone}<a href={'tel:' + buyer.phone.replace(/[^\d+]/g, '')}
                    ><Phone size={14} aria-hidden="true" />{buyer.phone}</a
                  >{/if}
                {#if buyer.email}<a href={'mailto:' + buyer.email} title={buyer.email}
                    ><Mail size={15} aria-hidden="true" /><span>{buyer.email}</span></a
                  >{/if}
              </div>
            {/if}
          </section>
          <div class="amounts">
            <div class="price" class:long={formatEUR(sale.salePrice).length > 12}>
              <span class="caption">Preço de venda</span>
              <strong>{formatEUR(sale.salePrice)}</strong>
            </div>
            {#if !sale.cancelledAt}
              <a
                class="balance-link"
                href={route('resumo') + '#recebimentos'}
                title="Ver recebimentos"
              >
                <span class="caption"
                  >{sale.receiptsReviewed && balance.remaining === 0 ? 'Saldo' : balance.title}
                  <ChevronDown size={14} aria-hidden="true" /></span
                >
                <b
                  >{sale.receiptsReviewed
                    ? balance.remaining === 0
                      ? 'Liquidado'
                      : formatEUR(Math.abs(balance.remaining) / 100)
                    : 'Rever registos'}</b
                >
              </a>
            {/if}
          </div>
        </div>
      </div>
    </header>

    <nav
      class="tabs"
      aria-label="Secções da venda"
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
        <SaleReceipts {sale} {balance}>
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
                    >Ver viatura no stock <ArrowUpRight size={15} aria-hidden="true" /></a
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
        </aside>
      </div>
    </div>
    <div class="section" hidden={current !== 'documentos'}>
      <section id="ficheiros" tabindex="-1" aria-label="Fatura e documentação">
        <div class="billing"><SaleInvoice {sale} /></div>
        <div class="attachments"><SaleDocuments scope="sale" id={sale.id} /></div>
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
    --ease: cubic-bezier(0.2, 0.7, 0.24, 1);
    --gutter: clamp(16px, 1.55vw, 26px);
    --pad: clamp(16px, 1.55vw, 24px);
    width: 100%;
    max-width: 1376px;
    min-width: 0;
    margin-inline: auto;
    padding: 24px 0 calc(64px + env(safe-area-inset-bottom));
    color: var(--color-text);
    font: 450 14px/1.5 var(--font-sans);
    font-variant-numeric: tabular-nums;
    container: sale / inline-size;
    overflow-wrap: anywhere;
  }
  @media (min-width: 768px) {
    .sale-record {
      width: min(1376px, 100% - 60px);
      margin-left: max(0px, min(100% - 1436px, (100% - 1376px)/2));
    }
  }
  .sale-record :global(h2) {
    font: 700 21px/1.2 var(--font-display);
    letter-spacing: -0.015em;
  }
  .sale-record :global(:is(#recebimentos, #documentos, #historico-do-negocio)),
  #ficheiros {
    scroll-margin-top: 114px;
  }
  .sale-record :global(button),
  .sale-record a {
    -webkit-tap-highlight-color: transparent;
  }

  .hero {
    display: grid;
    align-items: center;
    gap: clamp(22px, 3cqi, 46px);
  }
  .hero.with-photo {
    grid-template-columns: 39% minmax(0, 1fr);
  }
  .cover {
    position: relative;
    isolation: isolate;
    width: 100%;
    aspect-ratio: 1.55;
    border-radius: calc(var(--radius-card) + 3px);
    overflow: hidden;
    background: var(--color-bg-1);
  }
  .byline,
  .byline a,
  .spec,
  .transaction,
  .contacts,
  .contacts a,
  h1 a,
  .buyer-link,
  .trade-head,
  .trade a,
  .correct,
  .invoice-link,
  .more,
  .caution,
  dl > div {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .byline,
  .transaction,
  .more,
  dl > div {
    justify-content: space-between;
  }
  .byline,
  .spec,
  .contacts,
  .trade-head,
  dl > div {
    flex-wrap: wrap;
  }
  .byline,
  .spec,
  .byline a,
  .contacts a,
  .caption,
  .correct,
  .trade,
  dt {
    font-size: 14px;
    color: var(--muted);
  }
  .byline {
    font-weight: 525;
    margin-block: -7px 12px;
    gap: 0 12px;
  }
  .byline a,
  .contacts a,
  .trade a {
    min-height: 38px;
    text-underline-offset: 4px;
    font-weight: 550;
    max-width: 100%;
  }
  h1 {
    font: 770 clamp(32px, 3.8cqi, 52px)/1.05 var(--font-display);
    letter-spacing: -0.032em;
  }
  h1 a,
  .buyer-link {
    width: fit-content;
    max-width: 100%;
  }
  .hero :global(svg),
  .trade :global(svg),
  aside :global(svg) {
    flex: none;
  }
  .hero-body,
  .hero a span,
  .buyer,
  .contacts,
  .overview > *,
  #ficheiros > * {
    min-width: 0;
  }
  h1 :global(svg),
  .buyer-link :global(svg) {
    color: var(--muted);
  }
  .spec {
    margin-top: 14px;
    gap: 8px 16px;
  }
  .spec :global(.plate) {
    font-size: 16px;
  }
  .transaction {
    margin-top: clamp(20px, 2.4cqi, 34px);
    padding-top: clamp(16px, 1.8cqi, 26px);
    border-top: var(--rule);
    gap: 10px 24px;
    align-items: flex-start;
  }
  .buyer-link {
    font: 660 clamp(18px, 2.1cqi, 26px)/1.22 var(--font-display);
    margin-top: 4px;
  }
  .contacts {
    gap: 0 18px;
    margin-block: 4px -8px;
  }
  .contacts a {
    font-size: 14px;
    min-height: 32px;
  }
  .amounts {
    flex: none;
    max-width: 100%;
  }
  .price {
    text-align: right;
  }
  .balance-link {
    display: none;
  }
  #resultado {
    scroll-margin-top: 114px;
  }
  #sale-information {
    display: grid;
    grid-template-rows: 1fr;
  }
  #sale-information[inert] {
    grid-template-rows: 0fr;
  }
  #sale-information > div {
    min-height: 0;
    overflow: clip;
    overflow-clip-margin: 4px;
  }
  #sale-information[inert] > div {
    overflow-clip-margin: 0;
  }
  .price strong {
    display: block;
    font: 725 clamp(28px, 3.2cqi, 42px)/1.12 var(--font-display);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    white-space: nowrap;
    margin-top: 4px;
  }
  .price.long strong {
    font-size: clamp(23px, 2.6cqi, 34px);
  }
  .tabs {
    display: flex;
    align-items: stretch;
    gap: clamp(28px, 3.2cqi, 44px);
    margin-top: clamp(18px, 2cqi, 30px);
    border-bottom: var(--rule);
  }
  .tabs a {
    display: flex;
    align-items: center;
    min-height: 54px;
    font: 600 16px/1.35 var(--font-sans);
    position: relative;
    color: var(--muted);
    letter-spacing: -0.01em;
  }
  .tabs a[aria-current] {
    color: var(--color-text);
  }
  .tabs a::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px;
    height: 2px;
    background: var(--color-red);
    transform: scaleX(0);
  }
  .tabs a[aria-current]::after {
    transform: scaleX(1);
  }
  .section:not([hidden]) {
    padding-top: clamp(22px, 2.4cqi, 32px);
  }
  .overview,
  #ficheiros {
    display: grid;
    align-items: start;
    gap: clamp(24px, 3.3cqi, 50px);
    grid-template-columns: minmax(0, 1.6fr) minmax(320px, 1fr);
  }
  .follow,
  .billing {
    padding: clamp(18px, 2.1cqi, 30px);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .follow :global(.follow-up > h2) {
    display: flex;
    align-items: center;
    min-height: 38px;
  }
  .invoice-link,
  .more,
  .caution {
    width: 100%;
    min-height: 48px;
    gap: 11px;
    text-align: left;
    font: 575 15px/1.45 var(--font-sans);
  }
  .invoice-link {
    border-top: var(--rule);
    padding-top: 12px;
    margin: 12px 0 -6px;
  }
  .invoice-link :global(svg) {
    color: var(--muted);
  }
  .invoice-link :global(svg:last-child),
  .caution :global(svg) {
    margin-left: auto;
  }
  .more {
    padding: 0 2px;
    margin-top: 12px;
  }
  .more :global(svg) {
    color: var(--muted);
  }
  .more[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .caution {
    color: var(--color-warning);
  }
  dl {
    padding: 4px 0 14px;
    display: grid;
    gap: 10px;
  }
  dd {
    margin: 0;
    text-align: right;
    font-size: 15px;
    font-weight: 575;
  }
  .vin {
    font: 500 14px/1.35 var(--font-mono);
  }
  #ficheiros {
    grid-template-columns: minmax(300px, 1fr) minmax(0, 1.6fr);
  }
  #ficheiros :global(h2) {
    display: flex;
    align-items: center;
    min-height: 42px;
  }
  .billing :global(.invoice .row) {
    gap: 16px;
  }
  .billing :global(.invoice small) {
    font-size: 14px;
  }
  .billing :global(.invoice .crm-action) {
    min-height: 42px;
  }
  .attachments :global(.documents.saved) {
    border: 0;
    background: transparent;
    padding: 0;
    border-radius: 0;
  }
  .attachments :global(.archive-head) {
    padding: 0;
  }
  .attachments :global(.archive) {
    padding: 0;
    margin-top: 8px;
  }
  .trade {
    padding-block: 14px;
    border-top: var(--rule);
  }
  .trade-head {
    justify-content: space-between;
    margin-bottom: 4px;
  }
  .trade-head h3 {
    font: 625 16px/1.35 var(--font-sans);
    color: var(--color-text);
  }
  .trade p + p {
    margin-top: 4px;
  }
  .trade .notes {
    white-space: pre-line;
    margin-top: 10px;
    color: var(--color-text);
  }
  .trade a {
    width: fit-content;
    color: var(--color-text);
    margin-top: 6px;
  }
  .void {
    margin-bottom: 20px;
    padding: 14px var(--pad);
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-1));
    border-radius: var(--radius-card);
  }
  .void h2 {
    color: var(--color-danger);
    margin-bottom: 6px;
  }
  .void p:last-child {
    font-size: 14px;
    color: var(--muted);
  }
  .record-actions {
    border-top: var(--rule);
    margin-top: 26px;
    padding-top: 12px;
  }
  .correct {
    min-height: 44px;
    background: transparent;
    cursor: pointer;
  }
  @media (hover: hover) and (pointer: fine) {
    .tabs a:hover,
    .contacts a:hover,
    .byline a:hover,
    .more:hover :global(svg),
    .invoice-link:hover :global(svg) {
      color: var(--color-text);
    }
    .invoice-link:hover span,
    .contacts a:hover,
    .byline a:hover span,
    .trade a:hover,
    .more:hover,
    .caution:hover span {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .buyer-link:hover,
    h1 a:hover,
    h1 a:hover :global(svg),
    .buyer-link:hover :global(svg) {
      color: var(--color-red-soft);
    }
    .correct:hover {
      color: var(--color-danger);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    .correct,
    .hero :global(svg),
    aside :global(svg) {
      transition:
        color 145ms var(--ease),
        transform 175ms var(--ease);
    }
    .tabs a::after {
      transition: transform 165ms var(--ease);
    }
    #sale-information {
      transition: grid-template-rows 190ms var(--ease);
    }
    .section:not([hidden]) {
      animation: open-section 175ms var(--ease);
    }
    @keyframes open-section {
      from {
        opacity: 0.55;
        transform: translateY(4px);
      }
    }
  }
  @container sale (max-width:925px) {
    .overview,
    #ficheiros {
      gap: 22px;
      grid-template-columns: minmax(0, 1.25fr) minmax(264px, 1fr);
    }
    #ficheiros {
      grid-template-columns: minmax(264px, 1fr) minmax(0, 1.25fr);
    }
    .hero.with-photo {
      grid-template-columns: 36% minmax(0, 1fr);
    }
    .cover {
      aspect-ratio: 1.24;
    }
    .buyer-link {
      font-size: 19px;
    }
    .transaction {
      gap: 8px;
    }
    .contacts {
      gap: 0 10px;
    }
    .contacts a {
      font-size: 13px;
    }
    .follow,
    .billing {
      padding: 16px;
    }
  }
  @container sale (max-width:710px) {
    .overview,
    #ficheiros {
      grid-template-columns: minmax(0, 1fr);
    }
    .overview:not(.cancelled) aside {
      grid-row: 1;
    }
    .follow {
      background: none;
      padding: 0;
    }
    .invoice-link {
      margin-block: 4px 0;
      padding: 0;
      min-height: 44px;
    }
    .follow :global(.follow-up > h2) {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .more {
      margin-top: 0;
      min-height: 44px;
    }
    .transaction {
      flex-wrap: wrap;
    }
    .tabs a {
      min-height: 48px;
      font-size: 14px;
    }
    .byline a,
    .contacts a,
    .trade a {
      min-height: 44px;
    }
    .tail {
      display: none;
    }
    .overview {
      gap: 18px;
    }
    .tabs {
      justify-content: space-between;
      gap: 0;
    }
    .tabs a {
      justify-content: center;
    }
    .section:not([hidden]) {
      padding-top: 16px;
    }
    .amounts {
      display: flex;
      width: 100%;
      align-items: start;
      gap: 6px 12px;
      flex-wrap: wrap;
      justify-content: space-between;
    }
    .balance-link {
      display: grid;
      min-height: 44px;
      margin-left: auto;
      text-align: right;
    }
    .balance-link .caption {
      display: flex;
      align-items: center;
      gap: 3px;
      justify-content: flex-end;
    }
    .balance-link b {
      font: 630 clamp(17px, 5.6cqi, 23px)/1.4 var(--font-display);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .price {
      text-align: left;
    }
    .price strong {
      font-size: 26px;
      margin: 0;
    }
    .byline,
    .byline a,
    .spec,
    .caption {
      font-size: 13px;
    }
    .transaction {
      padding-top: 12px;
      margin-top: 12px;
    }
  }
  @container sale (max-width:600px) {
    .hero.with-photo {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    .cover {
      aspect-ratio: 2.45;
      max-height: 168px;
    }
    .byline {
      margin: 4px 0;
      min-height: 40px;
    }
    h1 {
      font-size: clamp(26px, 8cqi, 34px);
    }
    .spec {
      gap: 6px 12px;
      margin-top: 9px;
    }
    .transaction {
      gap: 12px;
    }
    .contacts {
      margin: 0 0 -5px;
      gap: 0 14px;
    }
    .buyer {
      width: 100%;
    }
    .buyer-link {
      margin-top: 0;
      font-size: 20px;
      min-height: 32px;
    }
    .buyer .caption {
      display: none;
    }
    .amounts {
      order: -1;
    }
    .price.long strong {
      font-size: clamp(21px, 6.6cqi, 26px);
    }
    .correct {
      font-size: 13px;
    }
  }
  @container sale (max-width:350px) {
    .tabs a {
      font-size: 12px;
      letter-spacing: -0.02em;
    }
    .byline a,
    .contacts a {
      font-size: 12px;
    }
    .contacts {
      gap: 0 10px;
    }
    .spec {
      font-size: 12px;
    }
    .price strong {
      font-size: 22px;
    }
    .price .caption {
      font-size: 13px;
    }
  }
  @media (max-width: 767px) {
    .sale-record {
      padding-top: 12px;
      --pad: 15px;
      --gutter: 16px;
    }
  }
</style>
