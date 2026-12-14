<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { useClerkContext } from 'svelte-clerk';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import PageDate from '$lib/components/brand/PageDate.svelte';
  import CrmVersionBadge from '$lib/components/brand/CrmVersionBadge.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import BusinessOverview from '$lib/components/dashboard/BusinessOverview.svelte';
  import StockSummary from '$lib/components/dashboard/StockSummary.svelte';
  import { performanceFor, periods, type Period } from '$lib/components/dashboard/performance';
  import SmartAlertsBanner from '$lib/components/dashboard/SmartAlertsBanner.svelte';
  import StockAgingTable from '$lib/components/dashboard/StockAgingTable.svelte';
  import TodayTasks from '$lib/components/dashboard/TodayTasks.svelte';
  import ActivityTimeline from '$lib/components/dashboard/ActivityTimeline.svelte';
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
  const areas = [
    ['resumo', 'Resumo'],
    ['financas', 'Finanças'],
    ['stock', 'Stock'],
    ['dia', 'Dia a dia'],
  ] as const;
  function goToSection(id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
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

    {#if report}
      <nav aria-label="Secções da dashboard">
        {#each areas as [id, name]}
          <button onclick={() => goToSection(id)} aria-controls={id}>{name}</button>
        {/each}
      </nav>
    {/if}
    {#if data.access?.dashboard === 'full'}
      <div class="download">
        <ExportMenu baseHref={crmPath('/dashboard/export')} size="md" label="Exportar · 12 meses" />
      </div>
    {/if}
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
    <section class="personal">
      <h2>O meu mês</h2>
      <p>Vendas registadas por mim</p>
      <strong>{data.dashboard.payload.salesCount}</strong>
    </section>
  {:else}
    {@const d = data.dashboard.payload}

    <!-- Smart Alerts banner (renders only when there's something to alert about) -->
    <SmartAlertsBanner alerts={d.alerts} />

    {#if report}
      <BusinessOverview {report} data={d} onPeriod={(next) => (period = next)} />
    {/if}
    <section class="area" id="stock" tabindex="-1">
      <h2>Stock <span>Hoje</span></h2>
      <div class="inventory" class:single={!d.analytics}>
        {#if d.analytics}<StockSummary stock={d.analytics.stock} />{/if}
        <StockAgingTable
          items={d.stockAged}
          threshold={d.alerts.stockAgingDays}
          total={d.alerts.stockAged}
        />
      </div>
    </section>
  {/if}
  {#if data.dashboard.kind !== 'error'}
    <section class="area" id="dia" tabindex="-1">
      <h2>Dia a dia</h2>
      <div class="daily">
        <TodayTasks
          items={data.dashboard.payload.todayTasks}
          currentUserId={data.currentUser?.id ?? null}
        />
        <ActivityTimeline items={data.dashboard.payload.recentActivity} />
      </div>
    </section>
  {/if}
</section>

<style>
  .dashboard {
    --dash-gap: clamp(12px, 1.35vw, 22px);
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
    grid-template-columns: minmax(0, 1fr) auto;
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
  .dashboard :global(.overview h2),
  .area h2,
  .personal h2 {
    font: 700 clamp(21px, 1.8vw, 26px)/1.25 var(--font-sans);
    letter-spacing: -0.04em;
  }
  .area {
    container: area / inline-size;
    min-width: 0;
  }
  .area h2 {
    margin-bottom: var(--dash-gap);
    display: flex;
    align-items: baseline;
    gap: 12px;
  }
  .area h2 span,
  .personal p {
    font: 500 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    letter-spacing: normal;
  }
  .daily,
  .inventory {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--dash-gap);
    align-items: start;
  }
  .inventory {
    grid-template-columns: minmax(320px, 0.85fr) minmax(0, 1.3fr);
  }
  .single {
    grid-template-columns: minmax(0, 1fr);
  }
  .personal {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
  }
  .personal h2 {
    margin-right: auto;
  }
  .personal strong {
    font: 700 26px/1.3 var(--font-sans);
  }
  @container area (width < 820px) {
    .daily,
    .inventory {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .dashboard :global(.overview),
  .area {
    scroll-margin-block-start: 18px;
    outline: none;
  }
  nav {
    grid-column: 1/-1;
    display: flex;
    align-items: center;
    gap: 3px;
    flex-wrap: wrap;
    margin-left: -9px;
    margin-top: 8px;
  }
  nav button {
    position: relative;
    padding: 0 10px;
    min-height: 40px;
    font: 550 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    border-radius: 6px;
    box-shadow: none;
  }
  nav button:hover,
  nav button:focus-visible {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  nav button:active {
    background: var(--color-interaction-active);
  }
  .download {
    grid-row: 2;
    grid-column: 2;
  }
  @media (min-width: 1220px) {
    .dashboard-heading {
      grid-template-columns: minmax(0, 1fr) auto auto;
    }
    nav {
      grid-column: 2;
      grid-row: 2;
      margin: 0;
    }
    .download {
      grid-column: 3;
    }
  }
  @media (max-width: 767px) {
    .download {
      display: none;
    }
    nav {
      margin-left: 0;
      justify-content: space-between;
    }
    nav button {
      font-size: clamp(12px, 3.2vw, 14px);
      padding: 0 3px;
      min-height: 44px;
    }
    .dashboard-heading {
      padding-bottom: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    nav button {
      transition:
        background-color 170ms,
        color 170ms;
    }
  }
</style>
