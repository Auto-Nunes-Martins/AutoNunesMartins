<script lang="ts">
  import ModelName from '$lib/components/vehicle/ModelName.svelte';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Phone, Mail, FileText, ChevronRight, KeyRound, PhoneIncoming } from 'lucide-svelte';
  import RowActions from '$lib/components/common/RowActions.svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import { formatDate } from '$lib/utils/format';
  import type { CustomerListItem } from '$lib/server/customers';
  let { items }: { items: CustomerListItem[] } = $props();
  const shortDate = new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Lisbon',
  });
  const number = (phone: string) => 'tel:' + phone.replace(/[^+\d]/g, '');
  function actionsFor(c: CustomerListItem) {
    return [
      { label: 'Ver ficha', href: crmPath('/clientes/' + c.id), icon: FileText },
      {
        label: 'Novo pedido',
        href: crmPath('/oportunidades/novo?cliente=' + encodeURIComponent(c.id)),
        icon: PhoneIncoming,
      },
      ...(c.phone ? [{ label: 'Ligar', href: number(c.phone), icon: Phone }] : []),
      ...(c.email ? [{ label: 'Enviar email', href: 'mailto:' + c.email, icon: Mail }] : []),
    ];
  }
</script>

<div class="people crm-list-stack" role="list" aria-label="Clientes">
  <div role="presentation" class="headings" aria-hidden="true">
    <span>Cliente</span><span class="address">Dados de contacto</span><span>Pedidos e compras</span
    ><span>Contacto ou compra</span><span>Ações</span>
  </div>
  {#each items as c, i (c.id)}
    {@const interest = c.opportunities?.[0]}
    {@const sale = c.delivery ?? c.sales?.[0]}
    {@const pending = sale && sale.deliveryStatus !== 'DELIVERED'}
    {@const count = c._count.sales}
    <article
      role="listitem"
      use:linkedRow
      class="linked-row"
      class:working={!!(interest || pending)}
    >
      <a class="identity row-link" href={crmPath('/clientes/' + c.id)}>
        <Portrait name={c.name} size={46} priority={i < 6} />
        <span class="name">
          <strong>{c.name}</strong>
          <span>{c.phone || c.email || 'Sem contacto'}</span>
        </span>
      </a>
      <div class="more">
        {#if c.phone}<a
            class="direct-call"
            href={number(c.phone)}
            aria-label={'Ligar a ' + c.name}
            title={'Ligar a ' + c.name}><Phone size={18} aria-hidden="true" /></a
          >{/if}
        <RowActions
          compact
          label={c.name}
          editHref={crmPath('/clientes/' + c.id + '/editar')}
          actions={actionsFor(c)}
        />
      </div>
      <div class="record">
        {#if c.email}<a href={'mailto:' + c.email}>{c.email}</a>{/if}
        <span>NIF {c.nif}</span>
      </div>
      <div class="progress" class:empty={!interest && !sale}>
        {#if interest}
          <a class="lead" href={crmPath('/oportunidades?id=' + encodeURIComponent(interest.id))}>
            <ModuleIcon type="oportunidades" size={18} />
            <span class="matter"
              ><b>Pedido</b><span
                ><ModelName
                  value={interest.vehicleLabel ??
                    (interest.needsReply ? 'Por responder' : 'Em aberto')}
                /></span
              ></span
            >
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        {/if}
        {#if sale}
          <a class:pending href={crmPath('/vendas/' + sale.id + (pending ? '#entrega' : ''))}>
            {#if pending}<KeyRound size={17} aria-hidden="true" />{:else}<ModuleIcon
                type="vendas"
                size={17}
              />{/if}
            <span class="matter">
              <b>{pending ? 'Entrega' : 'Comprou'}</b>
              <span><ModelName value={sale.vehicle.brand + ' ' + sale.vehicle.model} /></span>
            </span>
            {#if pending}<small
                >{sale.deliveryStatus === 'SCHEDULED' && sale.deliveryDate
                  ? shortDate.format(new Date(sale.deliveryDate))
                  : sale.deliveryStatus === 'PENDING'
                    ? 'Por marcar'
                    : 'Agendada'}</small
              >{/if}
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        {/if}
        {#if (c._count.opportunities ?? 0) > 1 || (c.outstandingDeliveries ?? 0) > 1}
          <a class="others" href={crmPath('/clientes/' + c.id + '#em-curso')}
            >Ver {[
              (c._count.opportunities ?? 0) > 1 ? c._count.opportunities + ' pedidos' : '',
              (c.outstandingDeliveries ?? 0) > 1 ? c.outstandingDeliveries + ' entregas' : '',
            ]
              .filter(Boolean)
              .join(' e ')}
            <ChevronRight size={14} aria-hidden="true" /></a
          >
        {/if}
        {#if !sale && !interest}<span class="idle"
            >{c.opportunities ? 'Sem assuntos em curso' : 'Ver ficha'}</span
          >{/if}
      </div>
      <div class="activity">
        {#if count > 0}<strong>{count} {count === 1 ? 'compra' : 'compras'}</strong>{/if}
        {#if c.lastContactDate}
          <span title="Data do contacto ou compra mais recente"
            ><span class="sr-only">Contacto ou compra </span><time datetime={c.lastContactDate}
              >{formatDate(c.lastContactDate)}</time
            ></span
          >
        {:else if !count}<span
            >Ficha de <time datetime={c.createdAt}>{formatDate(c.createdAt)}</time></span
          >{/if}
      </div>
    </article>
  {/each}
</div>

<style>
  .people {
    background: transparent !important;
    padding: 0;
    display: grid;
    grid-template-columns: 100%;
    gap: 0;
    container: people/inline-size;
    color: var(--color-text);
    font: 530 14px/1.4 var(--font-sans);
    letter-spacing: 0;
  }
  article,
  .headings {
    display: grid;
    grid-template-columns: minmax(195px, 1fr) minmax(168px, 1fr) minmax(230px, 1.28fr) minmax(
        118px,
        0.6fr
      ) 93px;
    grid-template-areas: 'identity record progress activity more';
    align-items: center;
    gap: 6px clamp(13px, 1.8cqi, 31px);
    padding: 11px 8px;
    position: relative;
    isolation: isolate;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .headings {
    padding-block: 10px;
    font: 620 12px/1.3 var(--font-sans);
    color: var(--color-text-muted);
    border-bottom: 1px solid var(--color-border);
  }
  .headings span:nth-child(3) {
    padding-left: 8px;
  }
  .headings span:last-child {
    text-align: center;
    width: 93px;
  }
  .progress a.others {
    display: flex;
    align-items: center;
    color: var(--brand-text);
    font-size: 13px;
    font-weight: 650;
  }
  article + article::after {
    content: '';
    position: absolute;
    inset: 0 6px auto 66px;
    height: 1px;
    background: var(--color-border);
  }
  article::before {
    content: '';
    position: absolute;
    inset: 2px 0;
    border-radius: 20px;
    z-index: -1;
  }
  .identity,
  .direct-call,
  .more,
  .progress a,
  .record a {
    display: flex;
    align-items: center;
    min-height: 44px;
  }
  .identity {
    grid-area: identity;
    gap: 13px;
    border-radius: 16px;
    min-width: 0;
  }
  .name,
  .record,
  .activity {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .name strong {
    font: 720 clamp(16px, 1.35cqi, 19px)/1.32 var(--font-display);
    letter-spacing: -0.014em;
  }
  .name > span {
    font: 490 15px/1.25 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .more {
    grid-area: more;
    gap: 5px;
  }
  .more :global(.row-actions .more-button) {
    border: 0 !important;
    border-radius: 50% !important;
    background: transparent;
    min-height: 44px;
    min-width: 44px;
  }
  .more :global(.row-actions .more-button:hover) {
    background: var(--color-bg-3);
  }
  .direct-call {
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    border-radius: 50%;
    background: var(--color-bg-1);
  }
  .record {
    grid-area: record;
    font-size: 13px;
  }
  .record a {
    position: relative;
    min-height: 0;
  }
  .record a::after {
    content: '';
    position: absolute;
    inset: -10px 0;
  }
  .progress {
    grid-area: progress;
    container: subjects/inline-size;
    min-width: 0;
    display: grid;
    gap: 0;
  }
  .progress a {
    display: grid;
    grid-template-columns: 19px minmax(0, 1fr) 16px;
    gap: 8px;
    min-height: 44px;
    border-radius: 13px;
    padding: 7px 8px;
    color: var(--color-text);
    font-size: 13.5px;
  }
  .progress .pending {
    grid-template-columns: 19px minmax(0, 1fr) max-content 16px;
  }
  .progress .matter {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(max-content, 4.85em) minmax(0, 1fr);
    column-gap: 9px;
    align-items: center;
  }
  .progress b {
    font-weight: 680;
    letter-spacing: -0.01em;
  }

  .progress a :global(svg:first-child),
  .progress a b {
    color: var(--color-text-muted);
  }
  .progress .lead b,
  .progress .lead :global(svg:first-child) {
    color: var(--color-text);
  }
  .progress .pending b,
  .progress .pending :global(svg:first-child) {
    color: var(--color-info);
  }
  .progress a :global(svg:last-child) {
    color: var(--color-text-muted);
  }
  .progress small {
    display: inline-block;
    font-size: 12px;
    font-weight: 610;
    white-space: nowrap;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .activity {
    grid-area: activity;
    font-size: 13px;
  }
  .activity strong {
    font-size: 14px;
    font-weight: 660;
  }
  .record span,
  .activity span,
  .idle {
    color: var(--color-text-muted);
    font-size: 12.5px;
  }
  .activity time {
    white-space: nowrap;
  }
  .idle {
    padding-left: 8px;
  }
  @media (hover: hover) and (pointer: fine) {
    .people article:hover::before {
      background: color-mix(in srgb, var(--color-bg-1) 64%, transparent);
    }
    .identity:hover strong,
    .record a:hover {
      color: var(--brand-text);
    }
    .progress a:hover,
    .direct-call:hover {
      background: var(--color-bg-3);
    }
  }
  a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .people a:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  .people .direct-call:global([data-crm-press]) {
    background: var(--action);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    article::before,
    .people a,
    .people a :global(svg),
    .name strong {
      transition:
        background 0.17s,
        color 0.17s,
        translate 0.22s var(--ease-brand),
        scale 0.23s var(--ease-brand);
    }
    .direct-call:global([data-crm-press]) :global(svg) {
      scale: 0.86;
    }
    .progress a:global([data-crm-press]) :global(svg:last-child) {
      translate: 3px;
    }
  }
  @container people (width < 1090px) {
    article,
    .headings {
      grid-template-columns: minmax(166px, 1fr) minmax(206px, 1.27fr) minmax(93px, 0.46fr) 93px;
      grid-template-areas: 'identity progress activity more';
      gap: 4px 12px;
      padding-inline: 0;
    }
    .record,
    .headings .address {
      display: none;
    }
    .name strong {
      font-size: 16px;
    }
    .identity {
      gap: 10px;
    }
    .activity span {
      font-size: 12px;
    }
  }
  @container people (width < 667px) {
    .headings {
      display: none;
    }
    article {
      grid-template-columns: 46px minmax(0, 1fr) auto;
      grid-template-areas: 'identity identity more' '. progress progress' '. activity activity';
      gap: 0 10px;
      padding-block: 12px 5px;
    }
    article + article::after {
      inset-inline: 56px 1px;
    }
    .more {
      gap: 2px;
    }
    .progress.empty {
      display: none;
    }
    .progress a {
      margin-left: -7px;
      line-height: 1.38;
      padding: 5px 5px 5px 7px;
      font-size: 13px;
    }
    .activity {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .activity strong {
      font-size: 12px;
      color: var(--color-text-muted);
    }
    .activity span {
      display: none;
    }
    .activity:empty,
    .activity:not(:has(strong)) {
      display: none;
    }
    .activity {
      display: none;
    }
    .progress a {
      border-radius: 15px;
    }
    .progress a b {
      font-weight: 690;
    }
    .progress .pending small {
      font-weight: 630;
    }
    .name > span {
      font-size: 15px;
    }
    .name strong {
      font-size: 17px;
    }
  }
  @container subjects (width < 332px) {
    .progress .matter {
      display: block;
    }
    .progress .matter b {
      display: block;
      font-size: 12px;
    }
    .progress a {
      padding-block: 6px;
    }
  }
  @container people (width < 410px) {
    article {
      grid-template-columns: 46px minmax(0, 1fr) auto;
      grid-template-areas: 'identity identity more' 'progress progress progress' '. activity activity';
      row-gap: 1px;
    }
    .progress a {
      font-size: 13px;
      margin: 0;
      padding: 5px 0;
      gap: 6px;
    }
    .progress {
      padding: 0 2px;
    }
    .name strong {
      font-size: 16px;
    }
    .more {
      gap: 0;
    }
    article + article::after {
      inset-inline: 0 3px;
    }
  }
</style>
