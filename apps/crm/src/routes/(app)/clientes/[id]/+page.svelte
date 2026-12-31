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
    Phone,
    Tag,
    User as UserIcon,
  } from 'lucide-svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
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
  const enquiries = $derived(c.opportunities ?? []);
  let expanded = $state(false);

  const totalSpent = $derived(
    c.sales.reduce((sum, s) => sum + (s.cancelledAt ? 0 : Number(s.salePrice)), 0),
  );
</script>

<svelte:head>
  <title>{c.name} · Clientes · Auto Nunes Martins</title>
</svelte:head>

{#snippet enquiry(row: (typeof enquiries)[number])}
  <a class="crm-list-card row-link enquiry" href={crmPath('/oportunidades?id=' + encodeURIComponent(row.id))}>
    <span>
      <strong class="crm-list-title">{row.vehicleLabel ?? row.subject}</strong>
      {#if row.vehicleLabel}<span>{row.subject}</span>{/if}
      <span>{row.state === 'OPEN' ? row.stage : row.state === 'LOST' ? 'Perdida' :
        row.state === 'WON' ? 'Venda registada' : 'Venda sem efeito'}</span>
    </span>
    <time datetime={row.lastActivity}>{formatDate(row.lastActivity)}</time>
    <ChevronRight size={16} aria-hidden="true" />
  </a>
{/snippet}

<section class="pt-8 pb-12 space-y-6">
  <!-- Header -->
  <div class="crm-record-heading flex flex-col md:flex-row md:items-end md:justify-between gap-4 md:gap-6">
    <div class="min-w-0">
      <div
        class="mb-2 crm-field-caption"
      >
        NIF {c.nif}
      </div>
      <PageTitle text={c.name} size="lg" />
      <p
        class="mt-2 text-[13px] text-[var(--color-text-muted)] flex flex-wrap items-center gap-x-2 gap-y-1"
      >
        <span class="text-[var(--color-red)]">●</span>
        <span>Registado em {formatDate(c.createdAt)}</span>
        {#if c.lastContactDate}
          <span class="text-[var(--color-text-faint)]">·</span>
          <span>Último contacto {formatDate(c.lastContactDate)}</span>
        {/if}
      </p>
    </div>
    <div class="flex items-center gap-2">
      <Button variant="outline" href={crmPath(`/clientes/${c.id}/editar`)}>
        <Pencil class="h-4 w-4" />
        Editar
      </Button>
    </div>
  </div>

  <!-- Grid: contact + sales summary -->
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div class="lg:col-span-5 space-y-6">
      <Panel>
        <PanelHeader icon={UserIcon} title="Contacto" />
        <div class="grid gap-3 p-4">
          <SpecRow icon={Phone} label="Telefone" value={c.phone} />
          {#if c.email}
            <SpecRow icon={Mail} label="Email" value={c.email} />
          {/if}
          {#if c.address}
            <SpecRow icon={MapPin} label="Morada" value={c.address} />
          {/if}
          <SpecRow icon={Tag} label="NIF" value={c.nif} />
        </div>
      </Panel>

      <Panel>
        <PanelHeader icon={FileText} title="Notas" />
        <div
          class="p-4 text-[14px] leading-relaxed text-[var(--color-text-muted)] whitespace-pre-wrap [overflow-wrap:anywhere]"
        >
          {c.notes ?? 'Sem notas registadas.'}
        </div>
      </Panel>
    </div>

    <div class="lg:col-span-7 space-y-6">
      {#if enquiries.length}
        <Panel>
          <PanelHeader icon={Inbox} title="Oportunidades" meta={String(enquiries.length)} />
          <div class="crm-list-stack">
            {#each enquiries.slice(0, 3) as row (row.id)}{@render enquiry(row)}{/each}
          </div>
          {#if enquiries.length > 3}
            <button type="button" class="earlier" aria-expanded={expanded} aria-controls="earlier-leads"
              onclick={() => expanded = !expanded}>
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
      <Panel>
        <PanelHeader
          icon={Car}
          title="Histórico de vendas"
          meta={`${c.sales.length} ${c.sales.length === 1 ? 'venda' : 'vendas'}`}
        />
        {#if c.sales.length === 0}
          <div
            class="p-10 text-center crm-field-caption"
          >
            Este cliente ainda não tem compras registadas
          </div>
        {:else}
          <div class="crm-list-stack">
            {#each c.sales as s (s.id)}
              <a
                href={crmPath(`/vendas/${s.id}`)}
                class="crm-list-card row-link flex items-center gap-2 sm:gap-4"
              >
                <div class="flex-1 min-w-0">
                  <div
                    class="crm-list-title truncate"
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
                  <div
                    class="flex items-center justify-end gap-1.5 mt-0.5 crm-field-caption"
                  >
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

          <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 border-t border-[var(--color-border)] bg-[var(--color-bg-2)]">
            <span class="crm-field-caption">
              Total facturado
            </span>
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
  .enquiry, .earlier {
    display:flex; align-items:center; gap:10px;
    color:var(--color-text-muted); font-size:13px;
  }
  .enquiry > span { flex:1; display:grid; gap:3px; overflow-wrap:anywhere; min-width:0; }
  .enquiry strong { color:var(--color-text); white-space:normal; }
  .enquiry time { font-variant-numeric:tabular-nums; }
  .enquiry :global(svg) { flex-shrink:0; }
  .earlier { min-height:44px; margin-inline:16px; font-weight:600; }
  .earlier[aria-expanded="true"] :global(svg) { transform:rotate(180deg); }
  @media (prefers-reduced-motion:no-preference) {
    .earlier :global(svg) { transition:transform 220ms var(--ease-brand); }
  }
</style>
