<script lang="ts">
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import { panelTransition } from './panelTransition';
  import { page } from '$app/stores';
  import { activeCreationDraftId } from '$lib/forms/activeCreationDraft';
  import { draftNotificationsRevision } from '$lib/components/vehicle/creationLifecycle';
  import { Car, Check, ChevronRight, Clock, FileEdit, ListChecks, X } from 'lucide-svelte';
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
  const activeDraft = $derived(
    activeCreationDraftId($page.url, crmPath('/viaturas/nova'), $page.data?.vehicle),
  );
  $effect(() => {
    const context = activeDraft;
    $draftNotificationsRevision;
    if (mounted)
      untrack(() => {
        void load(context);
      });
  });
  let loadError = $state('');
  let controller: AbortController | undefined;
  let contactDeleting = $state('');
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  const uid = $props.id();
  const panelId = uid + '-alerts';
  let panelEl = $state<HTMLDivElement | null>(null);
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
      if (!res.ok) throw new Error('Não foi possível atualizar os alertas.');
      const result = (await res.json()) as NotificationsPayload;
      if (!signal.aborted && context === activeDraft) data = result;
    } catch {
      if (!signal.aborted) loadError = 'Não foi possível atualizar os alertas.';
    } finally {
      if (!signal.aborted) loading = false;
    }
  }

  async function updateContact(id: string, seen = false) {
    if (contactDeleting) return;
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
      if (!res.ok && !alreadyRemoved) throw new Error('Notification deletion failed');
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
      await load();
    } catch {
      loadError = seen ? 'Não foi possível marcar o aviso como visto.' : 'Não foi possível eliminar o aviso.';
    } finally {
      contactDeleting = '';
    }
  }


  let openGroup = $state<AlertGroup | null>(null);

  async function toggleGroup(group: AlertGroup, button: HTMLButtonElement) {
    openGroup = openGroup === group ? null : group;
    if (openGroup === group) {
      await tick();
      button.nextElementSibling?.firstElementChild?.scrollIntoView({ block: 'nearest' });
    }
  }

  function toggle() {
    openGroup = null;
    isOpen = !isOpen;
    if (isOpen) void load();
  }

  function close() {
    openGroup = null;
    isOpen = false;
  }

  function onDocClick(e: MouseEvent) {
    if (!isOpen) return;
    const target = e.target as Node;
    if (panelEl?.contains(target) || buttonEl?.contains(target)) return;
    close();
  }

  function onKey(e: KeyboardEvent) {
    if (isOpen && e.key === 'Escape') {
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

  onMount(() => {
    // Eagerly load so the badge count is correct on first paint
    mounted = true;
    refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !loading) void load();
    }, 60_000);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
  });

  onDestroy(() => {
    controller?.abort();
    if (refreshTimer) clearInterval(refreshTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    }
  });

  const badge = $derived(data?.total ?? 0);
</script>

