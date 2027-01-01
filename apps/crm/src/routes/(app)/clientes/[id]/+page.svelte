<script lang="ts">
  import { crmPath } from '$lib/paths';
  import {
    Calendar,
    Car,
    ChevronDown,
    ChevronRight,
    FileText,
    Inbox,
    Mail,
    MapPin,
    Pencil,
    Tag,
  } from 'lucide-svelte';
  import CallNumber from '$lib/components/common/CallNumber.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import SpecRow from '$lib/components/brand/SpecRow.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import Reveal from '../../oportunidades/Reveal.svelte';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const c = $derived(data.customer);
  const enquiries = $derived(
    [...(c.opportunities ?? [])].sort(
      (a, b) =>
        Number(b.state === 'OPEN') - Number(a.state === 'OPEN') ||
        Date.parse(b.lastActivity) - Date.parse(a.lastActivity),
    ),
  );
  const purchases = $derived(
    [...c.sales].sort((a, b) => Date.parse(b.saleDate) - Date.parse(a.saleDate)),
  );
  const latest = $derived(purchases.find((s) => !s.cancelledAt));
  let expanded = $state(false);

  const totalSpent = $derived(
    c.sales.reduce((sum, s) => sum + (s.cancelledAt ? 0 : Number(s.salePrice)), 0),
  );
</script>

<svelte:head>
  <title>{c.name} · Clientes · Auto Nunes Martins</title>
</svelte:head>

