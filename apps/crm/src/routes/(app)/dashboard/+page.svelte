<script lang="ts">
  import '$lib/components/dashboard/layouts/motion.css';
  import { drawOnArrival } from '$lib/components/dashboard/arrival';
  import '$lib/components/dashboard/layouts/pulso.css';
  import '$lib/components/dashboard/layouts/panorama.css';
  import '$lib/components/dashboard/layouts/cockpit.css';
  import '$lib/components/dashboard/layouts/galeria.css';
  import '$lib/components/dashboard/layouts/agenda.css';

  import { captureView } from '$lib/interactions/captureView';
  import { crmPath } from '$lib/paths';
  import { brand } from '$lib/brand/config';
  import { invalidate } from '$app/navigation';
  import { tick, untrack } from 'svelte';
  import { resolveLayout, layoutCookie, type LayoutId } from '$lib/components/dashboard/layouts';
  import DashboardPicker from '$lib/components/dashboard/DashboardPicker.svelte';
  import MonthTrack from '$lib/components/dashboard/MonthTrack.svelte';
  import Telemetry from '$lib/components/dashboard/Telemetry.svelte';
  import MonthlyPulse from '$lib/components/dashboard/MonthlyPulse.svelte';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { ArrowUp, CalendarCheck, CarFront, ChartNoAxesCombined, Wallet } from 'lucide-svelte';
  import MonthlySnapshot from '$lib/components/dashboard/MonthlySnapshot.svelte';
  import ReceiptSummary from '$lib/components/dashboard/ReceiptSummary.svelte';
  import OpportunitySummary from '$lib/components/dashboard/OpportunitySummary.svelte';
  import Workday from '$lib/components/dashboard/Workday.svelte';
  import DashboardWelcome from '$lib/components/dashboard/DashboardWelcome.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import BusinessOverview from '$lib/components/dashboard/BusinessOverview.svelte';
  import StockSummary from '$lib/components/dashboard/StockSummary.svelte';
  import { performanceFor, type Metric, type Period } from '$lib/components/dashboard/performance';
  import SmartAlertsBanner from '$lib/components/dashboard/SmartAlertsBanner.svelte';
  import StockAgingTable from '$lib/components/dashboard/StockAgingTable.svelte';
  import TodayTasks from '$lib/components/dashboard/TodayTasks.svelte';
  import ActivityTimeline from '$lib/components/dashboard/ActivityTimeline.svelte';
  import { PUBLIC_BACKEND_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import CompareHighlights from '$lib/components/dashboard/CompareHighlights.svelte';
  import FeaturedVehicleHero from '$lib/components/dashboard/FeaturedVehicleHero.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  let period = $state<Period>('six');
  export const snapshot = {
    capture: () => ({ period, selectedHighlight, alternateHighlight, pairOnly }),
    restore: (
      saved:
        | Period
        | {
            period: Period;
            selectedHighlight?: string;
            alternateHighlight?: string;
            pairOnly?: boolean;
          },
    ) => {
      if (typeof saved === 'string') {
        period = saved;
        return;
      }
      period = saved.period;
      pairOnly = saved.pairOnly === true;
      // Only ids still present in the authenticated response can be selected.
      selectedHighlight = data.highlights.find((item) => item.id === saved.selectedHighlight)?.id;
      alternateHighlight = data.highlights.find((item) => item.id === saved.alternateHighlight)?.id;
    },
  };
  const report = $derived(
    data.dashboard.kind === 'ok' ? performanceFor(data.dashboard.payload, period) : null,
  );
  let localClock = $state(untrack(() => data.dayStart));
  $effect(() => {
    localClock = Date.now();
    const timer = setInterval(() => (localClock = Date.now()), 60000);
    return () => clearInterval(timer);
  });
  const hour = $derived(
    Number(
      new Intl.DateTimeFormat('pt-PT', {
        timeZone: 'Europe/Lisbon',
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(localClock),
    ),
  );
  // Preserve the selected vehicle when returning from the daily overview.
  let selectedHighlight = $state<string>();
  let alternateHighlight = $state<string>();
  let pairOnly = $state(false);
  const name = $derived(data.currentUser?.name?.trim().split(/\s+/)[0]);
  const greeting = $derived(
    hour < 6 || hour >= 20 ? 'Boa noite' : hour < 13 ? 'Bom dia' : 'Boa tarde',
  );
  const shortcuts = [
    ['dia', 'Tarefas', CalendarCheck],
    ['stock', 'Stock', CarFront],
    ['resumo', 'Desempenho', ChartNoAxesCombined],
    ['financas', 'Finanças', Wallet],
  ] as const;
  // Keep the user's choice through data refreshes. The server reads this small
  // preference on navigation, so the first frame already has the right layout.
  let view = $state<LayoutId>(
    untrack(() => resolveLayout(data.initialLayout, data.dashboard.kind === 'personal').id),
  );
  const variant = $derived(resolveLayout(view));
  // Match photos already on this dashboard. An event must never trigger
  // a request for a vehicle that isn't part of the current user's view.
  const eventPhotos = $derived.by(() => {
    const photos = new Map<string, string>();
    if (view === 'galeria') {
      if (data.dashboard.kind === 'ok')
        for (const v of data.dashboard.payload.stockAged) {
          if (v.thumbnailUrl) photos.set(v.id, v.thumbnailUrl);
        }
      for (const row of data.highlights) {
        const src = row.vehicle.photos[row.photoIndex];
        if (src) photos.set(row.id, publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, src, 320));
      }
    }
    return photos;
  });
  let dashboard: HTMLElement;
  let revision = 0;
  let afterCosts = $state(false);
  let pinnedMonth = $state('');
  // A new selection downstream should follow us back to the cover.
  // Browsing the cover alone does not navigate away from a day under review.
  let monthCursor = $state('');
  const contextMonth = $derived(pinnedMonth.slice(0, 7) || (report?.daily ? report.months[0] : ''));
  $effect(() => {
    if (contextMonth) monthCursor = contextMonth;
  });
  let refreshing = $state(false);
  async function refreshOverview() {
    if (refreshing) return;
    refreshing = true;
    try {
      await invalidate('crm:overview');
    } finally {
      refreshing = false;
    }
  }
  let metric = $state<Metric>('revenue');
  const blocks = $derived(
    data.dashboard.kind === 'ok' ? variant.blocks : (['day', 'operations'] as const),
  );
  const cockpit = $derived(
    view === 'cockpit' && data.dashboard.kind === 'ok' && !!data.dashboard.payload.analytics,
  );
  let compact = $state(false);
  let station = $state('dia');
  let stationSwitch: HTMLElement | undefined = $state();
  // Keep the command strip and the subject of the action in view. Off-stage
  // modules remain mounted, so switching is safe during a task write.
  async function switchStation(id: string, focus = false) {
    if (!cockpit) return;
    transition?.skipTransition();
    dashboard.removeAttribute('data-switching');
    const run = ++revision;
    const bringToTop =
      stationSwitch && stationSwitch.getBoundingClientRect().top > innerHeight * 0.45;
    station = id;
    await tick();
    if (run !== revision || !cockpit) return;
    const target = document.getElementById(id === 'stock' ? 'operacao' : id);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (focus) target?.focus({ preventScroll: true });
    if (bringToTop || focus)
      stationSwitch?.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
    if (reduced || !target) return;
    for (const animation of target.getAnimations())
      if (animation.id === 'station') animation.cancel();
    target.animate(
      [
        { opacity: 0.25, translate: '0 9px' },
        { opacity: 1, translate: '0 0' },
      ],
      { id: 'station', duration: 430, easing: 'cubic-bezier(.18,.75,.22,1)' },
    );
  }
  const areas = $derived.by(() => {
    const order = blocks.flatMap((block) =>
      block === 'day' ? [0] : block === 'operations' ? [1] : [2, 3],
    );
    return order.map((i) => shortcuts[i]!);
  });
  let transition: ViewTransition | undefined;
  async function changeView(next: LayoutId) {
    const run = ++revision;
    transition?.skipTransition();
    if (view === next) {
      dashboard.removeAttribute('data-switching');
      transition = undefined;
      return;
    }
    const update = async () => {
      if (run !== revision || !dashboard?.isConnected) return;
      await applyLayout(next, run);
    };
    if (
      typeof document.startViewTransition !== 'function' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      await update();
      return;
    }
    const root = dashboard;
    root.setAttribute('data-switching', '');
    try {
      const motion = captureView(root, update);
      transition = motion;
      await motion.finished;
    } finally {
      if (run === revision || !root.isConnected) {
        root.removeAttribute('data-switching');
        transition = undefined;
      }
    }
  }
  async function applyLayout(next: LayoutId, run: number) {
    const anchor =
      docked && !cockpit && next !== 'cockpit' ? document.getElementById(section) : null;
    const before = anchor?.getBoundingClientRect().top;
    const resetTop = docked && !anchor;
    view = next;
    try {
      document.cookie =
        layoutCookie(data.currentUser?.id ?? data.clerkUserId) +
        '=' +
        next +
        '; Path=' +
        crmPath('/dashboard') +
        '; Max-Age=31536000; SameSite=Lax' +
        (location.protocol === 'https:' ? '; Secure' : '');
    } catch {
      /* A blocked preference must not block switching. */
    }
    await tick();
    if (run !== revision || !dashboard?.isConnected) return;
    if (resetTop) window.scrollTo({ top: 0, behavior: 'instant' });
    if (anchor && before != null) {
      const current = document.getElementById(anchor.id);
      if (current)
        window.scrollBy({ top: current.getBoundingClientRect().top - before, behavior: 'instant' });
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const targets = dashboard.querySelectorAll<HTMLElement>(
        ':scope > :not(.intro),:scope > .intro:not(.docked) .welcome',
      );
      let n = 0;
      for (const panel of targets) {
        const bounds = panel.getBoundingClientRect();
        if (!bounds.height || bounds.bottom < 0 || bounds.top > innerHeight) continue;
        for (const animation of panel.getAnimations())
          if (animation.id === 'layout-arrival') animation.cancel();
        const direction =
          next === 'panorama'
            ? '-14px 0'
            : next === 'agenda'
              ? '0 -9px'
              : next === 'galeria'
                ? '0 16px'
                : '0 9px';
        panel.animate(
          [
            { opacity: 0.4, translate: direction },
            { opacity: 1, translate: '0 0' },
          ],
          {
            id: 'layout-arrival',
            fill: 'backwards',
            duration: 560,
            delay: Math.min(3, n++) * 50,
            easing: 'cubic-bezier(.2,.8,.2,1)',
          },
        );
      }
    }
  }
  async function exploreMonth(key: string, measure: Metric) {
    metric = measure;
    const source = data.dashboard;
    const series =
      source.kind === 'ok' && source.payload.analytics ? source.payload.salesChart.monthKeys : [];
    period = key === series.at(-1) ? 'month' : key === series.at(-2) ? 'last' : 'all';
    pinnedMonth = period === 'all' ? key : '';
    await tick();
    goToSection('resumo');
  }
  async function jump(id: string, measure?: Metric) {
    if (measure) metric = measure;
    if (id === 'margem') {
      period = 'month';
      pinnedMonth = '';
      afterCosts = false;
      if (cockpit) {
        dashboard.removeAttribute('data-switching');
        transition?.skipTransition();
        ++revision;
        station = 'financas';
      }
      await tick();
      const target = document.getElementById('margem');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({
        block: cockpit ? 'start' : 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      return;
    }
    if (id === 'financas' || (cockpit && id === 'resumo')) {
      period = 'month';
      pinnedMonth = '';
      await tick();
    }
    goToSection(id);
  }
  let docked = $state(false);
  let section = $state('');
  function trackPosition(root: HTMLElement, _view: LayoutId) {
    const wide = window.matchMedia('(min-width: 1000px) and (min-height: 570px)');
    let frame = 0;
    function read() {
      frame = 0;
      compact = root.clientWidth < 840;
      const isWide = wide.matches && root.clientWidth >= 930;
      const top = root.getBoundingClientRect().top;
      const inset = isWide
        ? parseFloat(getComputedStyle(root).getPropertyValue('--crm-sticky-offset')) || 0
        : 0;
      docked = isWide && top < inset - 22;
      const atEnd = document.documentElement.scrollHeight <= window.innerHeight + scrollY + 3;
      section =
        atEnd && docked
          ? (areas.at(-1)?.[0] ?? '')
          : areas.reduce((active, [key]) => {
              const target = document.getElementById(key);
              return target &&
                target.getBoundingClientRect().top <
                  Math.min(280, Math.max(116 + inset, innerHeight * 0.28))
                ? key
                : active;
            }, '');
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const observer = new ResizeObserver(schedule);
    // The full-width header tracks available space without observing the height
    // of every self-measuring chart and task list during the same layout pass.
    observer.observe(root.querySelector(':scope > .intro') ?? root);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return {
      update: schedule,
      destroy() {
        observer.disconnect();
        cancelAnimationFrame(frame);
        window.removeEventListener('scroll', schedule);
        window.removeEventListener('resize', schedule);
      },
    };
  }
  // The illuminated surface tilts independently of its clickable bounds.
  function light(root: HTMLElement) {
    const motion = window.matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)');
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (!motion.matches || event.pointerType !== 'mouse' || event.buttons) return;
      const card = (event.target as Element).closest<HTMLElement>(
        '.task-slot,.pipeline .line,.measures button,.alert-card,.snapshot > button,.snapshot > a',
      );
      if (!card) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.x) / rect.width;
        const y = (event.clientY - rect.y) / rect.height;
        card.style.setProperty('--beam-x', x * 100 + '%');
        card.style.setProperty('--beam-y', y * 100 + '%');
        card.style.setProperty('--tilt-x', (y - 0.5) * -5 + 'deg');
        card.style.setProperty('--tilt-y', (x - 0.5) * 4 + 'deg');
      });
    };
    root.addEventListener('pointermove', move, { passive: true });
    return {
      destroy() {
        cancelAnimationFrame(frame);
        root.removeEventListener('pointermove', move);
      },
    };
  }
  function goToSection(id: string) {
    if (cockpit) {
      void switchStation(id, true);
      return;
    }
    const target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced)
      target.animate(
        [
          { boxShadow: '0 0 0 0 transparent' },
          { boxShadow: '0 0 0 1px var(--color-border-strong)', offset: 0.45 },
          { boxShadow: '0 0 0 0 transparent' },
        ],
        { duration: 1350, easing: 'ease-in-out' },
      );
    target.scrollIntoView({
      block: 'start',
      behavior: reduced ? 'instant' : 'smooth',
    });
  }
