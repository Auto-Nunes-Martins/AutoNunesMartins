<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { useClerkContext } from 'svelte-clerk';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import PageDate from '$lib/components/brand/PageDate.svelte';
  import CrmVersionBadge from '$lib/components/brand/CrmVersionBadge.svelte';
  import KPICard from '$lib/components/brand/KPICard.svelte';
  // Hand-drawn icons matching the index.html prototype's `I.*` library.
  import BrandCar from '$lib/components/brand/icons/BrandCar.svelte';
  import BrandReceipt from '$lib/components/brand/icons/BrandReceipt.svelte';
  import BrandChart from '$lib/components/brand/icons/BrandChart.svelte';
  import BrandGauge from '$lib/components/brand/icons/BrandGauge.svelte';
  import BrandPlus from '$lib/components/brand/icons/BrandPlus.svelte';
  import { Wallet } from 'lucide-svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import SmartAlertsBanner from '$lib/components/dashboard/SmartAlertsBanner.svelte';
  import VatSummary from '$lib/components/dashboard/VatSummary.svelte';
  import SalesChart from '$lib/components/dashboard/SalesChart.svelte';
  import BestSellers from '$lib/components/dashboard/BestSellers.svelte';
  import StockAgingTable from '$lib/components/dashboard/StockAgingTable.svelte';
  import TodayTasks from '$lib/components/dashboard/TodayTasks.svelte';
  import RecentActivityFeed from '$lib/components/dashboard/RecentActivityFeed.svelte';
  import FeaturedVehicleHero from '$lib/components/dashboard/FeaturedVehicleHero.svelte';
  import { formatCompactEUR, formatGreeting, formatEUR } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const ctx = useClerkContext();
  const today = new Date();
  const greeting = $derived(formatGreeting(today));
  // Greeting name resolution order:
  //   1. Clerk `username` (preferred — the handle the user chose explicitly)
  //   2. Clerk `firstName`
  //   3. First word of Clerk `fullName` ONLY when it contains a space
  //      (so an email-derived single-token "fullName" doesn't show up as a
  //      pseudo-name)
  //   4. First word of Prisma User.name when it contains a space
  //   5. Empty (the greeting renders without a name)
  const firstName = $derived.by(() => {
    const u = ctx.user;
    if (u?.username) return u.username;
    if (u?.firstName) return u.firstName;
    if (u?.fullName && u.fullName.includes(' ')) return u.fullName.split(' ')[0]!;
    const prismaName = data.currentUser?.name;
    if (prismaName && prismaName.includes(' ')) return prismaName.split(' ')[0]!;
    return '';
  });
</script>

<svelte:head>
  <title>Dashboard · Auto Nunes Martins</title>
</svelte:head>

