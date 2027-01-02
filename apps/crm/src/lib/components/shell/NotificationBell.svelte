<script lang="ts">
  import { scrollCues } from '$lib/interactions/scrollCues';
  import { currentAlerts } from './alertOverview';
  import { lisbonClock } from '$lib/components/task/lisbonClock';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import { topbarTransition } from './panelTransition';
  import './topbarPanel.css';
  import { page } from '$app/stores';
  import { activeCreationDraftId } from '$lib/forms/activeCreationDraft';
  import { draftNotificationsRevision } from '$lib/components/vehicle/creationLifecycle';
  import { humanEvent } from '$lib/activity/humanEvent';
  import { formatLisbonDateTime } from '$lib/utils/format';
  import { ArrowRight, Check, X, RefreshCw } from 'lucide-svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import ContactNotificationList from './ContactNotificationList.svelte';
  import BrandBell from '$lib/components/brand/icons/BrandBell.svelte';
  import { activityStyle as styleForType } from '$lib/activity/activityPresentation';
  import AlertItemLink from './AlertItemLink.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import type { AlertGroup, AlertItem, NotificationsPayload } from '$lib/server/notifications';

  let { isOpen = $bindable(false) }: { isOpen?: boolean } = $props();
  let data = $state<NotificationsPayload | null>(null);
  let loading = $state(false);
  let mounted = $state(false);
  const localDay = $derived($lisbonClock.day);
  const activeDraft = $derived(
    activeCreationDraftId($page.url, crmPath('/viaturas/nova'), $page.data?.vehicle),
  );
  $effect(() => {
    const context = activeDraft;
    localDay;
    $draftNotificationsRevision;
    if (mounted)
      untrack(() => {
        void load(context);
      });
  });
  let loadError = $state('');
  let controller: AbortController | undefined;
  let contactDeleting = $state('');
  let confirming = $state(false);
  let pendingRemoval = $state<{ id: string; row: HTMLLIElement }>();
  function askRemoval(id: string, row: HTMLLIElement) {
    pendingRemoval = { id, row };
    confirming = true;
  }
  function removeNotice() {
    const item = pendingRemoval;
    confirming = false;
    pendingRemoval = undefined;
    if (item?.row.isConnected && data?.contacts?.items.some((row) => row.id === item.id))
      void updateContact(item.id, item.row);
  }
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  const uid = $props.id();
  const panelId = uid + '-alerts';
  let panelEl = $state<HTMLDivElement | null>(null);
  let bodyEl = $state<HTMLDivElement>();
  let buttonEl = $state<HTMLButtonElement | null>(null);

  async function load(context = activeDraft) {
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    loading = true;
    loadError = '';
    try {
      const query = context ? '?activeCreationDraftId=' + encodeURIComponent(context) : '';
      const res = await sessionFetch(crmPath('/api/notifications') + query, {
        signal,
        headers: { accept: 'application/json' },
      });
      if (!signal.aborted && (res.status === 401 || res.status === 403)) data = null;
      if (!res.ok) throw new Error('Não foi possível atualizar os alertas.');
      const result = (await res.json()) as NotificationsPayload;
      if (!signal.aborted && context === activeDraft) data = result;
    } catch {
      if (!signal.aborted) loadError = 'Não foi possível atualizar os alertas.';
    } finally {
      if (!signal.aborted) loading = false;
    }
  }

  async function updateContact(id: string, currentItem: HTMLLIElement, seen = false) {
    if (contactDeleting) return;
    const restoreFocus = currentItem.contains(document.activeElement);
    const nextItem = currentItem.nextElementSibling ?? currentItem.previousElementSibling;
    contactDeleting = id;
    try {
      const res = await sessionFetch(
        crmPath('/api/notifications/contacts/' + encodeURIComponent(id) + (seen ? '/seen' : '')),
        { method: seen ? 'POST' : 'DELETE' },
      );
      // Another colleague may already have removed this shared notice.
      const alreadyRemoved =
        res.status === 404 &&
        (await res.json().catch(() => ({}))).error === 'Notification not found';
      if (res.status === 401 || res.status === 403) data = null;
      if (!res.ok && !alreadyRemoved) throw new Error('Notification deletion failed');
      if (
        isOpen &&
        currentItem.isConnected &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        currentItem.dataset.done = seen ? 'seen' : 'removed';
        const exit = currentItem.animate(
          [
            { opacity: 1, transform: 'none', offset: seen ? 0.45 : 0 },
            { opacity: 0, transform: seen ? 'translateY(-5px)' : 'translateX(-16px)' },
          ],
          { duration: seen ? 270 : 170, easing: 'ease-in', fill: 'forwards' },
        );
        await exit.finished.catch(() => {});
      }
      // Do not restore a removed preview from an earlier poll or failed refresh.
      controller?.abort();
      if (data?.contacts?.items.some((item) => item.id === id)) {
        data = {
          ...data,
          total: Math.max(0, data.total - 1),
          contacts: {
            unread: Math.max(0, data.contacts.unread - 1),
            items: data.contacts.items.filter((item) => item.id !== id),
          },
        };
      }
      await tick();
      if (
        isOpen &&
        restoreFocus &&
        !currentItem.isConnected &&
        document.activeElement === document.body
      ) {
        const next =
          nextItem?.querySelector<HTMLElement>('a') ??
          panelEl?.querySelector<HTMLElement>('.alerts-close');
        next?.focus({ preventScroll: true });
      }
      await load();
    } catch {
      loadError = seen
        ? 'Não foi possível marcar o aviso como visto.'
        : 'Não foi possível eliminar o aviso.';
    } finally {
      contactDeleting = '';
    }
  }

  let chosen = $state<number | null>(null);
  let tabBar = $state<HTMLDivElement>();
  let panelHeight = $state(0);
  let backward = $state(false);
  const agenda = $derived(currentAlerts(data?.alerts));
  const tasks = $derived(agenda.actions);
  const stock = $derived((data?.alerts.stockAged ?? 0) + (data?.alerts.draftVehicles ?? 0));
  const overdue = $derived(data?.alerts.dueItems?.filter((item) => item.overdue).length ?? 0);
  const tabs = $derived([
    {
      title: 'Pedidos',
      count: data?.contacts?.unread ?? 0,
      empty: 'Sem avisos de pedidos por ver',
    },
    { title: 'Tarefas', count: tasks, empty: 'Sem tarefas em atraso ou para hoje' },
    { title: 'Stock', count: stock, empty: 'Sem viaturas a rever' },
    { title: 'Atividade', count: 0, empty: 'Sem atividade recente' },
  ]);
  const active = $derived(chosen ?? 0);

  // Pick a useful first view once. A poll must never switch tabs mid-read.
  $effect(() => {
    if (isOpen && data && chosen === null) {
      chosen = data.contacts?.items.length ? 0 : tasks ? 1 : stock ? 2 : 0;
    }
  });

  function selectTab(index: number) {
    if (index === active) return;
    backward = index < active;
    chosen = index;
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  // Chromium can suppress the click immediately after a quick horizontal
  // swipe. Only accept a primary touch released inside the original tab.
  function tapTab(event: PointerEvent, index: number) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if ((event.currentTarget as HTMLElement).contains(target)) selectTab(index);
  }
  function switchTab(event: KeyboardEvent) {
    const next = {
      ArrowLeft: (active + tabs.length - 1) % tabs.length,
      ArrowRight: (active + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(next);
    tabBar?.querySelectorAll('button')[next]?.focus({ preventScroll: true });
  }
  function followTab(indicator: HTMLElement, index: number) {
    const buttons = indicator.parentElement!.querySelectorAll('button');
    function align() {
      const current = buttons[index];
      if (!current) return;
      indicator.style.transform = 'translateX(' + current.offsetLeft + 'px)';
      indicator.style.width = current.offsetWidth + 'px';
    }
    const observer = new ResizeObserver(align);
    buttons.forEach((button) => observer.observe(button));
    align();
    return {
      update(value: number) {
        index = value;
        align();
      },
      destroy: () => observer.disconnect(),
    };
  }
  function dismiss() {
    close();
    buttonEl?.focus({ preventScroll: true });
  }

  function toggle() {
    isOpen = !isOpen;
    if (isOpen) {
      chosen = null;
      panelHeight = 0;
      backward = false;
      void load();
    }
  }

  function close() {
    isOpen = false;
  }

  function onDocClick(e: Event) {
    if (!isOpen || confirming) return;
    // Kit may briefly reset focus to the document while a Back navigation
    // settles. A click on the bell in that interval remains intentional.
    if (e.type === 'focusin' && e.target === document.body) return;
    // A click can replace the icon under the pointer before it reaches document.
    const path = e.composedPath();
    if ((panelEl && path.includes(panelEl)) || (buttonEl && path.includes(buttonEl))) return;
    close();
  }

  function onKey(e: KeyboardEvent) {
    if (isOpen && !confirming && e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      close();
      buttonEl?.focus({ preventScroll: true });
    }
  }

  function relTime(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return 'agora';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    return `${day}d`;
  }

  function closeOnNavigation(event: MouseEvent) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) close();
  }

  function refreshOnReturn() {
    if (document.visibilityState === 'visible' && !loading && !contactDeleting) void load();
  }
  onMount(() => {
    // Eagerly load so the badge count is correct on first paint
    mounted = true;
    refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !loading && !contactDeleting) void load();
    }, 60_000);
    document.addEventListener('visibilitychange', refreshOnReturn);
    document.addEventListener('click', onDocClick);
    document.addEventListener('focusin', onDocClick);
    document.addEventListener('keydown', onKey);
  });

  onDestroy(() => {
    controller?.abort();
    if (refreshTimer) clearInterval(refreshTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', refreshOnReturn);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('focusin', onDocClick);
      document.removeEventListener('keydown', onKey);
    }
  });

  // The number on the bell is stable in meaning: unseen contact notices
  // plus distinct tasks with a deadline or reminder. Routine stock review
  // stays one tap away without inflating the day's badge.
  const unread = $derived(data?.contacts?.unread ?? 0);
  const badge = $derived(unread + tasks);
  const description = $derived(
    [
      unread === 1 ? '1 aviso de pedido por ver' : unread + ' avisos de pedidos por ver',
      tasks === 1 ? '1 tarefa com prazo ou lembrete' : tasks + ' tarefas com prazo ou lembrete',
      stock === 1 ? '1 viatura a rever' : stock + ' viaturas a rever',
    ].join(' · '),
  );
