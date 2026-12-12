<script lang="ts">
  import SaleDocuments from "$lib/components/vehicle/SaleDocuments.svelte";
  import SaleReceipts from '$lib/components/sale/SaleReceipts.svelte';
  import SaleInvoice from '$lib/components/sale/SaleInvoice.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import ErrorRecovery from '$lib/components/common/ErrorRecovery.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { toast } from 'svelte-sonner';
  import {
    Activity,
    ArrowRightLeft,
    Calendar,
    Car,
    CheckCircle2,
    CircleDollarSign,
    ListPlus,
    PencilLine,
    Receipt,
    Tag,
    Trash2,
    User as UserIcon,
    UserCog,
    UserPlus,
    Wallet,
  } from 'lucide-svelte';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import StatusBadge from '$lib/components/brand/StatusBadge.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import SpecRow from '$lib/components/brand/SpecRow.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import { formatDate, formatDateLong, formatEUR } from '$lib/utils/format';
  import { activityStyle as styleFor } from '$lib/activity/activityPresentation';
  import type { PageData } from './$types';
  import type { ActionData } from './$types';
  import DocumentTaskCard from '$lib/components/sale/DocumentTaskCard.svelte';
  import SaleOriginEditor from '$lib/components/sale/SaleOriginEditor.svelte';
  import CancellationPanel from '$lib/components/sale/CancellationPanel.svelte';

  interface Props {
    data: PageData;
    form?: ActionData;
  }

  let { data, form }: Props = $props();
  const s = $derived(data.sale);
  const v = $derived(s.vehicle);
  const c = $derived(s.customer);
  const t = $derived(s.tradeIn);
  // True when this sale captured a manual extra commission (e.g. financing
  // referral). Drives the optional commission column in the profit summary.
  const hasCommission = $derived(Number(s.commission ?? '0') !== 0);
  // Localized labels for the trade-in fuel chip — mirrors the vehicle
  // detail page's mapping so the wording stays consistent.
  const FUEL_LABELS: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido Plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };
  // Whether the sale was registered as a B2B sale to a dealer. Drives the
  // panel meta label and the IVA cell (which is meaningless in this regime
  // because no VAT is discriminated by the seller).
  const isComerciante = $derived(s.buyerType === 'COMERCIANTE');

  let updatingDelivery = $state(false);
  let updatingCommission = $state(false);
  let resolutionOpen = $state(false);

  function relativeTime(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return 'agora';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d`;
    return formatDate(iso);
  }

  function dateBucket(iso: string): string {
    const d = new Date(iso);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (sameDay(d, today)) return 'Hoje';
    if (sameDay(d, yesterday)) return 'Ontem';
    return formatDateLong(d);
  }
</script>

<svelte:head>
  <title>Venda · {v.brand} {v.model}</title>
</svelte:head>

<section class="crm-record-page pt-8 pb-12 space-y-6">
  <!-- Header -->
  <div class="crm-record-heading flex flex-col lg:flex-row lg:items-end justify-between gap-4 lg:gap-6">
    <div>
      <div class="mb-2 flex flex-wrap items-center gap-2">
        {#if s.cancelledAt}<span class="text-[var(--color-red)] font-semibold">Anulada</span
          >{:else}<StatusBadge status={s.deliveryStatus} />{/if}
        <span
          class="crm-field-caption px-2 py-0.5 border border-[var(--color-border)]"
          style="border-radius: 999px;"
          title={isComerciante
            ? 'Configuração do CRM: IVA da viatura zero para comerciante.'
            : 'Venda a particular — regime de margem 23/123.'}
        >
          {isComerciante ? 'Comerciante' : 'Particular'}
        </span>
        <span
          class="crm-field-caption"
        >
          Vendida em {formatDate(s.saleDate)}
        </span>
      </div>
      <PageTitle text={`${v.brand} `} accent={v.model} size="lg" />
      <p
        class="mt-2 text-[13px] text-[var(--color-text-muted)]"
      >
        <span class="text-[var(--color-red)]">●</span>
        Para {c.name} <span class="text-[var(--color-text-faint)]">·</span> NIF {c.nif}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      {#if s.opportunity}
        <Button variant="outline" href={crmPath('/oportunidades?id=' + encodeURIComponent(s.opportunity.id))}>Ver oportunidade</Button>
      {/if}
      <Button variant="outline" href={crmPath(`/viaturas/${v.id}`)}>Ver viatura</Button>
      <Button variant="outline" href={crmPath(`/viaturas/${v.id}/editar`)}
        >Editar viatura e preços</Button
      >
      <Button variant="outline" href={crmPath(`/clientes/${c.id}`)}>Ver cliente</Button>
      <Button variant="danger" onclick={() => (resolutionOpen = true)}>Anular ou corrigir</Button>
    </div>
  </div>

  {#if !s.cancelledAt && (s.documents?.length || s.documentTaskCreated)}
    {#key s.id + (s.deliveryDate ?? '')}
      <DocumentTaskCard documents={s.documents} vehicle={[v.brand,v.model].join(' ')} deliveryDate={s.deliveryDate} taskId={s.documentTaskId} created={s.documentTaskCreated} error={form && 'documentTaskError' in form ? form.documentTaskError : undefined} />
    {/key}
  {/if}

  <CancellationPanel
    bind:open={resolutionOpen}
    sale={s}
    context={data.resolutionContext}
    form={form && 'cancellation' in form ? form : null}
  />
  {#key s.id}<SaleReceipts sale={s}/>{/key}
  <Panel>
    <PanelHeader icon={Receipt} title="Resultado estimado do negócio" wrapTitle />
    <div class="p-5 space-y-4">
      <div class="num-value sale-result {Number(s.realProfit) < 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}">{formatEUR(s.realProfit)}</div>
      <p class="text-[12px] text-[var(--color-text-muted)]">
        Antes de gastos gerais e impostos sobre o rendimento.
      </p>
      <details>
        <summary class="crm-text-disclosure">Ver cálculo</summary>
        <dl class="sale-breakdown mt-4">
          <dt>Venda</dt>
          <dd>{formatEUR(s.salePrice)}</dd>
          <dt>Compra</dt>
          <dd>− {formatEUR(v.purchasePrice)}</dd>
          <dt>Despesas descontado IVA dedutível</dt>
          <dd>− {formatEUR(s.expensesCost ?? 0)}</dd>
          <dt>IVA da viatura</dt>
          <dd>− {formatEUR(s.vatAmount)}</dd>
          <dt>Comissão líquida</dt>
          <dd>+ {formatEUR(s.commission)}</dd>
        </dl>
      </details>
    </div>
  </Panel>
  <Panel>
    <PanelHeader icon={Receipt} title="IVA associado a este negócio" />
    <dl class="sale-breakdown p-5">
      <dt>IVA da viatura — a entregar</dt>
      <dd>{formatEUR(s.vatAmount)}</dd>
      <dt>IVA da comissão — a entregar</dt>
      <dd>
        {s.commissionVat == null && hasCommission
          ? 'Por identificar (comissão histórica líquida)'
          : formatEUR(s.commissionVat ?? 0)}
      </dd>
      <dt>IVA das despesas — a deduzir</dt>
      <dd>{formatEUR(s.expensesVat ?? 0)}</dd>
      <dt>{Number(s.vatBalance ?? 0) < 0 ? 'Crédito estimado' : 'Saldo estimado a entregar'}</dt>
      <dd>{formatEUR(Math.abs(Number(s.vatBalance ?? 0)))}</dd>
    </dl>
    <p class="px-5 pb-5 text-[12px] text-[var(--color-text-muted)]">
      Configuração de gestão: IVA da viatura {isComerciante
        ? 'zero para comerciante'
        : '23/123 sobre venda menos compra'}, comissão bruta com IVA a 23% e IVA identificado nas
      despesas integralmente dedutível. O saldo de IVA já está refletido nos componentes do
      resultado.
    </p>
    {#if s.expensesVatUnknown || (hasCommission && s.commissionGross == null)}
      <p class="px-5 pb-5 text-[12px] text-[var(--color-warning)]">
        Informação fiscal incompleta. Confirme os documentos de comissão e despesas. Valores não identificados não entram no apuramento por período.
      </p>
    {/if}
  </Panel>

  <!-- Consolidated trade-in profit appears only when the sold car originally entered stock as a trade-in. It combines the original deal profit, partly retained as the car, with this sale profit to show the effective result of both deals. -->
  {#if v.sourceTradeIn?.sale && !s.cancelledAt && !v.sourceTradeIn.sale.cancelledAt}
    {@const origin = v.sourceTradeIn.sale}
    {@const originalProfit = Number(origin.realProfit)}
    {@const thisProfit = Number(s.realProfit)}
    {@const consolidated = originalProfit + thisProfit}
    <Panel>
      <PanelHeader
        icon={ArrowRightLeft}
        title="Lucro consolidado da retoma"
        meta="Ciclo completo"
      />
      <div class="p-5 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
          <a
            href={crmPath(`/vendas/${origin.id}`)}
            class="group block"
            title="Abrir a venda que originou esta retoma"
          >
            <div
              class="crm-field-caption mb-1.5 flex items-center gap-1.5"
            >
              Venda original
              <span
                class="text-[var(--color-warning)] normal-case tracking-normal opacity-0 group-hover:opacity-100 transition-opacity"
                >→</span
              >
            </div>
            <div
              class="num-value text-[20px] {originalProfit < 0
                ? 'text-[var(--color-red)]'
                : 'text-[var(--color-success)]'} group-hover:underline decoration-dotted underline-offset-4"
            >
              {formatEUR(originalProfit.toFixed(2))}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5 truncate"
            >
              {origin.vehicle.brand}
              {origin.vehicle.model} → {origin.customer.name}
            </div>
          </a>
          <div>
            <div
              class="crm-field-caption mb-1.5"
            >
              + Esta venda
            </div>
            <div
              class="num-value text-[20px] {thisProfit < 0
                ? 'text-[var(--color-red)]'
                : 'text-[var(--color-success)]'}"
            >
              {formatEUR(thisProfit.toFixed(2))}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5 truncate"
            >
              Resale do carro recebido na retoma.
            </div>
          </div>
          <div class="border-l border-[var(--color-border)] pl-5">
            <div
              class="crm-field-caption mb-1.5"
            >
              = Total do ciclo
            </div>
            <div
              class="num-value text-[28px] {consolidated < 0
                ? 'text-[var(--color-red)]'
                : 'text-[var(--color-success)]'}"
            >
              {formatEUR(consolidated.toFixed(2))}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5"
            >
              {consolidated >= 0 ? 'A retoma compensou.' : 'A retoma deu prejuízo no ciclo.'}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  {/if}

  <!-- Two-col: vehicle + customer cards -->
  <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
    <Panel>
      <PanelHeader icon={Car} title="Viatura" />
      <div class="p-5 space-y-3">
        <SpecRow label="Marca / Modelo" value={`${v.brand} ${v.model}`} />
        <SpecRow icon={Calendar} label="Ano" value={String(v.year)} />
        <SpecRow label="VIN" value={v.vin ?? '—'} />
      </div>
    </Panel>

    <Panel>
      <PanelHeader icon={UserIcon} title="Cliente" />
      <div class="p-5 space-y-3">
        <SpecRow icon={UserIcon} label="Nome" value={c.name} />
        <SpecRow icon={Tag} label="NIF" value={c.nif} />
        <SpecRow icon={UserIcon} label="Telefone" value={c.phone} />
        {#if c.email}
          <SpecRow icon={UserIcon} label="Email" value={c.email} />
        {/if}
        {#key s.id}
          <SaleOriginEditor sale={s} error={form?.attributionError} />
        {/key}
      </div>
    </Panel>
  </div>

  <!-- Show a trade-in only when this sale includes one, including its allowance and disposition. STOCK links to the new Vehicle so staff can follow the second deal through to sale. -->
  {#if t}
    <Panel>
      <PanelHeader
        icon={ArrowRightLeft}
        title="Retoma"
        meta={t.disposition === 'STOCK' ? 'NO STOCK' : 'PARA ABATE'}
      >
        {#snippet actions()}
          {#if t.disposition === 'STOCK' && t.resultingVehicleId}
            <Button variant="outline" size="sm" href={crmPath(`/viaturas/${t.resultingVehicleId}`)}>
              Ver viatura no stock
            </Button>
          {/if}
        {/snippet}
      </PanelHeader>
      <div class="p-5 space-y-5">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5 text-[14px]">
          <div>
            <div
              class="crm-field-caption mb-1"
            >
              Marca / Modelo
            </div>
            <div class="font-display font-semibold">
              {t.brand}
              {t.model}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5"
            >
              {t.year} · {FUEL_LABELS[t.fuel] ?? t.fuel} · {t.mileage.toLocaleString('pt-PT')} km
            </div>
          </div>
          <div>
            <div
              class="crm-field-caption mb-1"
            >
              Identificação
            </div>
            <div class="font-mono text-[13px] tabular-nums">
              {#if t.licensePlate}
                {t.licensePlate}
              {:else}
                <span class="text-[var(--color-text-faint)]">sem matrícula</span>
              {/if}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5 truncate"
              title={t.vin ?? ''}
            >
              {#if t.vin}
                VIN {t.vin}
              {:else}
                <span class="text-[var(--color-text-faint)]">sem VIN</span>
              {/if}
            </div>
          </div>
          <div>
            <div
              class="crm-field-caption mb-1"
            >
              Valor da retoma
            </div>
            <div class="num-value text-[20px]">
              {formatEUR(t.allowanceValue)}
            </div>
            <div
              class="font-mono text-[10.5px] tracking-[0.04em] text-[var(--color-text-muted)] mt-0.5"
            >
              {#if s.cancelledAt}
                Valor histórico atribuído à retoma nesta venda.
              {:else if t.disposition === 'STOCK'}
                Preço de compra da viatura no stock.
              {:else}
                Custo da aquisição (não afeta esta venda).
              {/if}
            </div>
          </div>
        </div>
        {#if t.notes}
          <div class="border-t border-[var(--color-border)] pt-4">
            <div
              class="crm-field-caption mb-1.5"
            >
              Notas
            </div>
            <div
              class="text-[13px] leading-relaxed text-[var(--color-text-muted)] whitespace-pre-wrap"
            >
              {t.notes}
            </div>
          </div>
        {/if}
      </div>
    </Panel>
  {/if}

  <!-- Delivery management -->

  {#if !s.cancelledAt}
    <Panel>
      <PanelHeader icon={CircleDollarSign} title="Comissão de financiamento" />
      <form
        method="POST"
        action="?/commission"
        use:enhance={() => {
          updatingCommission = true;
          return async ({ update }) => {
            try {
              await update({ reset: false });
            } finally {
              updatingCommission = false;
            }
          };
        }}
        class="p-5 space-y-3"
      >
        <div class="flex flex-wrap items-end gap-3">
          <label class="flex flex-1 min-w-0 flex-col gap-1.5">
            <span class="text-[13px] text-[var(--color-text-muted)]"
              >Comissão bruta com IVA</span
            >
            <NumericInput
              name="commission"
              unit="€"
              min={0} max={9999999999.99}
              value={form && 'commissionInput' in form
                ? String(form.commissionInput ?? '')
                : (s.commissionGross ?? '')}
              aria-describedby="commission-help"
              aria-invalid={form?.commissionError ? 'true' : undefined}
              class="h-11 w-full min-w-0 px-3 rounded-xs bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] tabular-nums"
            />
          </label>
          <Button type="submit" variant="primary" loading={updatingCommission}>
            Guardar comissão
          </Button>
        </div>
        {#if s.commissionGross == null}<input
            type="hidden"
            name="legacyNet"
            value={s.commission}
          />{/if}
        <input type="hidden" name="gross" value="true" />
        <p id="commission-help" class="text-[12px] text-[var(--color-text-muted)]">
          Introduza o bruto recebido com IVA a 23% incluído. Só o líquido entra no resultado. No
          histórico, deixe em branco para preservar a comissão líquida antiga; confirme o bruto pelo
          documento. Introduza 0 para retirar a comissão.
        </p>
        {#if form?.commissionError}<p role="alert" class="text-[13px] text-[var(--color-danger)]">
            {form.commissionError}
          </p>{:else if form?.commissionSaved}<p
            role="status"
            class="text-[13px] text-[var(--color-success)]"
          >
            Comissão guardada.
          </p>{/if}
      </form>
    </Panel>
    <Panel>
      <PanelHeader icon={Calendar} title="Entrega" />
      <form
        method="POST"
        action="?/delivery"
        use:enhance={() => {
          updatingDelivery = true;
          return async ({ result, update }) => {
            try {
              if (result.type === 'success') {
                toast.success('Entrega actualizada.');
              } else if (result.type === 'failure') {
                toast.error((result.data as { error?: string } | undefined)?.error ?? 'Falha.');
              }
              await update({ reset: false });
            } finally {
              updatingDelivery = false;
            }
          };
        }}
        class="p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
      >
        <label class="flex flex-col">
          <span
            class="crm-field-caption mb-1.5"
          >
            Estado
          </span>
          <select
            name="deliveryStatus"
            value={s.deliveryStatus}
            class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          >
            <option value="PENDING">Pendente</option>
            <option value="SCHEDULED">Agendada</option>
            <option value="DELIVERED">Entregue</option>
          </select>
        </label>
        <label class="flex flex-col">
          <span
            class="crm-field-caption mb-1.5"
          >
            Data de entrega
          </span>
          <DateInput
            name="deliveryDate"
            value={s.deliveryDate ? s.deliveryDate.slice(0, 10) : ''}
            class="h-11 px-3 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <div class="flex justify-end">
          <Button variant="primary" type="submit" loading={updatingDelivery}>
            Actualizar entrega
          </Button>
        </div>
      </form>
    </Panel>
  {/if}
  {#key s.id}<SaleInvoice sale={s}/>{/key}
  <SaleDocuments scope="sale" id={s.id}/>
  <!-- Deal timeline: stream events for the sale and linked vehicle without blocking the rest of the page. Show a skeleton while ActivityLog loads, then group entries by day using the activity page layout with icon, accent line, text, author and relative time. Header metadata shows the event count in scope. -->
  <Panel id="historico-do-negocio" class="scroll-mt-20">
    {#await data.timeline}
      <PanelHeader icon={Activity} title="Histórico do negócio" />
      <div class="p-4 space-y-2">
        {#each Array(4) as _, i (i)}
          <Skeleton width="100%" height="42px" />
        {/each}
      </div>
    {:then tl}
      <PanelHeader
        icon={Activity}
        title="Histórico do negócio"
        meta={tl._error ? undefined : `${tl.total} EVENTOS`}
      />
      {#if tl._error}
        <div class="p-5 space-y-3" role="alert">
          <p class="text-[13px] text-[var(--color-text-muted)]">{tl._error}</p>
          <ErrorRecovery status={tl._status ?? 503} />
        </div>
      {:else if tl.items.length === 0}
        <div
          class="p-8 text-center crm-field-caption"
        >
          Sem eventos registados para esta venda.
        </div>
      {:else}
        <!--
          Build date groups inline so the markup stays self-contained. The
          activity list comes pre-sorted newest-first from the API; we walk
          it once and bucket consecutive entries under the same date header.
        -->
        {@const groups = (() => {
          const out: { bucket: string; rows: typeof tl.items }[] = [];
          for (const row of tl.items) {
            const bucket = dateBucket(row.createdAt);
            const last = out[out.length - 1];
            if (last && last.bucket === bucket) last.rows.push(row);
            else out.push({ bucket, rows: [row] });
          }
          return out;
        })()}
        {#each groups as group (group.bucket)}
          <div
            class="px-5 py-2.5 crm-field-caption bg-[var(--color-bg-2)] border-y border-[var(--color-border)] flex items-center gap-2"
          >
            <span class="h-1 w-1 rounded-full bg-[var(--color-red)]"></span>
            {group.bucket}
            <span class="text-[var(--color-text-faint)]">·</span>
            <span class="num-value text-[10px]">{group.rows.length}</span>
          </div>
          <ul class="divide-y divide-[var(--color-border)]">
            {#each group.rows as item (item.id)}
              {@const style = styleFor(item.type, item.semanticAction)}
              {@const Icon = style.icon}
              {@const actorLabel = item.actor?.name ?? 'Sistema'}
              <!--
                For trade-in events, augment the second line with the car's
                identification (plate preferred, VIN fallback) and, when the
                car entered stock, deep-link to the new vehicle page so the
                dealer can jump straight to its details from the timeline.
              -->
              {@const isTradeIn = item.type === 'TRADE_IN_RECEIVED' && t !== null}
              {@const tradeInId = isTradeIn ? (t!.licensePlate ?? t!.vin) : null}
              {@const tradeInHref =
                isTradeIn && t!.disposition === 'STOCK' && t!.resultingVehicleId
                  ? crmPath(`/viaturas/${t!.resultingVehicleId}`)
                  : null}
              <li
                class="grid items-center gap-3 md:gap-4 px-5 py-3 grid-cols-[36px_1.5px_1fr_auto] md:grid-cols-[36px_1.5px_1fr_auto_auto] {tradeInHref
                  ? 'hover:bg-[color-mix(in_oklab,var(--color-warning)_6%,transparent)] transition-colors'
                  : ''}"
              >
                <span
                  class="inline-flex items-center justify-center h-9 w-9 rounded-full"
                  style="background: color-mix(in oklab, {style.color} 12%, transparent);"
                >
                  <Icon class="h-4 w-4" style="color: {style.color};" />
                </span>
                <span class="block h-7 w-[1.5px]" style="background: {style.color}; opacity: 0.55;"
                ></span>
                <div class="min-w-0">
                  {#if tradeInHref}
                    <!--
                      Whole text block is the link target so any click on
                      the message or the identifier navigates to the car.
                    -->
                    <a
                      href={tradeInHref}
                      class="block group/tradein"
                      title="Ver detalhes do carro recebido na retoma"
                    >
                      <div
                        class="text-[14px] text-[var(--color-text)] truncate group-hover/tradein:text-[var(--color-warning)] transition-colors"
                      >
                        {item.message}
                      </div>
                      <div
                        class="text-xs text-[var(--color-text-muted)] mt-0.5 flex items-center gap-2 flex-wrap"
                      >
                        <span>{style.label}</span>
                        {#if tradeInId}
                          <span class="text-[var(--color-text-faint)]">·</span>
                          <span class="tracking-[0.18em] text-[var(--color-text-muted)]">
                            {tradeInId}
                          </span>
                        {/if}
                        <span class="text-[var(--color-text-faint)]">·</span>
                        <span class="text-[var(--color-warning)] normal-case tracking-normal">
                          ver viatura →
                        </span>
                      </div>
                    </a>
                  {:else}
                    <div class="text-[14px] text-[var(--color-text)] truncate">
                      {item.message}
                    </div>
                    <div
                      class="text-xs text-[var(--color-text-muted)] mt-0.5 flex items-center gap-2 flex-wrap"
                    >
                      <span>{style.label}</span>
                      {#if isTradeIn && tradeInId}
                        <span class="text-[var(--color-text-faint)]">·</span>
                        <span class="tracking-[0.18em] text-[var(--color-text-muted)]">
                          {tradeInId}
                        </span>
                      {/if}
                    </div>
                  {/if}
                </div>
                <span
                  class="hidden md:flex text-xs text-[var(--color-text-muted)] items-center gap-1.5"
                  title={`Por ${actorLabel}`}
                >
                  <UserIcon class="h-3 w-3 opacity-70" />
                  {actorLabel}
                </span>
                <span
                  class="num-value text-[11px] text-[var(--color-text-faint)] text-right min-w-[60px]"
                >
                  {relativeTime(item.createdAt)}
                </span>
              </li>
            {/each}
          </ul>
        {/each}
      {/if}
      {#if !tl._error && tl.total > 0}
        <Pagination
          currentPage={tl.page}
          totalPages={tl.pageCount}
          total={tl.total}
          pageSize={tl.pageSize}
          pageParam="activityPage"
          anchor="historico-do-negocio"
          label="Paginação do histórico do negócio"
        />
      {/if}
    {/await}
  </Panel>
</section>

<style>
  .sale-result {
    font-size: clamp(24px, 5vw, 32px);
    overflow-wrap: anywhere;
  }
  .sale-breakdown {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 38%);
    column-gap: 14px;
    font-size: 13px;
  }
  .sale-breakdown :is(dt, dd) {
    padding-block: 8px;
    border-bottom: 1px solid var(--color-border);
    overflow-wrap: anywhere;
  }
  .sale-breakdown dt {
    color: var(--color-text-muted);
  }
  .sale-breakdown dd {
    text-align: right;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .sale-breakdown :nth-last-child(-n + 2) {
    border-bottom: 0;
  }
  @media (max-width: 480px) {
    .sale-breakdown {
      grid-template-columns: minmax(0, 1fr) minmax(0, 42%);
    }
  }
</style>
