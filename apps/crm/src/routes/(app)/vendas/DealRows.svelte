<script lang="ts">
  import ModelName from '$lib/components/vehicle/ModelName.svelte';
  import {
    ArrowRight,
    ArrowRightLeft,
    CalendarDays,
    Check,
    ChevronDown,
    ChevronRight,
    FileClock,
    KeyRound,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { linkedRow } from '$lib/lists/linkedRow';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import { lisbonClock } from '$lib/components/task/lisbonClock';
  import { saleOriginLabels } from '@anm/types/sale';
  import type { SaleListItem } from '$lib/server/sales';
  import Reveal from '../oportunidades/Reveal.svelte';

  let { items, followUp }: { items: SaleListItem[]; followUp: boolean } = $props();
  const uid = $props.id();
  let details = $state<string[]>([]);
  const pct = new Intl.NumberFormat('pt-PT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
  function dayAfter(date: string) {
    const value = new Date(date + 'T00:00:00Z');
    value.setUTCDate(value.getUTCDate() + 1);
    return value.toISOString().slice(0, 10);
  }
  const tomorrow = $derived(dayAfter($lisbonClock.day));
  function toggle(id: string) {
    details = details.includes(id) ? details.filter((key) => key !== id) : [...details, id];
  }
</script>

{#snippet identity(sale: SaleListItem, url: string)}
  {@const vehicle = sale.vehicle}
  {@const src = vehicle.thumbnailUrl ?? vehicle.thumbnailOriginalUrl}
  <a class="identity row-link" href={url}>
    <span class="image" aria-hidden="true">
      <ModuleIcon type="viaturas" size={24} />
      {#if src}
        {#key src}
          <img
            {src}
            alt=""
            loading="lazy"
            decoding="async"
            use:photoFallback={vehicle.thumbnailOriginalUrl ?? null}
            onerror={(e) => e.currentTarget.setAttribute('hidden', '')}
            onload={(e) => e.currentTarget.removeAttribute('hidden')}
          />
        {/key}
      {/if}
    </span>
    <div>
      <strong><ModelName value={vehicle.brand + ' ' + vehicle.model} /></strong>
      <span class="customer">{sale.customer.name}</span>
      {#if vehicle.licensePlate || vehicle.year}
        <span class="plate">{vehicle.licensePlate ?? vehicle.year}</span>
      {/if}
    </div>
    <ChevronRight class="chevron" size={17} aria-hidden="true" />
  </a>
{/snippet}
{#snippet detail(label: string, amount: string | number)}
  <div>
    <dt>{label}</dt>
    <dd>{formatEUR(amount)}</dd>
  </div>
{/snippet}

<div class="deal-rows">
  {#each items as sale (sale.id)}
    {@const url = crmPath('/vendas/' + sale.id)}
    {@const delivered = sale.deliveryStatus === 'DELIVERED'}
    {@const scheduled = sale.deliveryStatus === 'SCHEDULED'}
    {@const date = sale.deliveryDate?.slice(0, 10)}
    {@const late = scheduled && !!date && date < $lisbonClock.day}
    {@const day = date === $lisbonClock.day ? 'Hoje' : date === tomorrow ? 'Amanhã' : ''}
    {#if followUp}
      {@const info = sale.progress}
      {@const due = info?.remaining}
      {@const lender = info?.lender}
      {@const buyer = info?.customer}
      {@const docs = info?.documents ?? []}
      <article
        use:linkedRow
        class="handover linked-row"
        class:complete={delivered && due === 0 && !docs.length}
      >
        {@render identity(sale, url)}
        <a
          class="appointment"
          class:late
          class:delivered
          href={url + (sale.deliveryStatus === 'PENDING' ? '?marcar=1' : '#entrega')}
          title={'Gerir entrega · ' + sale.customer.name}
        >
          <span class="symbol" aria-hidden="true"
            >{#if delivered}<Check size={18} />{:else if scheduled}<CalendarDays
                size={18}
              />{:else}<KeyRound size={18} />{/if}</span
          >
          <div>
            <strong
              >{delivered
                ? 'Entregue'
                : !scheduled
                  ? 'Marcar entrega'
                  : late
                    ? 'Data ultrapassada'
                    : day
                      ? 'Entrega · ' + day
                      : 'Entrega agendada'}</strong
            >
            {#if date}<time datetime={date}>{formatDate(date)}</time>
            {:else}<span>Venda de {formatDate(sale.saleDate)}</span>{/if}
          </div>
          <span class="sr-only"> · {sale.customer.name}</span>
        </a>
        <a
          class="settle"
          class:credit={due != null && due < 0}
          class:paid={due === 0}
          class:unknown={due == null}
          href={url + '#recebimentos'}
          title={'Consultar recebimentos · ' + sale.customer.name}
        >
          {#if due == null}
            <span>Saldo por confirmar</span><strong>Rever registos</strong>
          {:else if due === 0}
            <span>Saldo</span><strong>Liquidado</strong>
          {:else}
            <span>{due < 0 ? 'Crédito a rever' : 'Por receber'}</span><strong
              >{formatEUR(Math.abs(due) / 100)}</strong
            >
          {/if}
          <span class="sr-only"> · {sale.customer.name}</span>
        </a>
        {#if due != null && due > 0 && buyer != null && lender != null && (lender !== 0 || buyer !== due)}
          <div class="shares">
            {#if buyer > 0}<span>Cliente <b>{formatEUR(buyer / 100)}</b></span
              >{:else if buyer < 0}<span>Crédito do cliente <b>{formatEUR(-buyer / 100)}</b></span
              >{/if}
            {#if lender > 0}<span>Financeira <b>{formatEUR(lender / 100)}</b></span
              >{:else if lender < 0}<span
                >Crédito da financeira <b>{formatEUR(-lender / 100)}</b></span
              >{/if}
          </div>
        {/if}
        {#if docs.length}
          <a class="outstanding documents" href={url + '#documentos'}>
            <FileClock size={17} aria-hidden="true" /><span>Em falta · {docs.join(', ')}</span
            ><ArrowRight size={16} aria-hidden="true" />
          </a>
        {:else if due != null && due > 0}
          <a class="outstanding receive" href={url + '#recebimentos'}
            >Registar recebimento<ArrowRight size={16} aria-hidden="true" /></a
          >
        {:else if !delivered && scheduled}
          <a class="outstanding" href={url + '#entrega'}
            >Gerir entrega<ArrowRight size={16} aria-hidden="true" /></a
          >
        {/if}
      </article>
    {:else}
      {@const expanded = details.includes(sale.id)}
      {@const id = uid + '-' + sale.id}
      <article class="result linked-row" use:linkedRow>
        {@render identity(sale, url + '?secao=resultado')}
        <div class="date">
          <time datetime={sale.saleDate}>Venda · {formatDate(sale.saleDate)}</time>
          <span
            >{delivered ? 'Entregue' : scheduled ? 'Agendada' : 'Por marcar'}{sale.deliveryDate
              ? ' · ' + formatDate(sale.deliveryDate)
              : ''}</span
          >
          {#if sale.hasTradeIn}<span class="trade"
              ><ArrowRightLeft size={14} aria-hidden="true" />Retoma</span
            >{/if}
        </div>
        <dl class="facts">
          <div class="purchase">
            <dt>Compra</dt>
            <dd>{formatEUR(sale.purchasePrice)}</dd>
          </div>
          <div>
            <dt>Venda</dt>
            <dd>{formatEUR(sale.salePrice)}</dd>
          </div>
          <div class="profit" class:loss={Number(sale.realProfit) < 0}>
            <dt>{sale.taxReview ? 'Estimativa' : 'Resultado'}</dt>
            <dd>{formatEUR(sale.realProfit)}</dd>
          </div>
          <div class="rate">
            <dt>Margem</dt>
            <dd>{Number(sale.salePrice) > 0 ? pct.format(sale.marginPct) + ' %' : '—'}</dd>
          </div>
        </dl>
        <button
          class="more"
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          aria-label={'Custos e cliente · ' + sale.vehicle.brand + ' ' + sale.vehicle.model}
          onclick={() => toggle(sale.id)}
        >
          <span>Custos e cliente</span><ChevronDown size={17} aria-hidden="true" />
        </button>
        <div class="detail">
          <Reveal open={expanded} {id}>
            <div class="inside">
              <a href={crmPath('/clientes/' + sale.customer.id)}
                ><b>{sale.customer.name}</b><span>NIF {sale.customer.nif}</span><ArrowRight
                  size={16}
                  aria-hidden="true"
                /></a
              >
              <div class="source">
                Origem · {saleOriginLabels[sale.origin] ?? saleOriginLabels.UNKNOWN}
                <span
                  >Viatura de {sale.vehicle.year}{sale.vehicle.vin
                    ? ' · ' + sale.vehicle.vin
                    : ''}</span
                >
              </div>
              {#if sale.taxReview}<a class="review" href={url + '?secao=resultado#resultado'}
                  >IVA por apurar<ArrowRight size={16} aria-hidden="true" /></a
                >{/if}
              <dl>
                {@render detail('Compra', sale.purchasePrice)}
                {@render detail('Despesas', sale.expensesTotal)}
                {@render detail('IVA', sale.vatAmount)}
                {@render detail('Comissão líquida', sale.commission)}
              </dl>
            </div>
          </Reveal>
        </div>
      </article>
    {/if}
  {/each}
</div>

<style>
  .deal-rows {
    min-width: 0;
    font: 500 14px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  article {
    position: relative;
    display: grid;
    align-items: center;
    padding: 11px 0;
    border-bottom: 1px solid var(--color-border);
    text-align: left;
    color: var(--color-text);
    min-width: 0;
  }
  .handover {
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.84fr) minmax(0, 1fr) minmax(0, 0.96fr);
    column-gap: 18px;
  }
  article a,
  .more {
    min-width: 0;
    min-height: 44px;
    display: flex;
    align-items: center;
    cursor: pointer;
    border-radius: 13px;
    gap: 9px;
  }
  article a:focus-visible,
  .more:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  article :global(svg) {
    flex: none;
  }
  .identity {
    grid-column: 1;
    grid-row: 1/3;
    gap: 15px;
    overflow-wrap: anywhere;
    line-height: 1.28;
    padding-block: 4px;
  }
  .image {
    position: relative;
    display: grid;
    place-items: center;
    width: clamp(84px, 8cqi, 111px);
    aspect-ratio: 1.36;
    flex: none;
    border-radius: 16px;
    overflow: hidden;
    color: var(--color-text-muted);
    background: var(--color-bg-3);
  }
  .image img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .identity strong {
    display: block;
    text-wrap: balance;
    font: 690 17px/1.27 var(--font-display);
  }

  .identity .customer {
    display: block;
    color: var(--color-text-muted);
    font-size: 14px;
    margin-top: 3px;
  }
  .plate {
    display: block;
    font: 565 13px/1.35 var(--font-numeric);
    color: var(--color-text-muted);
    margin-top: 4px;
    letter-spacing: 0.025em;
  }
  .identity :global(.chevron) {
    display: none;
  }
  .appointment {
    grid-column: 2;
    grid-row: 1/3;
    line-height: 1.35;
  }
  .appointment strong {
    display: block;
    font-size: 15px;
    font-weight: 650;
  }
  .appointment div > span,
  .appointment time {
    display: block;
    color: var(--color-text-muted);
    margin-top: 3px;
    font-size: 13px;
  }
  .appointment .symbol {
    border-radius: 50%;
    height: 36px;
    width: 36px;
    flex: none;
    display: grid;
    place-items: center;
    background: var(--color-bg-1);
    color: var(--brand-text);
  }
  .appointment.delivered .symbol {
    color: var(--color-success);
    background: transparent;
  }
  .appointment.late strong,
  .late .symbol,
  .credit strong {
    color: var(--color-warning);
  }
  article .settle {
    grid-column: 3/4;
    grid-row: 1;
    align-items: flex-start;
    justify-content: center;
    flex-direction: column;
    gap: 3px;
    letter-spacing: 0;
  }
  .settle span {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .settle strong {
    font: 600 clamp(18px, 1.7cqi, 23px)/1.2 var(--font-numeric);
    white-space: nowrap;
  }
  .settle.paid strong,
  .settle.unknown strong {
    font: 650 15px/1.25 var(--font-sans);
  }
  .shares {
    grid-row: 2;
    grid-column: 3;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 3px 16px;
    font-size: 13px;
    color: var(--color-text-muted);
    margin-top: 4px;
  }
  .shares span {
    white-space: nowrap;
  }
  .shares b {
    margin-left: 2px;
    font-family: var(--font-numeric);
    font-weight: 550;
    color: var(--color-text);
    font-size: 14px;
  }
  .outstanding {
    grid-column: 4;
    grid-row: 1/3;
    font-weight: 660;
    font-size: 14px;
    color: var(--brand-text);
    justify-content: flex-end;
    justify-self: end;
    padding-inline: 12px 8px;
    line-height: 1.36;
  }
  .outstanding.documents {
    color: var(--color-warning);
  }
  .result .identity {
    grid-row: 1;
  }
  .result {
    grid-template-columns: minmax(200px, 1fr) minmax(115px, 0.5fr) minmax(0, 1.68fr) auto;
    gap: 0 12px;
  }
  .date {
    display: grid;
    gap: 4px;
  }
  .date span,
  .date time,
  dt,
  .source span,
  .inside a span {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .date .trade {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
    color: var(--color-text);
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  dl div {
    text-align: right;
  }
  dt {
    font-weight: 540;
  }
  dd {
    margin-top: 3px;
    font: 550 16px/1.24 var(--font-numeric);
    white-space: nowrap;
  }
  .profit dd {
    font-weight: 650;
  }
  .loss dd {
    color: var(--color-danger);
  }
  .more {
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 650;
  }
  .more[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .detail {
    grid-column: 1/-1;
  }
  .inside {
    padding: 14px 18px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 22px;
    background: var(--color-bg-1);
    border-radius: 18px;
    margin-block: 8px 2px;
  }
  .inside a {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 3px 12px;
    overflow-wrap: anywhere;
  }
  .inside a :global(svg) {
    grid-row: 1/3;
    grid-column: 2;
  }
  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 0.65fr;
    gap: 10px;
    justify-content: stretch;
  }
  .inside a.review {
    display: inline-flex;
    color: var(--color-warning);
    font-weight: 650;
  }
  .inside dl {
    gap: 12px 32px;
  }
  .source span {
    display: block;
    margin-top: 5px;
    overflow-wrap: anywhere;
  }
  @container sales (max-width:1220px) {
    .result .date {
      font-size: 13px;
    }
    .handover {
      grid-template-columns: 1.23fr 0.73fr 0.77fr 0.67fr;
      column-gap: 10px;
    }
    .appointment .symbol {
      width: 32px;
      height: 32px;
    }
    .outstanding {
      padding-inline: 6px;
      gap: 6px;
    }
    .identity {
      gap: 10px;
    }
    .identity strong {
      font-size: 16px;
    }
    .result {
      grid-template-columns: minmax(0, 1fr) minmax(122px, 0.57fr) minmax(0, 1.4fr) 44px;
    }
    .facts .purchase,
    .more span {
      display: none;
    }
    .facts {
      grid-template-columns: 1fr 1fr 0.7fr;
    }
    .more {
      background: var(--color-bg-1);
      border-radius: 24px;
    }
  }
  @container sales (max-width:940px) {
    .handover {
      grid-template-columns: 1.22fr 0.9fr 0.86fr;
    }
    .appointment .symbol {
      display: none;
    }
    .appointment {
      grid-row: 1;
    }
    .handover:not(:has(.outstanding)) .appointment {
      grid-row: 1/3;
    }
    .outstanding {
      grid-column: 2;
      grid-row: 2;
      justify-self: start;
      justify-content: flex-start;
      padding-inline: 0;
      gap: 5px;
      font-size: 13px;
    }
    .outstanding :global(svg:first-child) {
      display: none;
    }
    .image {
      width: 76px;
    }
    .result {
      grid-template-columns: 1.1fr 1.15fr 44px;
    }
    .result .identity {
      grid-row: 1;
    }
    .result .date {
      grid-column: 1/-1;
      grid-row: 2;
      display: flex;
      gap: 4px 16px;
      flex-wrap: wrap;
      margin-top: 4px;
    }
    .facts .rate {
      display: block;
    }
    .facts dd {
      font-size: 15px;
    }
  }
  @container sales (max-width:700px) {
    article {
      padding: 12px 0;
    }
    .identity {
      grid-column: 1/-1;
      grid-row: 1;
      gap: 13px;
    }
    .image {
      width: 78px;
      border-radius: 13px;
      aspect-ratio: 1.28;
    }
    .identity strong {
      font-size: 17px;
    }
    .identity .customer {
      display: inline;
      font-size: 13px;
      line-height: 1.4;
    }
    .plate {
      display: inline-block;
      font-size: 12px;
      letter-spacing: 0;
      margin: 3px 0 0 7px;
      line-height: 1.3;
    }
    .identity :global(.chevron) {
      display: block;
      color: var(--color-text-muted);
      margin-left: auto;
    }
    .handover {
      grid-template-columns: 1fr 1fr;
      gap: 4px 6px;
    }
    .appointment,
    .handover:not(:has(.outstanding)) .appointment {
      grid-column: 1;
      grid-row: 2;
    }
    .appointment strong {
      font-size: 14px;
    }
    .appointment time,
    .appointment div > span {
      font-size: 13px;
    }
    article .settle {
      grid-column: 2;
      grid-row: 2;
      align-items: flex-end;
      text-align: right;
    }
    .settle strong {
      font-size: 18px;
    }
    .settle.paid strong {
      font-size: 14px;
    }
    .shares {
      grid-column: 1/-1;
      grid-row: 3;
      justify-content: space-between;
      font-size: 12px;
    }
    .outstanding {
      grid-column: 1/-1;
      grid-row: 4;
      justify-self: stretch;
      justify-content: space-between;
      padding-inline: 13px;
      background: var(--color-bg-1);
      font-size: 14px;
      min-height: 44px;
    }
    .outstanding :global(svg:first-child) {
      display: block;
    }
    .outstanding span {
      margin-right: auto;
    }
    .outstanding.documents {
      font-size: 13px;
    }
    .outstanding.receive {
      color: var(--color-text);
    }
    .receive :global(svg) {
      color: var(--brand-text);
    }
    .result {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 6px;
    }
    .result .date {
      margin-top: 0;
      gap: 4px 10px;
    }
    .result .date span,
    .date time {
      font-size: 12px;
    }
    .result .facts {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      grid-column: 1/-1;
    }
    .facts dd {
      font-size: 16px;
    }
    .facts div {
      text-align: left;
    }
    .facts .profit {
      text-align: center;
      margin-left: auto;
    }
    .facts div:last-child {
      text-align: right;
      margin-left: auto;
    }
    .more {
      grid-column: 1/-1;
      gap: 10px;
      justify-content: flex-start;
      padding-inline: 12px;
      border-radius: 13px;
    }
    .more span {
      display: block;
    }
    .inside {
      padding: 12px;
    }
    .inside dl {
      gap: 13px;
      flex: 1 0 100%;
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    .inside dl div:nth-child(odd) {
      text-align: left;
    }
  }
  @container sales (max-width:334px) {
    .image {
      width: 67px;
    }
    .identity strong {
      font-size: 15px;
      text-wrap: balance;
    }
    .identity {
      gap: 9px;
    }
    .appointment strong,
    .outstanding {
      font-size: 13px;
    }
    .settle strong {
      font-size: 16px;
    }
    .settle span,
    .appointment time,
    .appointment div > span {
      font-size: 12px;
    }
    .shares {
      gap: 3px 7px;
      font-size: 12px;
    }
    .shares b {
      font-size: 13px;
    }
    dd,
    .facts dd {
      font-size: 15px;
    }
    .rate dd {
      font-size: 14px;
    }
  }
  @media (max-height: 740px) and (max-width: 740px) {
    article:first-child {
      padding-top: 6px;
    }
    .result {
      gap: 4px 6px;
    }
    .identity {
      padding-block: 1px;
    }
    .image {
      width: 63px;
    }
    .result .more {
      justify-content: space-between;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .linked-row:hover {
      background: color-mix(in srgb, var(--color-bg-1) 54%, transparent);
    }
    .linked-row a:hover,
    .more:hover {
      color: var(--brand-text);
    }
    .outstanding:hover,
    .more:hover {
      background: var(--brand-faint);
    }
    .identity:hover :global(.chevron) {
      translate: 3px 0;
    }
  }
  article a:global([data-crm-press]),
  .more:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    article,
    article a,
    .more,
    .image,
    article :global(svg) {
      transition:
        background 0.17s,
        color 0.17s,
        rotate 0.24s var(--ease-brand),
        translate 0.2s,
        scale 0.19s var(--ease-brand);
    }
    .identity:global([data-crm-press]) .image {
      scale: 0.95;
      transition-duration: 0.065s;
    }
    article a:global([data-crm-press]) :global(svg) {
      scale: 0.86;
      transition-duration: 0.065s;
    }
  }
</style>