</script>

<div class="alert-anchor relative">
  <button
    bind:this={buttonEl}
    type="button"
    onclick={toggle}
    class="crm-round-icon relative inline-flex items-center justify-center border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors"
    style="box-sizing: border-box; flex-shrink: 0; padding: 0; width: 44px; height: 44px; border-radius: 50%;"
    aria-label="Alertas"
    title={loadError || (data ? description : 'Alertas')}
    aria-describedby={data || loadError ? uid + '-total' : undefined}
    aria-expanded={isOpen}
    aria-haspopup="dialog"
    aria-controls={isOpen ? panelId : undefined}
  >
    <BrandBell class="signal" />
    {#if badge > 0}
      <span
        class="signal-count"
        class:tasks-only={!unread}
        class:stale={!!loadError}
        aria-hidden="true"
      >
        {badge > 99 ? '99+' : badge}
      </span>
    {:else if stock || loadError}
      <span class="signal-dot" class:stale={!!loadError} aria-hidden="true"></span>
    {/if}
    {#if data || loadError}<span class="sr-only" id={uid + '-total'}
        >{loadError || description}</span
      >{/if}
  </button>

  {#if isOpen}
    <div
      bind:this={panelEl}
      id={panelId}
      class="alerts-panel topbar-panel"
      inert={!isOpen}
      role="dialog"
      aria-labelledby={uid + '-title'}
      transition:topbarTransition
    >
      <header class="alerts-header">
        <h3 id={uid + '-title'}>Alertas</h3>
        {#if data}
          <span class="pending-count">{badge} a tratar</span>
        {/if}
        <button
          type="button"
          class="refresh"
          aria-label="Atualizar alertas"
          title="Atualizar alertas"
          disabled={loading || !!contactDeleting}
          onclick={() => void load()}
        >
          <RefreshCw size={17} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Fechar alertas" class="alerts-close" onclick={dismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div class="tabs" role="tablist" aria-label="Tipos de alerta" bind:this={tabBar}>
        {#each tabs as tab, index}
          <button
            type="button"
            role="tab"
            id={uid + '-tab-' + index}
            aria-selected={active === index}
            tabindex={active === index ? 0 : -1}
            aria-controls={uid + '-content'}
            onpointerup={(e) => tapTab(e, index)}
            onclick={() => selectTab(index)}
            onkeydown={switchTab}
          >
            {tab.title}
            {#if tab.count}
              <span class:urgent={index === 1 && overdue > 0}
                >{tab.count > 99 ? '99+' : tab.count}</span
              >
            {/if}
          </button>
        {/each}
        <span class="indicator" aria-hidden="true" use:followTab={active}></span>
      </div>

      <div
        class="alerts-body crm-scroll-cues"
        use:scrollCues
        role="tabpanel"
        id={uid + '-content'}
        aria-labelledby={uid + '-tab-' + active}
        bind:this={bodyEl}
        style:height={panelHeight ? panelHeight + 'px' : 'auto'}
      >
        <div bind:offsetHeight={panelHeight}>
          {#if loadError}
            <div class="px-4 pt-3 pb-2">
              <InlineNotice title={loadError} tone="warning">
                {#snippet actions()}
                  <Button variant="outline" size="sm" onclick={() => void load()} {loading}
                    >Tentar novamente</Button
                  >
                {/snippet}
              </InlineNotice>
            </div>
          {/if}
          {#if loading && !data}
            <p class="empty-alerts" role="status">A carregar alertas…</p>
          {:else if data}
            {#snippet section(
              group: AlertGroup,
              label: string,
              count: number,
              items: AlertItem[] | undefined,
              listPath: string,
              link: string,
            )}
              {#if count}
                <section class="inbox-group" aria-label={label}>
                  <div class="group-heading">
                    <h4>{label}</h4>
                    <a href={crmPath(listPath)} onclick={closeOnNavigation}>
                      {link}
                      <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  </div>
                  {#each items ?? [] as item (item.id)}
                    <AlertItemLink {group} {item} onNavigate={closeOnNavigation} />
                  {/each}
                </section>
              {/if}
            {/snippet}
            {#key active}
              <div class="inbox-view" class:backward>
                {#if active === 0 && data.contacts?.items.length}
                  <div class="note">«Visto» retira o aviso desta lista. O pedido não muda.</div>
                  <ContactNotificationList
                    items={data.contacts.items}
                    onDelete={askRemoval}
                    onSeen={(id, row) => updateContact(id, row, true)}
                    deletingId={contactDeleting}
                    onNavigate={closeOnNavigation}
                  />
                {:else if active === 1 && tasks}
                  {@render section(
                    'due',
                    overdue ? 'Hoje e em atraso' : 'Para hoje',
                    data.alerts.tasksDueOrOverdue,
                    agenda.due,
                    '/tarefas?attention=due',
                    'Ver tarefas',
                  )}
                  {@render section(
                    'reminders',
                    'Lembretes de hoje',
                    Math.max(0, data.alerts.remindersToday - agenda.overlap),
                    agenda.later,
                    '/tarefas?attention=reminders',
                    'Ver lembretes',
                  )}
                {:else if active === 2 && stock}
                  <div class="note">Revisão de stock · Fora da contagem do sino</div>
                  {@render section(
                    'drafts',
                    'Por concluir',
                    data.alerts.draftVehicles,
                    data.alerts.draftItems,
                    '/viaturas?status=DRAFT',
                    'Ver rascunhos',
                  )}
                  {@render section(
                    'stock',
                    data.alerts.stockAgingDays
                      ? 'Mais de ' + data.alerts.stockAgingDays + ' dias · disponíveis'
                      : 'Disponíveis a rever',
                    data.alerts.stockAged,
                    data.alerts.stockItems,
                    '/viaturas?agedStock=true',
                    'Ver viaturas',
                  )}
                {:else if active === 3 && data.recent.length}
                  <section class="recent-section" aria-label="Atividade recente">
                    <div class="group-heading">
                      <h4>Atividade recente</h4>
                      <a href={crmPath('/atividade')} onclick={closeOnNavigation}
                        >Ver diário<ArrowRight size={15} aria-hidden="true" /></a
                      >
                    </div>
                    <ul>
                      {#each data.recent.slice(0, 3) as item (item.id)}
                        {@const href = hrefFor(item)}
                        {@const style = styleForType(item.type, item.semanticAction)}
                        {@const Icon = style.icon}
                        {#snippet entry()}
                          <span class="event-icon"><Icon size={16} aria-hidden="true" /></span>
                          <span
                            >{humanEvent(item.message)}<small class="activity-actor"
                              >{item.actor?.name || 'Sistema'} · {formatLisbonDateTime(
                                item.createdAt,
                              )?.slice(-5)}</small
                            ></span
                          >
                          <time
                            datetime={item.createdAt}
                            title={formatLisbonDateTime(item.createdAt) ?? undefined}
                            >{relTime(item.createdAt)}</time
                          >
                        {/snippet}
                        <li>
                          {#if href}
                            <a class="activity-row" {href} onclick={closeOnNavigation}
                              >{@render entry()}</a
                            >
                          {:else}
                            <div class="activity-row">{@render entry()}</div>
                          {/if}
                        </li>
                      {/each}
                    </ul>
                  </section>
                {:else if !loadError}
                  <p class="empty-alerts" role="status">
                    <Check size={18} aria-hidden="true" />{tabs[active]?.empty}
                  </p>
                {/if}
              </div>
            {/key}
          {/if}
        </div>
      </div>
      <ConfirmDialog
        bind:open={confirming}
        tone="danger"
        title="Eliminar aviso para toda a equipa?"
        message="O aviso desaparece do sino de todos. O pedido e o histórico mantêm-se."
        confirmLabel="Eliminar aviso"
        onconfirm={removeNotice}
      />
    </div>
  {/if}
</div>

<style>
  .alert-anchor button:has(.signal-count) :global(.signal) {
    margin-right: 4px;
    margin-top: 3px;
  }
  .signal-count {
    position: absolute;
    top: -2px;
    right: -2px;
    min-width: 17px;
    height: 17px;
    display: grid;
    place-items: center;
    line-height: 1;
    border-radius: 20px;
    padding: 0 4px;
    background: var(--action);
    color: var(--action-ink);
    font: 730 10px/1 var(--font-sans);
    box-shadow: 0 0 0 2px var(--color-bg-0);
  }

  .signal-dot {
    position: absolute;
    top: 3px;
    right: 5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-text-muted);
    box-shadow: 0 0 0 2px var(--color-bg-0);
  }
  .tasks-only {
    color: var(--color-bg-1);
    background: var(--color-text);
  }
  .signal-count.stale,
  .signal-dot.stale {
    background: var(--color-warning);
    color: var(--color-bg-1);
  }
  .note {
    font: 550 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    padding: 13px 15px 4px;
  }
  .alerts-panel {
    display: flex;
    flex-direction: column;
    position: absolute;
    z-index: 50;
    top: calc(100% + 8px);
    right: 0;
    width: min(474px, calc(100vw - 228px));
    max-height: min(660px, calc(100dvh - 100px - env(safe-area-inset-bottom, 0px)));
    background: var(--color-bg-1);
    border-radius: 24px;
    container: notice / inline-size;
  }
  .alerts-header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    min-height: 56px;
    padding: 8px 9px 3px 17px;
  }
  h3 {
    font: 725 22px/1.3 var(--font-display);
    letter-spacing: -0.025em;
  }
  .pending-count {
    color: var(--color-text-muted);
    padding-left: 6px;
    font: 550 13px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .refresh {
    margin-left: auto;
  }
  .refresh:disabled {
    opacity: 0.5;
  }
  .alerts-close,
  .refresh {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    cursor: pointer;
    border-radius: 50%;
    color: var(--color-text-muted);
  }
  .tabs {
    display: flex;
    flex: none;
    position: relative;
    align-items: stretch;
    justify-content: space-between;
    padding-inline: 14px;
    border-bottom: 1px solid var(--color-border);
  }
  .tabs button {
    display: flex;
    touch-action: manipulation;
    padding: 0 6px;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    font: 550 13px/1 var(--font-sans);
    letter-spacing: -0.01em;
    color: var(--color-text-muted);
  }
  .tabs button[aria-selected='true'] {
    color: var(--color-text);
  }
  .tabs button span {
    display: grid;
    place-items: center;
    font-size: 11px;
    min-width: 20px;
    min-height: 18px;
    padding-inline: 4px;
    font-variant-numeric: tabular-nums;
    background: var(--panel-highlight);
    border-radius: 5px;
  }
  .tabs .urgent {
    color: var(--color-warning);
  }
  .alerts-panel button:global([data-crm-press]),
  .group-heading a:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .refresh:disabled :global(svg) {
      animation: refreshing 0.9s linear infinite;
    }
    .refresh :global(svg),
    .alerts-close :global(svg) {
      transition: scale 0.16s ease;
    }
    .alerts-panel button:global([data-crm-press]) :global(svg) {
      scale: 0.86;
    }
  }
  @keyframes refreshing {
    to {
      rotate: 1turn;
    }
  }
  .indicator {
    position: absolute;
    inset: auto auto -1px 0;
    height: 3px;
    border-radius: 3px;
    background: var(--action);
    pointer-events: none;
  }
  .alerts-body {
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    background: var(--color-bg-1);
    scroll-padding-block: 22px;
  }

  .inbox-group,
  .recent-section {
    padding: 6px 8px 10px;
  }
  .inbox-group + .inbox-group {
    border-top: 1px solid var(--color-border);
  }
  .group-heading,
  .group-heading a {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .group-heading {
    padding: 0 4px 0 12px;
    justify-content: space-between;
    font: 600 13px/1.35 var(--font-sans);
  }
  .group-heading a {
    color: var(--color-text-muted);
    padding-inline: 8px;
    border-radius: 5px;
    white-space: nowrap;
    min-height: 44px;
    font-size: 13px;
    font-weight: 500;
  }
  .recent-section ul {
    padding: 0;
    margin: 0;
    list-style: none;
  }
  .recent-section li {
    position: relative;
  }
  .recent-section li:not(:last-child)::after {
    content: '';
    position: absolute;
    width: 1px;
    left: 28px;
    top: calc(50% + 16px);
    height: calc(100% - 32px);
    background: var(--color-border-strong);
  }
  .activity-row {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 10px 12px;
    border-radius: var(--radius-card);
    font-size: 13px;
    line-height: 1.45;
  }
  .event-icon {
    display: grid;
    place-items: center;
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
    border-radius: 50%;
    aspect-ratio: 1;
    color: var(--color-text-muted);
  }
  .activity-row span {
    overflow-wrap: anywhere;
  }
  .activity-row time,
  .activity-actor {
    font-size: 12px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .activity-actor {
    display: block;
    margin-top: 2px;
  }
  .empty-alerts {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: var(--color-text-muted);
    font-size: 13px;
    padding: 44px 20px;
  }
  .empty-alerts :global(svg) {
    color: var(--color-success);
  }
  @media (hover: hover) {
    .tabs button:hover {
      color: var(--color-text);
    }
    .alerts-close:hover,
    .refresh:enabled:hover,
    .group-heading a:hover,
    a.activity-row:hover {
      background-color: var(--panel-highlight);
      color: var(--color-text);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .indicator {
      transition:
        transform 275ms var(--ease-brand),
        width 275ms var(--ease-brand);
    }
    .alerts-body {
      transition: height 245ms var(--ease-brand);
    }
    .inbox-view {
      animation: inbox-enter 225ms var(--ease-brand);
    }
    .inbox-view.backward {
      --direction: -1;
    }
  }
  @keyframes inbox-enter {
    from {
      opacity: 0.25;
      transform: translateX(calc(var(--direction, 1) * 12px));
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }
  @media (max-width: 767px) {
    .alerts-panel {
      position: fixed;
      width: auto;
      inset: 76px 10px auto;
      max-height: min(76dvh, calc(100dvh - 90px - env(safe-area-inset-bottom, 0px)));
    }
    :global(.topbar) .alert-anchor {
      position: static;
    }
    :global(.topbar) .alerts-panel {
      position: absolute;
      top: calc(100% + 7px);
    }
    .alerts-close,
    .group-heading a {
      min-height: 44px;
    }
    .tabs {
      padding: 0 10px;
    }
    .tabs button {
      padding: 0 3px;
      gap: 4px;
      font-size: 12px;
    }
    .tabs button span {
      min-width: 16px;
      padding: 0 2px;
      font-size: 10px;
    }
  }
  @media (max-width: 369px) {
    .tabs {
      padding: 0 6px;
    }
    .tabs button {
      font-size: 11.5px;
      padding: 0 2px;
      gap: 3px;
    }
    .tabs button span {
      background: none;
      min-width: 0;
      padding: 0;
    }
    .note {
      font-size: 12px;
    }
    .alerts-header {
      padding-left: 12px;
    }
    .pending-count {
      font-size: 12px;
    }
    .group-heading {
      padding-left: 7px;
      gap: 4px;
    }
    .group-heading a {
      padding-inline: 6px;
    }
    .tabs button {
      font-size: 12px;
      min-width: 0;
    }
    .tabs {
      column-gap: 1px;
    }
  }
</style>
