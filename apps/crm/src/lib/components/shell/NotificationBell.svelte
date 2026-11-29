<script lang="ts">
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { onMount, onDestroy, untrack } from 'svelte';
  import { panelTransition } from './panelTransition';
  import { page } from '$app/stores';
  import { activeCreationDraftId } from '$lib/forms/activeCreationDraft';
  import { draftNotificationsRevision } from '$lib/components/vehicle/creationLifecycle';
  import { Car, Check, ChevronRight, Clock, FileEdit, ListChecks } from 'lucide-svelte';
  import ContactNotificationList from './ContactNotificationList.svelte';
  import BrandBell from '$lib/components/brand/icons/BrandBell.svelte';
  import { activityStyle as styleForType } from '$lib/activity/activityPresentation';
  import type { NotificationsPayload } from '$lib/server/notifications';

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

  function toggle() {
    isOpen = !isOpen;
    if (isOpen) void load();
  }

  function close() {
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
    class="relative inline-flex items-center justify-center border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors"
    style="box-sizing: border-box; flex-shrink: 0; padding: 0; width: 44px; height: 44px; border-radius: 50%;"
    aria-label="Alertas"
    aria-expanded={isOpen}
    aria-haspopup="dialog"
    aria-controls={isOpen ? panelId : undefined}
  >
    <BrandBell class="h-[16px] w-[16px]" />
    {#if badge > 0}
      <span
        class="absolute -top-1 -right-1 min-w-[16px] h-[14px] px-[3px] flex items-center justify-center bg-[var(--color-warning)] text-[var(--color-bg-0)] font-mono text-[9.5px] font-semibold tabular-nums"
        style="border-radius: 3px;"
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
      class="alerts-panel fixed left-2 right-2 top-[76px] w-auto max-h-[calc(100dvh-88px)] overflow-y-auto md:absolute md:left-auto md:right-0 md:top-[calc(100%+8px)] md:w-[360px] md:max-h-[calc(100dvh-92px)] border border-[var(--color-border)] shadow-xl z-50 panel-surface"
      style="border-radius: var(--radius-card);"
      role="dialog"
      aria-label="Alertas"
      transition:panelTransition
    >
      <header
        class="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--color-border)]"
      >
        <div class="flex items-center gap-2.5">
          <BrandBell class="h-[18px] w-[18px] text-[var(--color-text)]" />
          <div class="h-[18px] w-[1.5px] bg-[var(--color-red)]"></div>
          <h3
            class="font-display text-[18px] font-bold italic uppercase tracking-[-0.01em] leading-none text-[var(--color-text)]"
          >
            Alertas
          </h3>
        </div>
        {#if badge > 0}
          <span
            class="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-warning)] font-semibold"
          >
            {badge} pendente{badge === 1 ? '' : 's'}
          </span>
        {/if}
        <button
          type="button"
          aria-label="Fechar alertas"
          class="inline-flex min-h-11 min-w-11 items-center justify-center"
          onclick={() => {
            close();
            buttonEl?.focus({ preventScroll: true });
          }}>×</button
        >
      </header>

      {#if loadError}<div role="status" class="px-4 py-3 text-sm">
          <p>{loadError}</p>
          <button type="button" class="underline min-h-11" onclick={() => void load()}
            >Tentar novamente</button
          >
        </div>{/if}

      {#if loading && !data}
        <div
          class="p-6 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-faint)]"
        >
          A carregar…
        </div>
      {:else if !data}
        <div
          class="p-6 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-faint)]"
        >
          Sem dados
        </div>
      {:else}
        {#if badge === 0}
          <p class="empty-alerts"><Check size={16} /> Sem alertas pendentes</p>
        {/if}
        {#if data.contacts?.items.length}
          <ContactNotificationList items={data.contacts.items} onDelete={(id) => updateContact(id)} onSeen={(id) => updateContact(id, true)} deletingId={contactDeleting} onNavigate={closeOnNavigation} />
        {/if}
        {#snippet alertRow(label: string, count: number, path: string, Icon: typeof Car)}
          <a class="alert-row" href={crmPath(path)} onclick={closeOnNavigation}>
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span><b>{count}</b><ChevronRight size={14} aria-hidden="true" />
          </a>
        {/snippet}
        {#if data.alerts.tasksDueOrOverdue || data.alerts.remindersToday}
          <section class="alert-section deadlines" aria-label="Prazos e lembretes">
            <h4>Prazos e lembretes</h4>
            {#if data.alerts.tasksDueOrOverdue}
              {@render alertRow('Tarefas para hoje ou em atraso', data.alerts.tasksDueOrOverdue, data.alerts.singleDueId ? '/tarefas/' + encodeURIComponent(data.alerts.singleDueId) + '/editar' : '/tarefas?attention=due', ListChecks)}
            {/if}
            {#if data.alerts.remindersToday}
              {@render alertRow('Lembretes de hoje', data.alerts.remindersToday, data.alerts.singleReminderId ? '/tarefas/' + encodeURIComponent(data.alerts.singleReminderId) + '/editar' : '/tarefas?attention=reminders', Clock)}
            {/if}
          </section>
        {/if}
        {#if data.alerts.stockAged || data.alerts.draftVehicles}
          <section class="alert-section stock" aria-label="Stock a rever">
            <h4>Stock a rever</h4>
            {#if data.alerts.stockAged}
              {@render alertRow(data.alerts.stockAgingDays ? 'Em stock há mais de ' + data.alerts.stockAgingDays + ' dias' : 'Em stock acima do prazo', data.alerts.stockAged, data.alerts.singleStockId ? '/viaturas/' + encodeURIComponent(data.alerts.singleStockId) : '/viaturas?agedStock=true', Car)}
            {/if}
            {#if data.alerts.draftVehicles}
              {@render alertRow('Viaturas em rascunho', data.alerts.draftVehicles, data.alerts.singleDraftId ? '/viaturas/' + encodeURIComponent(data.alerts.singleDraftId) + '/editar' : '/viaturas?status=DRAFT', FileEdit)}
            {/if}
          </section>
        {/if}

        {#if data.recent.length}
        <section class="recent-section" aria-label="Atividade recente">
          <h4>Atividade recente</h4>
            <ul class="divide-y divide-[var(--color-border)]">
              {#each data.recent.slice(0, 3) as item (item.id)}
                {@const href = hrefFor(item)}
                {@const s = styleForType(item.type)}
                {@const Icon = s.icon}
                <li>
                  {#if href}
                    <a
                      {href}
                      onclick={closeOnNavigation}
                      class="w-full flex items-start gap-2.5 px-4 py-2 text-left hover:bg-[color-mix(in_oklab,var(--color-red)_5%,transparent)] transition-colors"
                    >
                      <Icon class="h-3.5 w-3.5 flex-shrink-0 mt-0.5" style="color: {s.color};" />
                      <span
                        class="font-mono text-[10px] tabular-nums text-[var(--color-text-faint)] w-9 flex-shrink-0 pt-0.5"
                      >
                        {relTime(item.createdAt)}
                      </span>
                      <span
                        class="text-[12.5px] text-[var(--color-text-muted)] flex-1 leading-snug"
                      >
                        {item.message}
                      </span>
                    </a>
                  {:else}
                    <div class="flex items-start gap-2.5 px-4 py-2">
                      <Icon class="h-3.5 w-3.5 flex-shrink-0 mt-0.5" style="color: {s.color};" />
                      <span
                        class="font-mono text-[10px] tabular-nums text-[var(--color-text-faint)] w-9 flex-shrink-0 pt-0.5"
                      >
                        {relTime(item.createdAt)}
                      </span>
                      <span
                        class="text-[12.5px] text-[var(--color-text-muted)] flex-1 leading-snug"
                      >
                        {item.message}
                      </span>
                    </div>
                  {/if}
                </li>
              {/each}
            </ul>
        </section>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .alert-section { --accent: var(--color-text-muted); padding: .85rem 1rem .65rem; border-bottom: 1px solid var(--color-border); }
  .deadlines { --accent: var(--color-warning); }
  .alert-section h4, .recent-section h4 { font-size: .85rem; font-weight: 650; margin: 0 0 .35rem; }
  .recent-section { padding-block: .8rem .45rem; }
  .recent-section h4 { padding-inline: 1rem; color: var(--color-text-muted); }
  .alert-row { display: grid; align-items: center; grid-template-columns: 1rem 1fr auto .875rem; gap: .65rem; min-height: 42px; padding: .35rem .4rem; border-radius: var(--radius-btn); font-size: .8rem; }
  .alert-row :global(svg:first-child) { color: var(--accent); }
  .alert-row :global(svg:last-child) { color: var(--color-text-muted); }
  .alert-row b { font-variant-numeric: tabular-nums; font-size: .75rem; padding: .1rem .45rem; background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: .35rem; }
  .alert-row:hover, .alert-row:focus-visible { background: color-mix(in srgb, var(--color-text) 6%, transparent); }
  .empty-alerts { display: flex; align-items: center; justify-content: center; gap: .5rem; padding: 1.1rem; color: var(--color-text-muted); font-size: .85rem; }

  .alerts-panel {
    transform-origin: top right;
  }
  @media (max-width: 767px) {
    :global(.topbar) .alert-anchor {
      position: static;
    }
    :global(.topbar) .alerts-panel {
      position: absolute;
      top: calc(100% + 7px);
      transform-origin: top center;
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