{#snippet enquiry(row: (typeof enquiries)[number])}
  <a
    class="crm-list-card row-link enquiry"
    href={crmPath('/oportunidades?id=' + encodeURIComponent(row.id))}
  >
    <span>
      <strong class="crm-list-title">{row.vehicleLabel ?? row.subject}</strong>
      {#if row.vehicleLabel}<span>{row.subject}</span>{/if}
      <span
        >{row.state === 'OPEN'
          ? row.stage
          : row.state === 'LOST'
            ? 'Perdida'
            : row.state === 'WON'
              ? 'Venda registada'
              : 'Venda sem efeito'}</span
      >
    </span>
    <time datetime={row.lastActivity}>{formatDate(row.lastActivity)}</time>
    <ChevronRight size={16} aria-hidden="true" />
  </a>
{/snippet}

<section class="client-file">
  <header>
    <div>
      <h1>{c.name}</h1>
      <p>
        {c.lastContactDate
          ? 'Último contacto · ' + formatDate(c.lastContactDate)
          : 'Sem contacto registado'}
      </p>
    </div>
    <Button variant="outline" href={crmPath('/clientes/' + c.id + '/editar')}
      ><Pencil size={15} />Editar</Button
    >
  </header>
  <div class="channels">
    {#if c.phone}<CallNumber phone={c.phone} primary />{/if}
    {#if c.email}<a href={'mailto:' + c.email}><Mail size={17} />{c.email}</a>{/if}
    {#if !c.phone && !c.email}<p>Adicione um contacto na ficha.</p>{/if}
  </div>
  <div class="client-layout">
    <div class="case">
      {#if latest}
        <a class="purchase" href={crmPath('/vendas/' + latest.id)}>
          <div>
            <small>Última compra · {formatDate(latest.saleDate)}</small>
            <h2>{latest.vehicle.brand} {latest.vehicle.model}</h2>
            <p>
              {latest.vehicle.licensePlate || latest.vehicle.year} · {formatEUR(latest.salePrice)}
            </p>
            <b
              >{latest.deliveryStatus === 'DELIVERED'
                ? 'Entregue'
                : latest.deliveryStatus === 'SCHEDULED'
                  ? 'Entrega agendada'
                  : 'Entrega por marcar'}{latest.deliveryDate
                ? ' · ' + formatDate(latest.deliveryDate)
                : ''}</b
            >
          </div>
          <ChevronRight size={18} />
        </a>
      {/if}
      {#if enquiries.length}
        <Panel>
          <PanelHeader icon={Inbox} title="Oportunidades" meta={String(enquiries.length)} />
          <div class="crm-list-stack">
            {#each enquiries.slice(0, 3) as row (row.id)}{@render enquiry(row)}{/each}
          </div>
          {#if enquiries.length > 3}
            <button
              type="button"
              class="earlier"
              aria-expanded={expanded}
              aria-controls="earlier-leads"
              onclick={() => (expanded = !expanded)}
            >
              {expanded ? 'Recolher' : 'Ver pedidos anteriores'}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            <Reveal open={expanded} id="earlier-leads">
              <div class="crm-list-stack">
                {#each enquiries.slice(3) as row (row.id)}{@render enquiry(row)}{/each}
              </div>
            </Reveal>
          {/if}
        </Panel>
      {/if}
    </div>
    <div class="records">
      {#if c.notes?.trim()}
        <Panel
          ><PanelHeader icon={FileText} title="Notas" />
          <p class="notes">{c.notes}</p></Panel
        >
      {/if}
      <Panel>
        <div class="grid gap-3 p-4">
          <SpecRow icon={Tag} label="NIF" value={c.nif} />
          {#if c.address}<SpecRow icon={MapPin} label="Morada" value={c.address} />{/if}
          <SpecRow icon={Calendar} label="Registo" value={formatDate(c.createdAt)} />
        </div>
      </Panel>
    </div>
    <div class="purchases">
      <Panel>
        <PanelHeader
          icon={Car}
          title="Compras"
          meta={`${c.sales.length} ${c.sales.length === 1 ? 'venda' : 'vendas'}`}
        />
        {#if c.sales.length === 0}
          <div class="p-10 text-center crm-field-caption">
            Este cliente ainda não tem compras registadas
          </div>
        {:else}
          <div class="crm-list-stack">
            {#each purchases as s (s.id)}
              <a
                href={crmPath(`/vendas/${s.id}`)}
                class="crm-list-card row-link flex items-center gap-2 sm:gap-4"
              >
                <div class="flex-1 min-w-0">
                  <div
                    class="crm-list-title break-words"
                    title={s.vehicle.brand + ' ' + s.vehicle.model}
                  >
                    {s.vehicle.brand}
                    {s.vehicle.model}
                    {#if s.cancelledAt}<span
                        class="block md:hidden text-[11px] not-italic text-[var(--color-red)]"
                        >Venda anulada</span
                      >{/if}
                  </div>
                  <div
                    class="flex items-center gap-2 mt-0.5 text-xs text-[var(--color-text-muted)]"
                  >
                    <span>{s.vehicle.year}</span>
                    <span>·</span>
                    <span class="truncate">{s.vehicle.vin}</span>
                  </div>
                </div>
                <div class="text-right flex-shrink-0">
                  <div class="num-value text-[16px]">
                    {formatEUR(s.salePrice)}
                  </div>
                  <div class="flex items-center justify-end gap-1.5 mt-0.5 crm-field-caption">
                    <Calendar class="h-2.5 w-2.5" />
                    {formatDate(s.saleDate)}
                  </div>
                </div>
                <div class="hidden md:block">
                  {#if s.cancelledAt}<span class="text-[var(--color-red)]">Anulada</span
                    >{:else}<StatusBadge
                      status={s.deliveryStatus as 'PENDING' | 'SCHEDULED' | 'DELIVERED'}
                    />{/if}
                </div>
              </a>
            {/each}
          </div>

          <div
            class="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 border-t border-[var(--color-border)] bg-[var(--color-bg-2)]"
          >
            <span class="crm-field-caption"> Total de compras </span>
            <span class="num-value text-[20px]">
              {formatEUR(totalSpent)}
            </span>
          </div>
        {/if}
      </Panel>
    </div>
  </div>
</section>

<style>
  .client-file {
    max-width: 1130px;
    margin: auto;
    padding-block: 26px 52px;
    font: 400 14px/1.45 var(--font-sans);
    overflow-wrap: anywhere;
  }
  header,
  .channels,
  .channels a,
  .purchase {
    display: flex;
    align-items: center;
    gap: 12px;
    justify-content: space-between;
  }
  h1 {
    font: 750 clamp(28px, 4vw, 47px)/1.06 var(--font-display);
    letter-spacing: -0.03em;
  }
  header p,
  .purchase p,
  .purchase small {
    margin-top: 6px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .channels {
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 4px 24px;
    margin: 18px 0;
  }
  .channels a {
    min-height: 44px;
    font-weight: 550;
    gap: 8px;
  }
  .channels a:hover {
    text-decoration: underline;
  }
  .channels a :global(svg),
  .purchase :global(svg) {
    flex: none;
  }
  .client-layout {
    display: grid;
    grid-template-columns: 1.45fr 1fr;
    gap: 20px;
    align-items: start;
  }
  .case,
  .records {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .case:empty {
    display: none;
  }
  .purchases {
    grid-column: 1;
    min-width: 0;
  }
  .records {
    grid-column: 2;
    grid-row: 1/3;
  }
  .purchase {
    padding-block: 18px;
    border-block: 1px solid var(--color-border);
  }
  .purchase:hover {
    background: var(--color-interaction-hover);
  }
  .purchase b {
    display: block;
    color: var(--color-text);
    font-weight: 600;
    margin-top: 8px;
  }
  h2 {
    font: 700 clamp(21px, 2vw, 28px)/1.14 var(--font-display);
    margin-top: 4px;
  }
  .notes {
    white-space: pre-wrap;
    padding: 10px 16px 16px;
  }
  @media (max-width: 850px) {
    .client-layout {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 16px;
    }
    .case {
      order: -1;
    }
    .client-file {
      padding-top: 17px;
    }
    .channels {
      margin-block: 14px 6px;
    }
  }

  .enquiry,
  .earlier {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .enquiry > span {
    flex: 1;
    display: grid;
    gap: 3px;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .enquiry strong {
    color: var(--color-text);
    white-space: normal;
  }
  .enquiry time {
    font-variant-numeric: tabular-nums;
  }
  .enquiry :global(svg) {
    flex-shrink: 0;
  }
  .earlier {
    min-height: 44px;
    margin-inline: 16px;
    font-weight: 600;
  }
  .earlier[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  @media (prefers-reduced-motion: no-preference) {
    .earlier :global(svg) {
      transition: transform 220ms var(--ease-brand);
    }
  }
</style>
