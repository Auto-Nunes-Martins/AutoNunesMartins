<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { useClerkContext } from 'svelte-clerk';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import PageDate from '$lib/components/brand/PageDate.svelte';
  import CrmVersionBadge from '$lib/components/brand/CrmVersionBadge.svelte';
  import KPICard from '$lib/components/brand/KPICard.svelte';
  import BrandCar from '$lib/components/brand/icons/BrandCar.svelte';
  import BrandPlus from '$lib/components/brand/icons/BrandPlus.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import BusinessOverview from '$lib/components/dashboard/BusinessOverview.svelte';
  import StockSummary from '$lib/components/dashboard/StockSummary.svelte';
  import { performanceFor, periods, type Period } from '$lib/components/dashboard/performance';
  import SmartAlertsBanner from '$lib/components/dashboard/SmartAlertsBanner.svelte';
  import StockAgingTable from '$lib/components/dashboard/StockAgingTable.svelte';
  import TodayTasks from '$lib/components/dashboard/TodayTasks.svelte';
  import RecentActivityFeed from '$lib/components/dashboard/RecentActivityFeed.svelte';
  import FeaturedVehicleHero from '$lib/components/dashboard/FeaturedVehicleHero.svelte';
  import { formatGreeting } from '$lib/utils/format';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let period = $state<Period>('six');
  export const snapshot = {
    capture: () => period,
    restore: (saved: Period) => {
      period = saved;
    },
  };
  const compact = new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    notation: 'compact',
    maximumFractionDigits: 2,
  });
  const report = $derived(
    data.dashboard.kind === 'ok' ? performanceFor(data.dashboard.payload, period) : null,
  );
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
    <PageTitle
      text={firstName ? `${greeting}, ` : `${greeting}!`}
      accent={firstName ? `${firstName}!` : ''}
    />

    <!--
      Action buttons are desktop-only. On mobile the topbar already carries
      the icon-only red `+` CTA for adding a vehicle, and a one-tap Exportar
      on a phone is rare enough to not warrant the row space.
    -->
    <div class="hidden md:flex items-center gap-2 flex-shrink-0">
      <!-- Export menu with no default format: the user selects CSV or PDF.
           /dashboard/export produces an executive snapshot of KPIs and aggregates
           for the last twelve months, top sellers and active alerts. -->
      {#if data.access?.dashboard === 'full'}<ExportMenu
          baseHref={crmPath('/dashboard/export')}
          size="md"
          label="Exportar · 12 meses"
        />{/if}
      {#if data.access?.createVehicle}<Button href={crmPath('/viaturas/nova')}>
          <BrandPlus class="h-4 w-4" />
          Adicionar viatura
        </Button>{/if}
    </div>
  </header>

  <FeaturedVehicleHero canManage={!!data.access?.editCatalog} highlights={data.highlights}>
    {#snippet metrics()}
      {#if report}
        <span
          ><strong>{report.current.count}</strong><small
            >Vendas · {periods.find(([key]) => key === period)?.[1]}</small
          ></span
        >
        <span
          ><strong>{compact.format(report.current.revenue)}</strong><small>Faturação</small></span
        >
      {/if}
    {/snippet}
  </FeaturedVehicleHero>
  {#if data.dashboard.kind === 'error'}
    <InlineNotice title={data.dashboard.message} />
  {:else if data.dashboard.kind === 'personal'}
    <section class="overview" aria-labelledby="personal-title">
      <h2 id="personal-title">O meu mês</h2>
      <div class="grid gap-4 md:grid-cols-2">
        <KPICard
          icon={BrandCar}
          label="Vendas registadas por mim"
          value={String(data.dashboard.payload.salesCount)}
        />
        <TodayTasks items={data.dashboard.payload.todayTasks} currentUserId={data.currentUser.id} />
      </div>
    </section>
    <RecentActivityFeed dashboard items={data.dashboard.payload.recentActivity} />
  {:else}
    {@const d = data.dashboard.payload}

    <!-- Smart Alerts banner (renders only when there's something to alert about) -->
    <SmartAlertsBanner alerts={d.alerts} />

    {#if report}
      <BusinessOverview {report} data={d} onPeriod={(next) => (period = next)} />
    {/if}
    <section class="overview" aria-labelledby="dashboard-followup">
      <h2 id="dashboard-followup">Acompanhamento · Hoje</h2>
      {#if d.analytics}<StockSummary stock={d.analytics.stock} />{/if}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 min-w-0">
          <StockAgingTable
            items={d.stockAged}
            threshold={d.alerts.stockAgingDays}
            total={d.alerts.stockAged}
          />
        </div>
        <div class="lg:col-span-5 min-w-0">
          <TodayTasks items={d.todayTasks} currentUserId={data.currentUser?.id ?? null} />
        </div>
      </div>
      <RecentActivityFeed dashboard items={d.recentActivity} />
    </section>
  {/if}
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
    font: 700 21px/1.3 var(--font-sans);
    letter-spacing: -0.04em;
  }
  .dashboard {
    grid-template-columns: minmax(0, 1fr);
  }
  .dashboard-heading :global(h1 span) {
    color: var(--color-red-soft);
  }
  @media (min-width: 900px) {
    .dashboard-heading {
      grid-template-columns: minmax(0, 1fr) auto;
    }
  }
</style>