<section class="dashboard">
  <header class="dashboard-heading">
    <div class="dashboard-meta">
      <PageDate date={today} />
      <CrmVersionBadge />
    </div>
    <PageTitle variant="greeting" text={firstName ? `${greeting}, ` : `${greeting}!`} accent={firstName ? `${firstName}!` : ''} />

    <!--
      Action buttons are desktop-only. On mobile the topbar already carries
      the icon-only red `+` CTA for adding a vehicle, and a one-tap Exportar
      on a phone is rare enough to not warrant the row space.
    -->
    <div class="hidden md:flex items-center gap-2 flex-shrink-0">
      <!-- Export menu with no default format: the user selects CSV or PDF.
           /dashboard/export produces an executive snapshot of KPIs and aggregates
           for the last twelve months, top sellers and active alerts. -->
      <ExportMenu baseHref={crmPath('/dashboard/export')} size="md" />
      <Button href={crmPath('/viaturas/nova')}>
        <BrandPlus class="h-4 w-4" />
        Adicionar viatura
      </Button>
    </div>
  </header>

  <!-- Streamed dashboard -->
  <!-- The showcase is already available in SSR; keep it mounted while metrics stream. -->
  <FeaturedVehicleHero highlights={data.highlights}>
    {#snippet metrics()}
      {#await data.dashboard then result}
        {#if result.kind === 'ok'}
          <span
            ><strong>{result.payload.kpis.vendasMes.count}</strong><small>Vendas · Mês</small></span
          >
          {@const revenue = formatCompactEUR(result.payload.salesChart.ytdRevenue)}
          <span
            ><strong>{revenue.value}{revenue.suffix ?? ''}</strong><small>Faturação YTD</small
            ></span
          >
        {/if}
      {/await}
    {/snippet}
  </FeaturedVehicleHero>
  {#await data.dashboard}
    <!-- Skeleton state -->
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
      {#each Array(5) as _, i (i)}
        <Panel>
          <div class="p-4 space-y-3 aspect-square md:aspect-auto">
            <Skeleton width="60%" height="10px" />
            <Skeleton width="80%" height="28px" />
            <Skeleton width="50%" height="10px" />
          </div>
        </Panel>
      {/each}
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-8">
        <Panel>
          <div class="p-4">
            <Skeleton height="220px" />
          </div>
        </Panel>
      </div>
      <div class="lg:col-span-4">
        <Panel>
          <div class="p-4">
            <Skeleton height="220px" />
          </div>
        </Panel>
      </div>
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-7">
        <Panel><div class="p-5"><Skeleton height="360px" /></div></Panel>
      </div>
      <div class="lg:col-span-5">
        <TodayTasks pending currentUserId={data.currentUser?.id ?? null} />
      </div>
    </div>
  {:then result}
    {#if result.kind === 'error'}
      <InlineNotice title={result.message} />
    {:else}
      {@const d = result.payload}

      <!-- Smart Alerts banner (renders only when there's something to alert about) -->
      <SmartAlertsBanner alerts={d.alerts} />

      <!-- Compact monthly measures share a grid that adapts to the available width. -->
      {@const faturacao = formatCompactEUR(d.kpis.faturacaoMes.current)}
      {@const lucro = formatCompactEUR(d.kpis.lucroMes.current)}
      {@const comissoes = formatCompactEUR(d.kpis.comissoesMes.current)}
      {@const hasComissoes =
        Number(d.kpis.comissoesMes.current) > 0 ||
        Number(d.kpis.comissoesMes.previous) > 0 ||
        d.kpis.sparklines.comissoes.some((v) => v > 0)}
      <section class="overview" aria-labelledby="monthly-overview">
        <h2 id="monthly-overview">Resumo do mês</h2>
        <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KPICard
          icon={BrandCar}
          label="Vendas"
          value={String(d.kpis.vendasMes.count)}
          suffix="un"
          deltaPct={d.kpis.vendasMes.deltaPct}
          sparkline={d.kpis.sparklines.vendas}
        />
        <KPICard
          icon={BrandReceipt}
          label="Faturação"
          value={faturacao.value}
          suffix={faturacao.suffix}
          deltaPct={d.kpis.faturacaoMes.deltaPct}
          sparkline={d.kpis.sparklines.faturacao}
        />
        <KPICard
          icon={BrandChart}
          label="Lucro das vendas"
          value={lucro.value}
          suffix={lucro.suffix}
          deltaPct={d.kpis.lucroMes.deltaPct}
          sparkline={d.kpis.sparklines.lucro}
        />
        <KPICard
          icon={BrandReceipt}
          label="Comissões"
          value={hasComissoes ? comissoes.value : '—'}
          suffix={hasComissoes ? comissoes.suffix : undefined}
          deltaPct={hasComissoes ? d.kpis.comissoesMes.deltaPct : null}
          deltaCaption="comissão líquida · IVA separado"
          sparkline={hasComissoes ? d.kpis.sparklines.comissoes : undefined}
        />
        <KPICard
          icon={BrandGauge}
          label="Margem média"
          value={d.kpis.margemMedia.current !== null ? d.kpis.margemMedia.current.toFixed(1) : '—'}
          suffix={d.kpis.margemMedia.current !== null ? '%' : undefined}
          deltaPct={d.kpis.margemMedia.deltaPct}
          sparkline={d.kpis.sparklines.margem}
        />
        </div>
      </section>

      <section class="dashboard-grid" aria-label="Desempenho de vendas">
        <SalesChart data={d.salesChart} />
        <BestSellers items={d.bestSellers} />
      </section>

      <section class="overview" aria-labelledby="dashboard-finance">
        <h2 id="dashboard-finance">Finanças</h2>
        <div class="dashboard-grid finance-grid" class:without-vat={!d.fiscalVat}>
          {#if d.fiscalVat}<VatSummary data={d.fiscalVat} monthKeys={d.salesChart.monthKeys} />{/if}
          <Panel>
            <PanelHeader icon={Wallet} title="Resultado do mês" wrapTitle>
              {#snippet actions()}<Button href={crmPath('/financeiro')} variant="outline" size="sm">Ver Finanças</Button>{/snippet}
            </PanelHeader>
            <div class="finance-result">
              <p class="crm-field-caption">Resultado após despesas</p>
              <strong class="num-value finance-value {Number(d.kpis.resultadoAposDespesasMes.current) < 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}">
                {formatEUR(d.kpis.resultadoAposDespesasMes.current)}
              </strong>
              <dl class="finance-cost">
                <dt>Despesas operacionais</dt>
                <dd class="num-value">{formatEUR(d.kpis.despesasOperacionaisMes.current)}</dd>
              </dl>
              <details>
                <summary class="crm-text-disclosure">Como é calculado</summary>
                <p class="mt-3 text-xs leading-relaxed text-[var(--color-text-muted)]">
                  Lucro das vendas menos despesas operacionais registadas no mês. O lucro das vendas
                  já inclui custos das viaturas e comissões. O valor exclui reembolsos por regularizar
                  e serve para acompanhar o resultado de gestão do mês.
                </p>
              </details>
            </div>
          </Panel>
        </div>
      </section>

      <section class="overview" aria-labelledby="dashboard-followup">
        <h2 id="dashboard-followup">Acompanhamento</h2>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 min-w-0">
            <StockAgingTable items={d.stockAged} />
          </div>
          <div class="lg:col-span-5 min-w-0">
            <TodayTasks items={d.todayTasks} currentUserId={data.currentUser?.id ?? null} />
          </div>
        </div>
        <RecentActivityFeed dashboard items={d.recentActivity} />
      </section>
    {/if}
  {/await}
</section>

<style>
  .dashboard {
    display: grid;
    gap: clamp(20px, 2.4vw, 36px);
    padding-block: 24px 48px;
  }
  @media (min-width: 768px) {
    .dashboard {
      padding-block-start: calc(var(--crm-desktop-meta-offset) - 4px);
    }
  }
  .dashboard-heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    gap: 6px 24px;
    min-width: 0;
    padding-block: 4px 14px;
    border-bottom: 1px solid var(--color-border);
  }
  .dashboard-heading :global(h1) {
    font-size: clamp(26px, 4vw, 48px);
    line-height: 1.05;
    overflow-wrap: anywhere;
  }
  .dashboard-meta {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px 10px;
  }
  .overview {
    display: grid;
    gap: 18px;
    min-width: 0;
  }
  .overview h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 650 19px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  .overview h2::before {
    content: '';
    flex: 0 0 3px;
    height: .9em;
    border-radius: 2px;
    background: var(--color-red);
  }
  .overview h2::after {
    content: '';
    flex: 1;
    height: 1px;
    margin-inline-start: 4px;
    background: var(--color-border);
  }
  .dashboard-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(16px, 2vw, 26px);
    align-items: start;
  }
  .dashboard-grid > :global(*) { min-width: 0; }
  .finance-grid.without-vat { max-width: 540px; }
  .finance-result { padding: 18px 20px; }
  .finance-value {
    display: block;
    margin: 3px 0 15px;
    font-size: clamp(26px, 3vw, 36px);
    overflow-wrap: anywhere;
  }
  .finance-cost {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
    padding-block: 10px 12px;
    margin-bottom: 10px;
    border-block: 1px solid var(--color-border);
    font-size: 13px;
  }
  .finance-cost dt { color: var(--color-text-muted); }
  @media (min-width: 768px) {
    .dashboard-heading { grid-template-columns: minmax(0, 1fr) auto; }
  }
  @media (min-width: 1160px) {
    .dashboard-grid {
      grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr);
    }
    .finance-grid.without-vat { grid-template-columns: minmax(0, 1fr); }
  }
</style>