</script>

<svelte:head>
  <title>Hoje · {brand.name}</title>
</svelte:head>

<section
  class="dashboard"
  data-view={view}
  data-station={cockpit ? station : undefined}
  class:unavailable={data.dashboard.kind === 'error'}
  class:personal-view={data.dashboard.kind === 'personal'}
  bind:this={dashboard}
  use:drawOnArrival={view}
  use:trackPosition={view}
  use:light
>
  <header class="intro" class:docked={docked && data.dashboard.kind === 'ok' && !cockpit}>
    {#if view === 'original'}
      <div class="dateline welcome">
        <p>
          {new Intl.DateTimeFormat('pt-PT', {
            timeZone: 'Europe/Lisbon',
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(localClock)}
        </p>
        <h1>
          {greeting}{#if name && !name.includes('@')}, {name}{/if}<span class="stop">.</span>
        </h1>
      </div>
    {:else}<DashboardWelcome {view} date={localClock} />{/if}
    {#if data.dashboard.kind === 'ok' && !cockpit}
      <button
        class="home"
        aria-label="Voltar ao topo de Hoje"
        inert={!docked}
        onclick={(e) => {
          e.currentTarget.parentElement
            ?.querySelector<HTMLElement>('nav button')
            ?.focus({ preventScroll: true });
          window.scrollTo({
            top: 0,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
        }}><ArrowUp size={16} />Hoje</button
      >
      <nav aria-label="Secções de Hoje">
        {#each areas as [id, name, Icon] (id)}
          <button
            onclick={() => goToSection(id)}
            aria-current={section === id ? 'location' : undefined}
            aria-controls={id}><Icon size={16} aria-hidden="true" />{name}</button
          >
        {/each}
      </nav>
    {/if}
    <div class="choices">
      <DashboardPicker value={view} onPick={changeView} personal={data.dashboard.kind !== 'ok'} />
      {#if data.dashboard.kind === 'ok'}
        <div class="download">
          <ExportMenu baseHref={crmPath('/dashboard/export')} size="sm" label="Exportar 12 meses" />
        </div>
      {/if}
    </div>
  </header>
  {#snippet snapshotRow()}
    {#if data.dashboard.kind === 'personal'}
      <section class="personal">
        <h2>O meu mês</h2>
        <p>Vendas registadas por mim</p>
        <strong>{data.dashboard.payload.salesCount}</strong>
      </section>
    {:else if data.dashboard.kind === 'ok'}
      <MonthlySnapshot data={data.dashboard.payload} goTo={jump} />
    {/if}
  {/snippet}
  {#snippet inventory(d: DashboardPayload)}
    {#if d.analytics}<StockSummary stock={d.analytics.stock} {view} />{:else}<h2>
        Gestão de stock
      </h2>{/if}
  {/snippet}
  {#snippet aged(d: DashboardPayload)}
    <StockAgingTable
      {view}
      items={d.stockAged}
      threshold={d.alerts.stockAgingDays}
      total={d.alerts.stockAged}
      available={d.analytics?.stock.find((s) => s.status === 'AVAILABLE')}
    />
  {/snippet}
  {#snippet alerts()}
    {#if data.dashboard.kind === 'ok'}<SmartAlertsBanner
        alerts={data.dashboard.payload.alerts}
      />{/if}
  {/snippet}
  <div class="opening" class:paired={cockpit || (view === 'pulso' && data.dashboard.kind === 'ok')}>
    {#if view === 'original'}
      {#if data.dashboard.kind !== 'error'}
        <Workday
          performance={snapshotRow}
          day={data.workday}
          tasks={data.dashboard.payload.todayTasks}
          changes={data.dashboard.payload.recentActivity}
          personal={data.dashboard.kind === 'personal'}
          refresh={refreshOverview}
          {refreshing}
        />
      {/if}
    {:else if view === 'galeria'}
      <CompareHighlights
        bind:selectedId={selectedHighlight}
        bind:alternateId={alternateHighlight}
        bind:pairOnly
        unavailable={data.highlightsUnavailable}
        {refreshing}
        onRefresh={refreshOverview}
        canManage={!!data.access?.editCatalog}
        highlights={data.highlights}
      />
    {:else if view === 'panorama'}
      <FeaturedVehicleHero
        bind:selectedId={selectedHighlight}
        unavailable={data.highlightsUnavailable}
        {refreshing}
        onRefresh={refreshOverview}
        canManage={!!data.access?.editCatalog}
        highlights={data.highlights}
        {view}
        ages={data.dashboard.kind === 'ok' ? data.dashboard.payload.stockAged : []}
      />
    {/if}
    {#if cockpit && data.dashboard.kind === 'ok'}
      {#if !compact}<section id="stock" tabindex="-1" aria-label="Stock">
          {@render inventory(data.dashboard.payload)}
        </section>{/if}
      <Telemetry data={data.dashboard.payload} {jump} />
    {:else if view === 'pulso' && data.dashboard.kind === 'ok'}
      <MonthlyPulse
        bind:pinned={monthCursor}
        bind:metric
        data={data.dashboard.payload}
        onInspect={exploreMonth}
      />
    {:else if view === 'panorama' && data.dashboard.kind === 'ok'}
      <MonthTrack
        bind:picked={monthCursor}
        data={data.dashboard.payload}
        onInspect={exploreMonth}
      />
    {:else if view === 'agenda'}
      {@render alerts()}
      {#if data.dashboard.kind === 'ok' && data.dashboard.payload.opportunities}
        <OpportunitySummary data={data.dashboard.payload.opportunities} />
      {/if}
    {/if}
    {#if view !== 'original' && ((view === 'cockpit' && !cockpit) || data.dashboard.kind === 'personal')}
      {@render snapshotRow()}
    {/if}
  </div>
  {#if data.dashboard.kind === 'error'}
    <div class="retry-line">
      <InlineNotice title={data.dashboard.message} />
      <button type="button" aria-busy={refreshing} onclick={refreshOverview}
        >{refreshing ? 'A atualizar…' : 'Tentar novamente'}</button
      >
    </div>
  {:else}
    {@const d = data.dashboard.payload}
    {#if cockpit}
      <nav class="stations" aria-label="Áreas de operação" bind:this={stationSwitch}>
        {#each shortcuts as [key, title, Icon], i}
          <button
            type="button"
            aria-pressed={station === key}
            aria-controls={key === 'stock' ? 'operacao' : key}
            onclick={() => switchStation(key)}
          >
            <small>0{i + 1}</small><Icon size={17} aria-hidden="true" />{title}
          </button>
        {/each}
      </nav>
    {/if}
    {#each blocks as block (block)}
      {#if block === 'day'}
        <div id="dia" tabindex="-1">
          <div class="schedule">
            <TodayTasks items={d.todayTasks} currentUserId={data.currentUser?.id ?? null} {view} />
            {#if view === 'cockpit'}{@render alerts()}{/if}
          </div>
          {#if view === 'cockpit'}
            <ActivityTimeline items={d.recentActivity} {view} photos={eventPhotos} />
          {:else if view !== 'agenda'}
            {@render alerts()}
          {/if}
        </div>
        {#if data.dashboard.kind === 'ok' && (view === 'agenda' || view === 'galeria')}
          {@render snapshotRow()}
        {/if}
      {:else if block === 'operations'}
        {#if data.dashboard.kind === 'ok'}
          {@const full = data.dashboard.payload}
          <div class="operation" id="operacao" tabindex="-1">
            {#if cockpit}
              {#if compact}<section id="stock" tabindex="-1" aria-label="Stock">
                  {@render inventory(full)}
                </section>{/if}
              {@render aged(full)}
            {:else}
              <section id="stock" tabindex="-1" aria-label="Stock">
                {@render inventory(full)}
                {@render aged(full)}
              </section>
            {/if}
            {#if full.opportunities || view !== 'cockpit'}
              <div class="updates">
                {#if full.opportunities && view !== 'agenda'}<OpportunitySummary
                    data={full.opportunities}
                  />{/if}
                {#if view !== 'cockpit'}<ActivityTimeline
                    items={d.recentActivity}
                    {view}
                    photos={eventPhotos}
                  />{/if}
              </div>
            {/if}
          </div>
        {:else if view !== 'cockpit'}
          <ActivityTimeline items={d.recentActivity} {view} photos={eventPhotos} />
        {/if}
      {:else if data.dashboard.kind === 'ok' && report}
        {@const full = data.dashboard.payload}
        <BusinessOverview
          {report}
          data={full}
          {view}
          bind:metric
          bind:afterCosts
          bind:detailKey={pinnedMonth}
          onPeriod={(next) => (period = next)}
        >
          {#snippet between()}
            <ReceiptSummary {report} chart={full.salesChart} />
          {/snippet}
        </BusinessOverview>
      {/if}
    {/each}
  {/if}
</section>

<style>
  .retry-line {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }
  .retry-line button {
    padding: 10px 14px;
    min-height: 44px;
    background: var(--color-bg-2);
    border-radius: var(--radius-btn);
    font: 570 14px var(--font-sans);
    color: var(--color-text);
  }
  .retry-line button:hover {
    background: var(--color-interaction-hover);
  }
  .dashboard {
    --dash-title: clamp(17px, 1.3vw, 21px);
    --dash-line: var(--color-border);
    --dash-gap: clamp(16px, 1.45vw, 26px);
    --dash-pad: clamp(16px, 1.65vw, 28px);
    --dash-section-gap: var(--dash-pad);
    display: grid;
    container: dashboard / inline-size;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--dash-gap);
    padding-block: 24px;
  }
  .intro,
  nav,
  nav button,
  .personal {
    display: flex;
    align-items: center;
  }
  .intro {
    gap: 10px clamp(8px, 1.1cqi, 18px);
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .choices {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .schedule {
    min-width: 0;
    display: grid;
    align-content: start;
    gap: var(--dash-gap);
    grid-template-columns: minmax(0, 1fr);
  }
  .dashboard[data-view='agenda'] .updates :global(.journal) {
    --journal-height: 420px;
    max-height: 680px;
  }
  .dashboard[data-view='agenda'] .schedule:has(:global(.work.quiet)) {
    gap: 16px;
  }
  .intro {
    position: relative;
    z-index: 6;
  }
  .home {
    display: none;
  }
  nav {
    padding: 3px;
    background: color-mix(in srgb, var(--color-bg-1) 62%, transparent);
    border-radius: var(--radius-card);
    box-shadow: inset 0 0 0 1px var(--dash-line);
    gap: 2px;
    margin-left: auto;
  }
  nav button {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
    min-height: 40px;
    padding: 0 10px;
    background: transparent;
    border: none;
    border-radius: var(--radius-btn);
  }
  nav button:is(:hover, :focus-visible, [aria-current]) {
    background: var(--color-interaction-hover);
    color: var(--color-text);
  }
  .download :global(button) {
    min-height: 38px;
  }
  .opening,
  #stock,
  .updates > :global(.opportunities),
  .dashboard > :global(.overview),
  .dashboard > :global(.receipts),
  #dia {
    min-width: 0;
    scroll-margin-top: 16px;
  }
  .opening,
  #stock {
    border: 1px solid var(--dash-line);
    border-radius: var(--radius-card);
    background: linear-gradient(
      145deg,
      var(--color-bg-1),
      color-mix(in srgb, var(--color-bg-1) 62%, var(--color-bg-0))
    );
  }
  .opening {
    overflow: clip;
  }
  #dia {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--dash-gap);
    padding-block: 6px;
  }
  @container dashboard (width >= 1040px) {
    #dia:has(:global(.alerts)) {
      grid-template-columns: minmax(0, 1fr) clamp(300px, 25cqi, 420px);
    }
  }
  .dashboard :global(.overview),
  #stock,
  #dia {
    outline: none;
  }
  .operation {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: clamp(22px, 2.4cqi, 48px);
    align-items: start;
  }
  #stock,
  .updates {
    display: flex;
    flex-direction: column;
    gap: var(--dash-pad);
    min-width: 0;
  }
  #stock {
    padding: var(--dash-pad);
  }
  .updates {
    gap: var(--dash-gap);
    align-self: stretch;
  }
  .updates :global(.journal) {
    flex: 1;
  }
  .dashboard > :global(.overview) {
    border-top: 1px solid var(--dash-line);
    padding-block: clamp(20px, 2.1cqi, 34px) 0;
    margin-top: 6px;
  }
  .dashboard > :global(.receipts) {
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    padding: var(--dash-pad);
  }
  @container dashboard (width >= 960px) {
    #stock {
      align-self: stretch;
    }
    .updates {
      padding-block: calc(var(--dash-pad) - 6px) 0;
    }
  }
  .personal {
    padding: var(--dash-pad);
    flex-wrap: wrap;
    gap: 8px 18px;
  }
  .personal h2 {
    font: 650 var(--dash-title)/1.25 var(--font-sans);
    margin-right: auto;
  }
  .personal p {
    color: var(--color-text-muted);
    font-size: 14px;
  }
  .personal strong {
    font: 700 28px/1.2 var(--font-display);
  }
  @media (min-width: 1000px) and (min-height: 570px) {
    @container dashboard (width >= 930px) {
      .intro:has(nav) {
        position: sticky;
        top: var(--crm-sticky-offset, 0px);
        z-index: 6;
        isolation: isolate;
      }
      .intro::before {
        content: '';
        position: absolute;
        inset: -1px calc(-1 * var(--dash-pad)) -8px;
        z-index: -1;
        background: var(--color-bg-0);
        border-bottom: 1px solid var(--dash-line);
        opacity: 0;
        pointer-events: none;
      }
      .intro.docked::before {
        opacity: 1;
      }
      .intro :global(.welcome) {
        flex: 1;
      }
      .docked :global(.welcome) {
        opacity: 0;
        pointer-events: none;
        translate: 0 -6px;
      }
      .home {
        position: absolute;
        left: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        box-shadow: none;
        min-height: 44px;
        font: 580 15px/1.3 var(--font-sans);
        opacity: 0;
        translate: 0 6px;
      }
      .docked .home {
        opacity: 1;
        translate: 0 0;
      }
      .home:hover {
        color: var(--color-red-soft);
      }
      .intro nav button {
        min-height: 36px;
      }
      .docked nav {
        background: transparent;
        box-shadow: none;
      }
      #stock,
      #dia,
      .dashboard > :global(.overview) {
        scroll-margin-top: 100px;
      }
      .dashboard :global(:is(button, a, [tabindex])) {
        scroll-margin-top: 88px;
      }
    }
  }
  @container dashboard (width < 960px) {
    .operation {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @container dashboard (width < 930px) {
    .intro {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      row-gap: 6px;
    }
    .intro nav {
      grid-row: 2;
      grid-column: 1/-1;
      width: 100%;
      justify-content: space-between;
    }
  }
  @container dashboard (width < 550px) {
    .opening,
    #dia,
    #stock,
    .updates > :global(section),
    .dashboard > :global(.journal),
    .dashboard > :global(.overview),
    .dashboard > :global(.receipts) {
      --dash-pad: 14px;
    }
    nav button {
      padding-inline: 3px;
      min-height: 44px;
      font-size: 12px;
    }
    nav :global(svg) {
      display: none;
    }
    .choices {
      gap: 6px;
    }
    .download :global(button) {
      font-size: 0;
      gap: 0;
      width: 44px;
      min-height: 44px;
      padding: 0;
    }
    .download :global(button svg:first-child) {
      width: 17px;
      height: 17px;
    }
    .download :global(button svg:last-child) {
      display: none;
    }
  }
  @media (max-width: 767px) {
    .dashboard {
      padding-block: 16px;
      gap: 14px;
    }
    #stock,
    #dia,
    .dashboard > :global(.overview) {
      scroll-margin-top: 80px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .intro::before,
    .home,
    .intro :global(.welcome),
    nav {
      transition:
        opacity 340ms var(--ease-brand),
        translate 380ms var(--ease-brand),
        box-shadow 340ms,
        background-color 340ms,
        color 250ms;
    }
    .dashboard :global([data-draw][data-waiting]),
    .dashboard :global([data-draw][data-waiting] :is(i, .column, .curve)) {
      animation-name: none;
    }
    nav :global(svg) {
      transition: translate 320ms var(--ease-brand);
    }
    nav button:is(:hover, :focus-visible) :global(svg) {
      translate: 0 -2px;
    }
    nav button {
      transition:
        background-color 280ms,
        color 240ms;
    }
  }

  /* Each layout moves the real modules, including their focus order. */
  .dashboard:not([data-view='original']) {
    --dash-gap: clamp(20px, 1.9vw, 36px);
    --dash-title: clamp(18px, 1.4vw, 23px);
  }
  .dashboard:not([data-view='original']) .intro nav {
    box-shadow: none;
    background: transparent;
    padding-inline: 0;
  }
  .dashboard .stations {
    background: var(--color-bg-0);
    box-shadow: none;
    padding: 0;
    border-radius: 0;
    isolation: isolate;
  }
  .dashboard .stations::after {
    content: '';
    position: absolute;
    inset: calc(100% + 1px) 0 auto;
    height: 13px;
    background: linear-gradient(to bottom, var(--color-bg-0), transparent);
    pointer-events: none;
  }
  .dashboard[data-station] :global(:focus-visible) {
    scroll-margin-block-start: calc(var(--crm-sticky-offset, 0px) + 72px);
  }
  .dashboard:not([data-view='original']) nav button[aria-current] {
    background: var(--color-bg-2);
  }
  .dashboard:not([data-view='original']) .opening {
    border: 0;
    background: none;
    overflow: visible;
  }

  .opening.paired {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--dash-gap);
  }
  .opening.paired :global(.snapshot) {
    grid-column: 1/-1;
  }
  .dashboard:not([data-view='original']) :global(.snapshot) {
    padding: clamp(20px, 2.1cqi, 32px) 0;
    border-block: 1px solid var(--dash-line);
  }
  .dashboard[data-view='panorama'] .opening :global(.snapshot) {
    border-top: none;
  }
  .dashboard[data-view='panorama'] {
    --dash-title: clamp(19px, 1.55vw, 26px);
  }
  .dashboard[data-view='panorama'] #stock,
  .dashboard[data-view='agenda'] #stock,
  .dashboard[data-view='galeria'] #stock {
    padding: 0;
    border: none;
    background: none;
  }
  .dashboard[data-view='panorama'] .operation,
  .dashboard[data-view='galeria'] .updates,
  .dashboard[data-view='agenda'] .operation {
    border-top: 1px solid var(--dash-line);
    padding-block: var(--dash-gap);
  }
  .dashboard[data-view='panorama'] .updates,
  .dashboard[data-view='galeria'] .updates,
  .dashboard[data-view='agenda'] .updates {
    padding-top: 0;
  }
  .dashboard[data-view='panorama'] .operation {
    margin-top: 6px;
    grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  }
  .dashboard[data-view='cockpit'] {
    --dash-gap: clamp(14px, 1.1vw, 22px);
  }
  .dashboard[data-view='cockpit'] .opening #stock {
    padding: clamp(16px, 1.55cqi, 26px);
    border: 1px solid var(--dash-line);
    background:
      radial-gradient(
        ellipse at 25% 35%,
        color-mix(in srgb, var(--color-text) 5%, transparent),
        transparent 55%
      ),
      var(--color-bg-1);
  }
  .dashboard[data-view='cockpit'] #dia,
  .dashboard[data-view='cockpit'] .operation {
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: var(--dash-gap);
    padding: 0;
  }
  .dashboard[data-view='cockpit'] .operation > :global(.aging),
  .dashboard[data-view='cockpit'] .updates,
  .dashboard[data-view='cockpit'] .schedule,
  .dashboard[data-view='cockpit'] #dia > :global(.journal) {
    background: var(--color-bg-1);
    border: 1px solid var(--dash-line);
    border-radius: var(--radius-card);
    padding: var(--dash-pad);
    min-width: 0;
  }
  .dashboard[data-view='cockpit'] .operation > :global(.aging) {
    align-self: stretch;
  }
  .dashboard[data-view='cockpit'] .updates {
    justify-content: center;
  }
  .dashboard[data-view='cockpit'] .schedule:only-child,
  .dashboard[data-view='cockpit'] .operation > :only-child {
    grid-column: 1/-1;
  }
  .dashboard[data-view='cockpit'] #dia > :global(.journal) {
    --journal-height: 380px;
    max-height: 550px;
  }
  .dashboard[data-view='cockpit'] .opening :global(.snapshot) {
    border: 1px solid var(--dash-line);
    padding: var(--dash-pad);
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
  }
  .dashboard[data-view='agenda'] #dia {
    display: block;
    min-width: 0;
    align-self: start;
    padding: 0;
  }
  .dashboard[data-view='agenda'] .opening {
    align-self: start;
    display: grid;
    gap: 14px;
  }
  .dashboard[data-view='agenda'] .operation {
    border: 0;
    padding: 0;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr);
  }
  .dashboard[data-view='galeria'] .operation {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--dash-gap);
  }
  .dashboard[data-view='galeria'] .updates {
    display: grid;
    grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.55fr);
    padding-bottom: 0;
  }
  .dashboard[data-view='galeria'] #stock {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    column-gap: clamp(24px, 3cqi, 58px);
  }
  .dashboard[data-view='galeria'] #stock > :global(.aging) {
    padding-top: 0;
    border-top: 0;
    min-width: 0;
  }
  .dashboard[data-view='galeria'] #dia {
    border-top: 1px solid var(--dash-line);
    padding-top: var(--dash-gap);
  }
  .dashboard[data-view='galeria'] .updates :global(.journal) {
    --journal-height: 304px;
    max-height: 356px;
  }
  .dashboard[data-view='pulso'] .operation {
    padding-top: var(--dash-gap);
    border-top: 1px solid var(--dash-line);
  }
  .dashboard[data-view='pulso'] > :global(.overview) {
    border: 1px solid var(--dash-line);
    padding: var(--dash-pad);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    margin: 0;
  }
  .dashboard[data-view='pulso'] > :global(.receipts) {
    padding-block: 0;
    background: none;
  }
  .dashboard[data-view='pulso'] #dia {
    padding: 6px 0;
  }
  .dashboard[data-view='pulso'] .opening.paired {
    gap: clamp(12px, 1.4cqi, 26px);
  }
  .dashboard[data-view='agenda'] {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    column-gap: 0;
  }
  .dashboard[data-view='agenda'] > :global(*) {
    grid-column: 1/-1;
    min-width: 0;
  }
  @container dashboard (width >= 940px) {
    .dashboard[data-view='agenda'] #dia {
      grid-row: 2;
      grid-column: 1/8;
    }
    .dashboard[data-view='agenda'] .opening {
      grid-row: 2;
      grid-column: 8/-1;
      margin-left: var(--desk-space);
    }
  }
  @container dashboard (width < 940px) {
    .dashboard[data-view='agenda']:not(.unavailable) #dia {
      grid-row: 2;
    }
  }
  @container dashboard (width < 960px) {
    .dashboard[data-view='cockpit'] #dia,
    .dashboard[data-view='cockpit'] .operation,
    .dashboard[data-view='panorama'] .operation,
    .dashboard[data-view='agenda'] .operation,
    .dashboard[data-view='galeria'] #stock,
    .dashboard[data-view='galeria'] .updates {
      grid-template-columns: minmax(0, 1fr);
    }
    .dashboard[data-view='cockpit'] .operation > :global(.aging),
    .dashboard[data-view='cockpit'] .updates,
    .dashboard[data-view='cockpit'] .schedule,
    .dashboard[data-view='cockpit'] #dia > :global(.journal) {
      padding: clamp(12px, 2.2cqi, 18px);
    }
    .dashboard[data-view='galeria'] .updates:empty,
    .dashboard[data-view='cockpit'] .updates:empty {
      display: none;
    }
  }
  @container dashboard (width < 550px) {
    .dashboard[data-view='pulso'] > :global(.overview) {
      padding-inline: 0;
      border-inline: none;
      border-radius: 0;
      background: transparent;
    }
    .dashboard[data-view='pulso'] > :global(.receipts) {
      padding: 0;
    }
  }
  @container dashboard (width < 1050px) and (width >= 930px) {
    nav button {
      gap: 5px;
      padding-inline: 8px;
    }
  }
  @container dashboard (width >= 930px) and (width < 1260px) {
    .download :global(button) {
      font-size: 0;
      gap: 0;
      width: 40px;
      padding-inline: 0;
    }
    .download :global(button svg:first-child) {
      width: 17px;
      height: 17px;
    }
    .download :global(button svg:last-child) {
      display: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .dashboard:not([data-view='original']) nav button[aria-current] :global(svg) {
      color: var(--color-red-soft);
    }
  }
  .dashboard[data-view='original'] .opening {
    background: none;
    border: 0;
    overflow: visible;
  }
  .dashboard[data-view='original'] .opening :global(.snapshot),
  .personal {
    margin-top: 0;
    border-top: 0;
  }
  .dateline {
    font: 700 clamp(18px, 2.1cqi, 30px)/1.07 var(--font-display);
    letter-spacing: -0.02em;
  }
  .dateline p {
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
    letter-spacing: 0;
    margin-bottom: 4px;
  }
  .dateline p::first-letter {
    text-transform: uppercase;
  }
  .dateline h1 {
    font-size: clamp(24px, 2.6cqi, 40px);
    overflow-wrap: anywhere;
  }
  @container dashboard (width < 700px) {
    .dateline p {
      font-size: 12px;
    }
  }
  .dashboard[data-view='original'] nav {
    box-shadow: none;
    background: none;
    padding: 0;
  }
  .dashboard .choices :global(button:is(.trigger, .btn)) {
    border-color: transparent;
    background: none;
  }
  .dashboard .choices :global(button:is(.trigger, .btn):hover) {
    background: var(--color-interaction-hover);
  }
  @media (max-width: 767px) {
    .dashboard[data-view='original'] {
      padding-top: 14px;
    }
  }
  @container dashboard (width < 700px) {
    .dashboard[data-view='original'] .intro {
      display: contents;
    }
    .dashboard .choices {
      grid-area: 1/1;
      justify-self: end;
      z-index: 4;
    }
    .dateline {
      grid-area: 1/1;
      align-self: center;
      padding-right: 98px;
      font-size: 17px;
    }
    .dashboard[data-view='original'] .intro nav {
      grid-row: 3;
      border-block: 1px solid var(--dash-line);
    }
    .dashboard[data-view='original'] .opening {
      grid-row: 2;
    }
  }
  .dashboard:not([data-view='original']) .intro :global(.welcome) {
    margin-right: auto;
  }
  .dashboard:not([data-view='original']) .opening:empty {
    display: none;
  }
  .dashboard:not([data-view='original']) .intro nav button {
    min-height: 44px;
  }
  @container dashboard (width<700px) {
    .dashboard:not([data-view='original']) .intro {
      display: flex;
      flex-wrap: nowrap;
      gap: 7px;
      grid-row: 1;
    }
    .dashboard:not([data-view='original']) .intro nav {
      display: none;
    }
  }
  .dashboard[data-view='original'] .dateline p {
    font: 580 13px/1.45 var(--font-sans);
    letter-spacing: 0;
    color: var(--color-text-muted);
    margin: 0 0 4px;
  }
  .dateline h1 {
    font: 750 clamp(32px, 3.18cqi, 46px)/1.14 var(--font-display);
    letter-spacing: -0.021em;
  }
  .stop {
    color: var(--brand-text);
  }
  .dashboard .intro .choices {
    gap: 4px;
    align-self: center;
  }
  .dashboard .intro .choices :global(button:is(.trigger, .btn, .crm-secondary)) {
    border-radius: 50px;
    background: var(--color-bg-1);
    border: 0;
    box-shadow: none;
  }
  .dashboard .intro .choices :global(button:is(.trigger, .btn, .crm-secondary):hover) {
    background: var(--color-bg-3);
  }
  @container dashboard (width < 700px) {
    .dashboard[data-view='original'] .dateline {
      padding-right: 86px;
    }
    .dashboard .intro .choices {
      align-self: center;
      gap: 0;
    }
    .dashboard .intro .choices :global(button:is(.trigger, .btn, .crm-secondary)) {
      min-width: 44px;
      width: 44px;
      min-height: 44px;
      background: transparent;
    }
    .dashboard .intro .choices :global(button:is(.trigger, .btn, .crm-secondary) svg:first-child) {
      width: 19px;
      height: 19px;
    }
    .dateline h1 {
      font-size: clamp(21px, 7.36cqi, 32px);
      line-height: 1.19;
    }
    .dashboard[data-view='original'] .dateline p {
      font-size: 12px;
    }
  }

  @media (min-width: 900px) and (max-height: 810px) {
    .dashboard[data-view='original'] {
      padding-top: 10px;
      --dash-gap: 12px;
    }
    .dashboard[data-view='original'] .dateline h1 {
      font-size: clamp(26px, 2.45cqi, 36px);
    }
    .dashboard[data-view='original'] .dateline p {
      margin-bottom: 1px;
    }
  }

  .dashboard .choices :global(.download button[aria-haspopup='menu']) {
    min-height: 44px;
    background: var(--color-bg-1);
    border: 0;
    border-radius: 26px !important;
  }
  .dashboard[data-view='original'] .intro nav button {
    min-height: 44px;
    white-space: nowrap;
  }
  .dashboard .intro .choices :global(button.trigger) {
    min-height: 44px;
  }
  @container dashboard (width < 1080px) {
    .dashboard
      .intro
      .choices
      :global(:is(.download button[aria-haspopup='menu'], button.trigger)) {
      width: 44px;
      min-height: 44px;
      font-size: 0;
      gap: 0;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dashboard .intro .choices :global(button[aria-haspopup='menu'] svg:first-child) {
      width: 18px;
      height: 18px;
    }
    .dashboard .intro .choices :global(button[aria-haspopup='menu'] svg:last-child),
    .dashboard .intro .choices :global(button.trigger span) {
      display: none;
    }
  }
  @container dashboard (width < 700px) {
    .dashboard .intro .choices :global(.download button[aria-haspopup='menu']) {
      background: transparent;
    }
    .dashboard[data-view='original'] .intro nav {
      border: 0;
      border-radius: 0;
      box-shadow: none;
      background: transparent;
    }
  }
  @container dashboard (width >= 790px) and (width < 930px) {
    .dashboard[data-view='original'] .intro {
      display: flex;
      flex-wrap: nowrap;
    }
    .dashboard[data-view='original'] .intro nav {
      width: auto;
    }
    .dashboard[data-view='original'] .intro nav button {
      font-size: 13px;
      padding: 0 6px;
    }
    .dashboard[data-view='original'] .intro nav button :global(svg) {
      display: none;
    }
  }
  @media (max-height: 650px) {
    @container dashboard (width >= 820px) {
      .dashboard[data-view='original'] .dateline p {
        font-size: 12px;
      }
    }
  }
</style>