<div class="alert-anchor relative">
  <button
    bind:this={buttonEl}
    type="button"
    onclick={toggle}
    class="crm-round-icon relative inline-flex items-center justify-center border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors"
    style="box-sizing: border-box; flex-shrink: 0; padding: 0; width: 44px; height: 44px; border-radius: 50%;"
    aria-label="Alertas"
    aria-expanded={isOpen}
    aria-haspopup="dialog"
    aria-controls={isOpen ? panelId : undefined}
  >
    <BrandBell class="h-[16px] w-[16px]" />
    {#if badge > 0}
      <span
        class="absolute min-w-[16px] h-[14px] px-[3px] flex items-center justify-center bg-[var(--color-warning)] text-[var(--color-bg-0)] text-[10px] font-semibold tabular-nums"
        style="top: -1px; right: -2px; border-radius: 4px;"
      >
        {badge > 99 ? '99+' : badge}
      </span>
    {/if}
  </button>

  {#if isOpen}
    <!--
      Mobile (< md): the dropdown becomes a `position: fixed` sheet anchored
      below the topbar with 8px side margins — the 360px desktop popover
      anchored to the bell's right edge would otherwise extend off-screen
      on a narrow viewport.

      Desktop (md+): original behaviour — `position: absolute` relative to
      the bell wrapper, 360px wide, anchored to the bell's right edge.
    -->
    <div
      bind:this={panelEl}
      id={panelId}
      class="alerts-panel fixed left-2 right-2 top-[76px] w-auto md:absolute md:left-auto md:right-0 md:top-[calc(100%+8px)] md:w-[390px] border border-[var(--color-border)] shadow-xl z-50 panel-surface"
      style="border-radius: var(--radius-card);"
      role="dialog"
      aria-labelledby={uid + '-title'}
      transition:panelTransition
    >
      <header class="alerts-header">
        <span class="alerts-header-icon" aria-hidden="true">
          <BrandBell class="h-[18px] w-[18px]" />
        </span>
        <div class="alerts-header-copy">
          <h3 id={uid + '-title'}>Alertas</h3>
          {#if badge > 0}
            <span class="pending-count">{badge} pendente{badge === 1 ? '' : 's'}</span>
          {/if}
        </div>
        <button
          type="button"
          aria-label="Fechar alertas"
          class="alerts-close"
          onclick={() => {
            close();
            buttonEl?.focus({ preventScroll: true });
          }}><X size={17} aria-hidden="true" /></button
        >
      </header>

      <div class="alerts-body">
      {#if loadError}<div class="px-4 pt-3 pb-2">
          <InlineNotice title={loadError} tone="warning">
            {#snippet actions()}
              <Button variant="outline" size="sm" onclick={() => void load()} loading={loading}>Tentar novamente</Button>
            {/snippet}
          </InlineNotice>
        </div>{/if}

      {#if loading && !data}
        <div class="px-4 py-5 text-center text-[13px] text-[var(--color-text-muted)]" role="status">
          A carregar…
        </div>
      {:else if data}
        {#if badge === 0}
          <p class="empty-alerts"><Check size={16} /> Sem alertas pendentes</p>
        {/if}
        {#if data.contacts?.items.length}
          <ContactNotificationList items={data.contacts.items} onDelete={(id) => updateContact(id)} onSeen={(id) => updateContact(id, true)} deletingId={contactDeleting} onNavigate={closeOnNavigation} />
        {/if}
        {#snippet alertRow(group: AlertGroup, label: string, count: number, items: AlertItem[] | undefined, listPath: string, Icon: typeof Car)}
          <button type="button" class="alert-row" aria-expanded={openGroup === group} aria-controls={uid + group} onclick={(e) => toggleGroup(group, e.currentTarget)}>
            <Icon size={16} aria-hidden="true" /><span>{label}</span><b>{count}</b><ChevronRight size={14} aria-hidden="true" />
          </button>
          <div id={uid + group} hidden={openGroup !== group} class="group-items">
            {#if openGroup === group}
              {#each items ?? [] as item (item.id)}
                <AlertItemLink {group} {item} onNavigate={closeOnNavigation} />
              {/each}
              {#if count > 1 || !items?.length}
                <a class="group-all" href={crmPath(listPath)} onclick={closeOnNavigation}>{group === 'due' ? 'Ver tarefas' : group === 'reminders' ? 'Ver lembretes' : 'Ver viaturas'}</a>
              {/if}
            {/if}
          </div>
        {/snippet}
        {#if data.alerts.tasksDueOrOverdue || data.alerts.remindersToday}
          <section class="alert-section deadlines" aria-label="Prazos e lembretes">
            <h4>Prazos e lembretes</h4>
            {#if data.alerts.tasksDueOrOverdue}
              {@render alertRow('due', 'Tarefas para hoje ou em atraso', data.alerts.tasksDueOrOverdue, data.alerts.dueItems, '/tarefas?attention=due', ListChecks)}
            {/if}
            {#if data.alerts.remindersToday}
              {@render alertRow('reminders', 'Lembretes de hoje', data.alerts.remindersToday, data.alerts.reminderItems, '/tarefas?attention=reminders', Clock)}
            {/if}
          </section>
        {/if}
        {#if data.alerts.stockAged || data.alerts.draftVehicles}
          <section class="alert-section stock" aria-label="Stock a rever">
            <h4>Stock a rever</h4>
            {#if data.alerts.stockAged}
              {@render alertRow('stock', data.alerts.stockAgingDays ? 'Em stock há mais de ' + data.alerts.stockAgingDays + ' dias' : 'Em stock acima do prazo', data.alerts.stockAged, data.alerts.stockItems, '/viaturas?agedStock=true', Car)}
            {/if}
            {#if data.alerts.draftVehicles}
              {@render alertRow('drafts', 'Viaturas em rascunho', data.alerts.draftVehicles, data.alerts.draftItems, '/viaturas?status=DRAFT', FileEdit)}
            {/if}
          </section>
        {/if}

        {#if data.recent.length}
        <section class="recent-section" aria-label="Atividade recente">
          <h4>Atividade recente</h4>
          <ul>
            {#each data.recent.slice(0, 3) as item (item.id)}
              {@const href = hrefFor(item)}
              {@const style = styleForType(item.type)}
              {@const Icon = style.icon}
              {#snippet entry()}
                <Icon size={15} style="color: {style.color};" aria-hidden="true" />
                <span>{item.message}{#if item.type === 'CONTACT_NOTICE_REMOVED' && item.actor}<small class="activity-actor">{item.actor.name}</small>{/if}</span>
                <time datetime={item.createdAt}>{relTime(item.createdAt)}</time>
              {/snippet}
              <li>
                {#if href}
                  <a class="activity-row" {href} onclick={closeOnNavigation}>{@render entry()}</a>
                {:else}
                  <div class="activity-row">{@render entry()}</div>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
        {/if}
      {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .alert-section { --accent: var(--color-text-muted); padding: .85rem 1rem .65rem; border-bottom: 1px solid var(--color-border); }
  .deadlines { --accent: var(--color-warning); }
  .alert-section h4, .recent-section h4 { font-size: .85rem; font-weight: 650; margin: 0 0 .35rem; }
  .recent-section { padding: .75rem .9rem; }
  .recent-section h4 { color: var(--color-text-muted); }
  .recent-section ul { list-style: none; margin: 0; padding: 0; }
  .activity-row { display: grid; grid-template-columns: 1rem 1fr auto; align-items: center; gap: .6rem; min-height: 40px; padding: .4rem .45rem; border-radius: .45rem; color: var(--color-text-muted); font-size: .8rem; line-height: 1.4; }
  .activity-row span { overflow-wrap: anywhere; }
  .activity-row time { font-size: .68rem; font-variant-numeric: tabular-nums; }
  .activity-row:is(a):hover { color: var(--color-text); background: color-mix(in srgb, var(--color-text) 5%, transparent); }
  .alerts-panel :is(a,button):focus-visible { outline: 2px solid var(--color-text-muted); outline-offset: -2px; }
  .alerts-header {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 12px;
    padding: 12px 10px 12px 16px;
    border-block-end: 1px solid var(--color-border);
  }
  .alerts-header-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
  }
  .alerts-header-copy {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 10px;
  }
  .alerts-header-copy h3 {
    color: var(--color-text);
    font: 650 16px/1.2 var(--font-sans);
    letter-spacing: -0.015em;
  }
  .pending-count {
    margin-inline-start: auto;
    color: var(--color-warning);
    font: 550 12px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .alerts-close {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-btn);
    background: transparent;
    box-shadow: none;
    color: var(--color-text-muted);
  }
  .alerts-close:focus-visible { color: var(--color-text); }
  @media (hover: hover) {
    .alerts-close:hover {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
  }
  .activity-actor { display: block; margin-top: .15rem; font-size: .74rem; color: var(--color-text-muted); }
  .group-items { padding: .25rem .25rem .3rem; }
  .group-items:not([hidden]) { display: grid; gap: .35rem; }
  .group-items a { display:block; padding:.55rem .35rem; overflow-wrap:anywhere; font-size:.8rem; }
  .group-items a:hover { text-decoration:underline; }
  .group-all { color:var(--color-text-muted); }
  .alert-row[aria-expanded='true'] :global(svg:last-child) { transform:rotate(90deg); }
  .alert-row { width:100%; text-align:left; box-shadow:none; display: grid; align-items: center; grid-template-columns: 1rem 1fr auto .875rem; gap: .65rem; min-height: 42px; padding: .35rem .4rem; border-radius: var(--radius-btn); font-size: .8rem; }
  .alert-row :global(svg:first-child) { color: var(--accent); }
  .alert-row :global(svg:last-child) { color: var(--color-text-muted); }
  .alert-row b { font-variant-numeric: tabular-nums; font-size: .75rem; padding: .1rem .45rem; background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: .35rem; }
  .alert-row:hover, .alert-row:focus-visible { background: color-mix(in srgb, var(--color-text) 6%, transparent); }
  @media (prefers-reduced-motion: no-preference) {
    .alert-row { transition: background-color 160ms ease; }
    .alert-row :global(svg:last-child) { transition: transform 190ms var(--ease-brand); }
  }
  .empty-alerts { display: flex; align-items: center; justify-content: center; gap: .5rem; padding: 1.1rem; color: var(--color-text-muted); font-size: .85rem; }

  .alerts-panel {
    display: flex;
    flex-direction: column;
    max-height: min(38rem, calc(100dvh - 6rem - env(safe-area-inset-bottom, 0px)));
    overflow: hidden;
  }
  .alerts-panel > header { flex: none; }
  .alerts-body {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-padding-block: .5rem;
    background: var(--color-control, var(--color-bg-0));
  }
  @media (max-width: 767px) {
    .alerts-panel { max-height: min(70dvh, calc(100dvh - 5.5rem - env(safe-area-inset-bottom, 0px))); }
    :global(.topbar) .alert-anchor {
      position: static;
    }
    :global(.topbar) .alerts-panel {
      position: absolute;
      top: calc(100% + 7px);
    }
  }
  :global([data-theme='dark']) .panel-surface,
  :global(html:not([data-theme='light'])) .panel-surface {
    background: linear-gradient(180deg, #131316 0%, #101012 100%);
  }
  :global([data-theme='light']) .panel-surface {
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-floating);
  }
</style>
