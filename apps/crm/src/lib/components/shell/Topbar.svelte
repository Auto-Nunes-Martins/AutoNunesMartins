<script lang="ts">
  import { crmPath, crmRoute } from '$lib/paths';
  import { page, navigating } from '$app/stores';
  import { flushSync, onMount } from 'svelte';
  import { afterNavigate, beforeNavigate } from '$app/navigation';
  import { Menu, X } from 'lucide-svelte';
  import ContextBack from './ContextBack.svelte';
  import { transitionLocation } from './locationTransition';
  import {
    listContext,
    recordTarget,
    returnStep,
    type ReturnStep,
  } from '$lib/lists/navigationContext';
  import BrandPlus from '$lib/components/brand/icons/BrandPlus.svelte';
  import BrandSearch from '$lib/components/brand/icons/BrandSearch.svelte';

  import ThemeToggle from '$lib/components/brand/ThemeToggle.svelte';
  import NotificationBell from '$lib/components/shell/NotificationBell.svelte';
  import GlobalSearch from '$lib/components/shell/GlobalSearch.svelte';
  import type { SearchHit } from './searchNavigation';
  import { mobileDrawer } from '$lib/stores/sidebar';
  import { CarFront, ListPlus, UserPlus } from 'lucide-svelte';
  import { quickTask } from '$lib/stores/quickTask';

  interface Props {
    crumbs?: string[];
    showAddVehicle?: boolean;
    hasAlerts?: boolean;
    userKey?: string;
  }

  let { crumbs, showAddVehicle = true, hasAlerts = false, userKey = '' }: Props = $props();
  const currentPath = $derived(crmRoute($page.url.pathname).replace(/\/$/, ''));
  // Kit publishes the destination after the leave guards, before page data arrives.
  // Keep the same trail through the commit, even when the new page takes a while.
  const destination = $derived($navigating?.to?.route.id ? $navigating.to : null);
  const route = $derived(
    destination ? crmRoute(destination.url.pathname).replace(/\/$/, '') : currentPath,
  );
  let lists = $state<Record<string, string>>({});
  let trail = $state<ReturnStep[]>([]);
  let leaving: ReturnStep | undefined;
  let stopRestore: (() => void) | undefined;
  beforeNavigate(({ from, to }) => {
    stopRestore?.();
    const active = document.activeElement?.closest<HTMLAnchorElement>('a[href]');
    leaving =
      from && to?.route.id
        ? returnStep(
            crmRoute(from.url.pathname),
            from.url.search + from.url.hash,
            window.scrollY,
            active?.href,
          )
        : undefined;
  });
  function restore(step: ReturnStep) {
    const events = new AbortController();
    const observer = new ResizeObserver(apply);
    const timeout = setTimeout(stop, 1800);
    function stop() {
      events.abort();
      observer.disconnect();
      clearTimeout(timeout);
    }
    function apply() {
      if (events.signal.aborted) return;
      const root = document.scrollingElement ?? document.documentElement;
      const target = Math.min(step.top, root.scrollHeight - window.innerHeight);
      if (target > 0) window.scrollTo({ top: target, behavior: 'instant' });
      if (target >= step.top) {
        if (step.link)
          Array.from(document.links)
            .find((el) => el.href === step.link && el.getClientRects().length)
            ?.focus({ preventScroll: true });
        stop();
      }
    }
    for (const name of ['pointerdown', 'wheel', 'keydown', 'touchstart'])
      window.addEventListener(name, stop, { signal: events.signal, passive: true });
    observer.observe(document.body);
    requestAnimationFrame(apply);
    return stop;
  }
  let fromCancelledSales = $state(false);
  $effect(() => {
    userKey;
    lists = {};
    trail = [];
    leaving = undefined;
    stopRestore?.();
  });
  const parent = $derived.by(() => {
    const search = destination?.url.search ?? $page.url.search;
    const target = recordTarget(route, search);
    const prev = trail.at(-1);
    if (!destination && prev && target)
      return {
        title: target.title,
        label: prev.label,
        compact: prev.label.startsWith('Ficha') ? 'Voltar' : undefined,
        href: prev.href,
      };
    if (route === '/oportunidades') return null;
    const fromCancelled =
      destination && $navigating?.from && $navigating.from.url.pathname !== destination.url.pathname
        ? crmRoute($navigating.from.url.pathname) === '/vendas/anuladas'
        : fromCancelledSales;
    if (fromCancelled && target?.href === '/vendas' && route !== '/vendas/anuladas')
      return { ...target, href: '/vendas/anuladas', label: 'Vendas anuladas', compact: 'Anuladas' };
    return target;
  });

  const resolvedCrumbs = $derived.by<string[]>(() => {
    if (crumbs) return crumbs;
    if (route === '/dashboard') return ['Hoje'];
    if (route.startsWith('/viaturas')) return ['Viaturas'];
    if (route.startsWith('/clientes')) return ['Clientes'];
    if (route.startsWith('/tarefas')) return ['Tarefas'];
    if (route.startsWith('/oportunidades')) return ['Oportunidades'];
    if (route.startsWith('/vendas')) return ['Vendas'];
    if (route.startsWith('/financeiro')) return ['Financeiro'];
    if (route.startsWith('/atividade')) return ['Atividade'];
    if (route.startsWith('/guia')) return ['Guia de Fluxo'];
    if (route.startsWith('/site/reviews')) return ['Site público', 'Avaliações'];
    if (route === '/site/campanhas') return ['Site público', 'Campanhas'];
    if (route.startsWith('/site')) return ['Site público', 'Destaques'];
    if (route.startsWith('/equipa')) return ['Equipa e acessos'];
    if (route.startsWith('/definicoes')) return ['Definições'];
    return ['Hoje'];
  });

  // The active leaf crumb doubles as the mobile page title since the full
  // breadcrumb trail is hidden below md (path is implied by hamburger nav).
  const pageTitle = $derived(resolvedCrumbs[resolvedCrumbs.length - 1] ?? 'Hoje');

  // Mobile search-expansion state. When true, the search takes over the
  // entire topbar row and the other action buttons are hidden.
  let mobileSearchOpen = $state(false);
  let notificationsOpen = $state(false);
  let scrollHidden = $state(false);
  let searchToggle: HTMLButtonElement;
  let searchHost = $state<HTMLDivElement>();
  let searchLayer: HTMLDivElement;
  let compactSearch: ReturnType<typeof GlobalSearch>;
  let header: HTMLElement;
  let lastRoute = '';
  $effect.pre(() => {
    const previous = lastRoute;
    lastRoute = route;
    if (previous && header && route !== previous)
      return transitionLocation(header, previous.startsWith(route + '/'));
  });
  let scrollAnchor = 0;
  let ignoreScrollUntil = 0;
  let restoringNavigation = $state(false);
  let navigationFrame = 0;
  let searchScroll: { x: number; y: number; until: number } | undefined;
  let adding = $state(false);
  let addButton: HTMLButtonElement;
  let createMenu: HTMLDivElement;
  $effect(() => {
    if (!adding) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !createMenu.contains(event.target)) adding = false;
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        adding = false;
        addButton.focus({ preventScroll: true });
      }
    }
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  });
  const pinned = $derived(adding || mobileSearchOpen || $mobileDrawer || notificationsOpen);

  function syncSearchTrigger() {
    const trigger = searchToggle.getBoundingClientRect();
    if (!trigger.width) return;
    const layer = searchLayer.getBoundingClientRect();
    searchLayer.style.setProperty('--search-trigger-left', `${trigger.left - layer.left}px`);
    searchLayer.style.setProperty('--search-trigger-width', `${trigger.width}px`);
  }

  function openSearch() {
    if ($mobileDrawer) return;
    searchScroll = undefined;
    quickTask.close();
    notificationsOpen = false;
    scrollHidden = false;
    syncSearchTrigger();
    // Focus within the activating click, while iOS can still open the keyboard.
    flushSync(() => (mobileSearchOpen = true));
    compactSearch?.focus();
  }

  function closeSearch(restoreFocus = true) {
    const { scrollX: x, scrollY: y } = window;
    scrollAnchor = Math.max(0, y);
    ignoreScrollUntil = performance.now() + 260;
    searchScroll = { x, y, until: performance.now() + 550 };
    if (
      document.activeElement instanceof HTMLElement &&
      searchLayer.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    flushSync(() => (mobileSearchOpen = false));
    if (restoreFocus) searchToggle?.focus({ preventScroll: true });
    restoreSearchScroll();
    requestAnimationFrame(restoreSearchScroll);
  }

  function restoreSearchScroll() {
    if (!searchScroll || performance.now() > searchScroll.until) return;
    const { x, y } = searchScroll;
    if (window.scrollX !== x || window.scrollY !== y) {
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
  }

  afterNavigate(({ from, to, type }) => {
    const currentHref = currentPath + $page.url.search + $page.url.hash;
    const prior = trail.map((s) => s.href).lastIndexOf(currentHref);
    if (prior >= 0) {
      const step = trail[prior]!;
      trail = trail.slice(0, prior);
      if (type !== 'popstate') stopRestore = restore(step);
    } else if (from && to && from.url.pathname !== to.url.pathname) {
      if (!recordTarget(currentPath, to.url.search)) trail = [];
      else if (leaving && type !== 'form') trail = [...trail.slice(-7), leaving];
      else trail = [];
    } else if (currentPath === '/oportunidades' && !$page.url.searchParams.get('id')) trail = [];
    leaving = undefined;
    adding = false;
    const previousPath = from && crmRoute(from.url.pathname);
    fromCancelledSales = previousPath === '/vendas/anuladas';
    const previous = from && listContext(crmRoute(from.url.pathname), from.url.search);
    if (previous) lists[previous.section] = previous.href;
    const current = listContext(currentPath, $page.url.search);
    if (current) lists[current.section] = current.href;
    searchScroll = undefined;
    scrollAnchor = Math.max(0, window.scrollY);
    scrollHidden = false;
    mobileSearchOpen = false;
    ignoreScrollUntil = performance.now() + 100;
    cancelAnimationFrame(navigationFrame);
    navigationFrame = requestAnimationFrame(() => {
      navigationFrame = requestAnimationFrame(() => {
        scrollAnchor = Math.max(0, window.scrollY);
        restoringNavigation = false;
      });
    });
  });

  $effect(() => {
    if ($quickTask || $mobileDrawer) mobileSearchOpen = false;
  });
  $effect(() => {
    if (!mobileSearchOpen) compactSearch?.reset();
  });

  onMount(() => {
    const stopNavigation = navigating.subscribe((navigation) => {
      if (!navigation) {
        if (ignoreScrollUntil === Infinity) {
          ignoreScrollUntil = performance.now() + 100;
          scrollAnchor = Math.max(0, window.scrollY);
          restoringNavigation = false;
        }
        return;
      }
      // Establish the fixed-header geometry before the new route restores its scroll.
      flushSync(() => {
        restoringNavigation = true;
        scrollHidden = false;
      });
      ignoreScrollUntil = Infinity;
    });
    const mobile = window.matchMedia('(max-width: 767px)');
    const searchResize = new ResizeObserver(syncSearchTrigger);
    searchResize.observe(header);
    searchResize.observe(searchToggle);
    syncSearchTrigger();
    function onScroll() {
      const y = Math.max(0, window.scrollY);
      if (!mobile.matches || pinned || y <= 0 || performance.now() < ignoreScrollUntil) {
        scrollHidden = false;
      } else if (Math.abs(y - scrollAnchor) < 5) {
        return;
      } else {
        scrollHidden = y > scrollAnchor;
      }
      scrollAnchor = y;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    const reveal = (event: Event) => {
      ignoreScrollUntil = performance.now() + Number((event as CustomEvent<number>).detail || 550);
      scrollAnchor = Math.max(0, window.scrollY);
      scrollHidden = false;
    };
    window.addEventListener('crm:reveal', reveal);
    mobile.addEventListener('change', onScroll);
    const viewport = window.visualViewport;
    const syncViewport = () => {
      if (!viewport || viewport.scale !== 1) return;
      const keyboard =
        mobile.matches &&
        innerHeight - viewport.height > 125 &&
        !!document.activeElement?.matches('input,textarea,[contenteditable=true]');
      document.documentElement.toggleAttribute('data-keyboard', keyboard);
      header.style.setProperty('--tb-visible-height', `${viewport.height}px`);
      header.style.setProperty('--tb-visible-top', `${Math.max(0, viewport.offsetTop)}px`);
    };
    syncViewport();
    const resizeViewport = () => {
      syncViewport();
      restoreSearchScroll();
    };
    viewport?.addEventListener('resize', resizeViewport);
    document.addEventListener('focusin', syncViewport);
    document.addEventListener('focusout', syncViewport);
    viewport?.addEventListener('scroll', syncViewport);
    const key = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !mobileSearchOpen &&
        searchHost &&
        !searchHost.getClientRects().length
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openSearch();
      }
    };
    const dismissOutside = (event: PointerEvent) => {
      searchScroll = undefined;
      if (mobileSearchOpen && !searchLayer.contains(event.target as Node)) closeSearch(false);
    };
    const cancelScrollRestore = () => (searchScroll = undefined);
    const dismissEscape = (event: KeyboardEvent) => {
      if (mobileSearchOpen && event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        closeSearch();
      }
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    window.addEventListener('wheel', cancelScrollRestore, { passive: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('keydown', dismissEscape);
    return () => {
      stopNavigation();
      cancelAnimationFrame(navigationFrame);
      searchResize.disconnect();
      document.removeEventListener('pointerdown', dismissOutside, true);
      window.removeEventListener('wheel', cancelScrollRestore);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keydown', dismissEscape);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('crm:reveal', reveal);
      mobile.removeEventListener('change', onScroll);
      viewport?.removeEventListener('resize', resizeViewport);
      document.removeEventListener('focusin', syncViewport);
      document.removeEventListener('focusout', syncViewport);
      document.documentElement.removeAttribute('data-keyboard');
      viewport?.removeEventListener('scroll', syncViewport);
    };
  });
  let recentHits = $state<SearchHit[]>([]);
  $effect(() => {
    userKey;
    recentHits = [];
  });
</script>

<div
  class="topbar-slot"
  class:scroll-hidden={scrollHidden && !pinned}
  class:restoring-navigation={restoringNavigation}
>
  <header
    class="topbar relative px-4 py-3 border-b border-[var(--color-border)]"
    class:searching={mobileSearchOpen}
    bind:this={header}
  >
    <div
      class="tb-normal flex items-center gap-3 md:gap-4"
      class:search-open={mobileSearchOpen}
      inert={mobileSearchOpen}
    >
      <!-- Hamburger (mobile only) — toggles the sidebar drawer.
         Visibility owned by .tb-icbtn's media query, not `md:hidden`. -->
      <button
        id="crm-drawer-trigger"
        type="button"
        class="crm-round-icon tb-icbtn tb-drawer-toggle"
        onclick={() => mobileDrawer.toggle()}
        aria-label="Abrir menu"
        aria-expanded={$mobileDrawer}
        aria-controls="crm-sidebar"
      >
        <Menu class="h-5 w-5" />
      </button>

      {#if parent}
        <div class="tb-return">
          <ContextBack
            {parent}
            href={trail.at(-1)?.href === parent.href
              ? parent.href
              : (lists[parent.href.slice(1)] ?? parent.href)}
          />
        </div>
      {:else}
        <!-- Breadcrumbs (desktop) -->
        <div class="tb-breadcrumbs items-center gap-2" title={resolvedCrumbs.join(' / ')}>
          <div class="crumb-trail flex items-center gap-2 text-[13px]">
            {#each resolvedCrumbs as crumb, i (i)}
              {#if i > 0}
                <span class="crumb-divider" data-location-divider aria-hidden="true">›</span>
              {/if}
              <span
                data-location-label
                aria-current={i === resolvedCrumbs.length - 1 ? 'page' : undefined}
                class={i === resolvedCrumbs.length - 1
                  ? 'text-[var(--color-text)] font-semibold'
                  : 'text-[var(--color-text-muted)]'}
              >
                {crumb}
              </span>
            {/each}
          </div>
        </div>

        <!-- Compact headers show the current page title. -->
        <div class="tb-page-title items-center gap-2 flex-1 min-w-0">
          <span
            data-location-label
            class="text-[15px] text-[var(--color-text)] font-semibold truncate"
          >
            {#if pageTitle === 'Oportunidades'}<span class="md:hidden">Pedidos</span><span
                class="hidden md:inline">Oportunidades</span
              >{:else}{pageTitle === 'Equipa e acessos'
                ? 'Equipa'
                : pageTitle === 'Guia de Fluxo'
                  ? 'Guia'
                  : pageTitle}{/if}
          </span>
        </div>
      {/if}
      <!-- Available header width decides whether search is inline or opened
       by its compact trigger, including when the desktop sidebar is visible. -->
      <div class="tb-search-inline flex-1 min-w-0" bind:this={searchHost}>
        <GlobalSearch {userKey} bind:recentHits />
      </div>

      <div class="tb-actions flex items-center gap-2 flex-shrink-0 ml-auto">
        <!-- Mobile-only search icon button (replaces inline search field). -->
        <button
          type="button"
          class="crm-round-icon tb-icbtn tb-search-toggle"
          bind:this={searchToggle}
          onclick={openSearch}
          aria-label="Pesquisar"
          aria-expanded={mobileSearchOpen}
        >
          <BrandSearch class="h-4 w-4" />
        </button>

        <!-- Show the theme toggle on desktop; mobile uses the sidebar drawer. Export actions belong to each section rather than the topbar, whose former control was never connected to an endpoint. -->
        <div class="tb-theme">
          <ThemeToggle size={44} round />
        </div>

        <NotificationBell bind:isOpen={notificationsOpen} />

        <div class="create-menu" bind:this={createMenu}>
          <button
            type="button"
            class="create-trigger"
            aria-label="Criar"
            aria-expanded={adding}
            bind:this={addButton}
            onclick={() => (adding = !adding)}
          >
            <BrandPlus class="h-4 w-4" /><span>Criar</span>
          </button>
          <div class="create-options" class:visible={adding} inert={!adding}>
            {#if showAddVehicle && currentPath !== '/viaturas/nova' && $page.data?.access?.createVehicle}
              <a href={crmPath('/viaturas/nova')}><CarFront size={18} />Adicionar viatura</a>
            {/if}
            <button
              type="button"
              data-quick-task
              aria-haspopup="dialog"
              onclick={() => {
                addButton.focus({ preventScroll: true });
                adding = false;
                quickTask.open();
              }}
            >
              <ListPlus size={18} />Nova tarefa rápida
            </button>
            {#if currentPath !== '/clientes/novo'}<a href={crmPath('/clientes/novo')}
                ><UserPlus size={18} />Novo cliente</a
              >{/if}
          </div>
        </div>
      </div>
    </div>
    <div
      class="tb-search-expanded flex items-center gap-2"
      bind:this={searchLayer}
      inert={!mobileSearchOpen}
    >
      <GlobalSearch {userKey} bind:recentHits bind:this={compactSearch} onDismiss={closeSearch} />
      <button
        type="button"
        class="crm-round-icon tb-icbtn tb-search-close"
        onclick={() => closeSearch()}
        aria-label="Fechar pesquisa"
      >
        <X class="h-5 w-5" />
      </button>
    </div>
  </header>
</div>

<style>
  .restoring-navigation .topbar {
    transition: none;
  }
  .topbar {
    container-type: inline-size;
    --tb-feedback: 170ms ease-out;
    background: transparent;
  }
  @media (min-width: 768px) {
    .topbar {
      --topbar-gutter: 1.5rem;
      display: grid;
      align-content: center;
      height: var(--crm-desktop-header-height);
      padding-block: 0;
      padding-inline: var(--topbar-gutter);
      border-bottom-color: transparent;
    }
    .topbar::after {
      content: '';
      position: absolute;
      inset-inline: var(--topbar-gutter);
      inset-block-end: -1px;
      height: 1px;
      background: var(--color-border);
      pointer-events: none;
    }
  }
  .tb-normal > :not(.tb-actions),
  .tb-actions > :global(*) {
    transition:
      opacity 125ms ease 90ms,
      translate 240ms var(--ease-brand);
  }
  .search-open > :not(.tb-actions),
  .search-open .tb-actions > :global(*) {
    opacity: 0;
    transition:
      opacity 135ms ease,
      translate 240ms var(--ease-brand);
  }
  .search-open > :not(.tb-actions) {
    translate: -8px 0;
  }
  .search-open .tb-actions > :global(:not(.tb-search-toggle)) {
    translate: 8px 0;
  }
  .search-open .tb-actions > .tb-search-toggle {
    transition: opacity 65ms ease;
  }
  .tb-search-expanded {
    position: absolute;
    inset: 0 16px;
    opacity: 0;
    transition: opacity 130ms ease 100ms;
  }
  .searching .tb-search-expanded {
    opacity: 1;
    transition: opacity 65ms ease;
  }
  .tb-search-expanded > :global(.gs-root) {
    max-width: none;
    margin-inline: 0;
  }
  .tb-search-expanded :global(.gs-input-shell) {
    --search-start: var(--search-trigger-left, 0px);
    --search-width: var(--search-trigger-width, 44px);
    margin-left: var(--search-start);
    margin-right: calc(100% - var(--search-start) - var(--search-width));
    border-radius: 22px;
    overflow: hidden;
    transition:
      margin 240ms var(--ease-brand),
      border-radius 240ms var(--ease-brand),
      border-color 120ms ease;
  }
  .searching .tb-search-expanded :global(.gs-input-shell) {
    margin-inline: 0;
    border-radius: 10px;
  }
  .tb-search-expanded :global(.gs-input-shell input),
  .tb-search-expanded :global(.gs-input-shell kbd) {
    opacity: 0;
    transition: opacity 85ms ease;
  }
  .searching .tb-search-expanded :global(.gs-input-shell input),
  .searching .tb-search-expanded :global(.gs-input-shell kbd) {
    opacity: 1;
    transition: opacity 130ms ease 60ms;
  }
  .tb-icbtn.tb-search-close {
    opacity: 0;
    transition: opacity 90ms ease;
  }
  .searching .tb-icbtn.tb-search-close {
    opacity: 1;
    transition: opacity 130ms ease 95ms;
  }
  .tb-search-expanded :global(.gs-scroll) {
    max-height: min(
      var(--gs-list-max-height),
      max(64px, calc(var(--tb-visible-height, 100dvh) - 150px))
    );
  }
  .tb-search-expanded :global(.gs-dropdown) {
    /* Include the close button's column so long results have room on phones. */
    inset-inline-end: calc(-44px - 0.5rem);
  }
  @media (min-width: 768px) {
    .tb-search-expanded {
      inset-inline: 24px;
    }
  }
  @media (max-width: 767px) {
    .topbar-slot {
      height: 69px;
    }
    .topbar {
      background: var(--color-bg-0);
      position: fixed;
      top: 0;
      inset-inline: 0;
      z-index: 25;
      transition:
        transform 200ms ease,
        visibility 200ms;
    }
    .topbar.searching {
      top: var(--tb-visible-top, 0px);
    }
    .scroll-hidden .topbar {
      transform: translateY(-100%);
      visibility: hidden;
      pointer-events: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .topbar,
    .topbar .tb-normal > :not(.tb-actions),
    .topbar .tb-actions > :global(*),
    .topbar .search-open .tb-actions > .tb-search-toggle,
    .topbar .tb-search-expanded,
    .topbar .tb-search-expanded :global(.gs-input-shell),
    .topbar .tb-search-expanded :global(.gs-input-shell input),
    .topbar .tb-search-expanded :global(.gs-input-shell kbd),
    .topbar .tb-icbtn.tb-search-close {
      transition: none;
    }
  }
  /* Reserve one label column across routes; text length cannot move search. */
  .tb-breadcrumbs,
  .tb-return {
    flex: 0 0 clamp(260px, 22cqw, 280px);
    min-width: 0;
  }
  .crumb-trail {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  .crumb-trail > span {
    flex-shrink: 0;
  }
  .crumb-divider {
    color: var(--color-text-faint);
    font-size: 15px;
  }
  .crumb-trail > [aria-current] {
    font-weight: 650;
    letter-spacing: -0.01em;
  }
  .tb-return {
    display: flex;
    align-items: center;
    gap: 10px;
    white-space: nowrap;
    font-size: 13px;
  }
  .create-menu {
    position: relative;
  }
  .create-menu :is(button, a) {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    min-width: 44px;
    border-radius: var(--radius-btn);
    font: 600 14px/1.4 var(--font-sans);
  }
  .create-trigger {
    justify-content: center;
    padding: 0 16px;
    background: var(--color-text);
    color: var(--color-bg-0);
  }
  .create-trigger:is(:hover, [aria-expanded='true']) {
    background: var(--color-red);
    color: white;
  }
  .create-options {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    display: grid;
    min-width: 220px;
    z-index: 10;
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: 8px;
    box-shadow: var(--shadow-floating);
    padding: 6px;
    max-height: calc(100dvh - 96px);
    overflow: auto;
    visibility: hidden;
    opacity: 0;
    transform: translateY(-5px);
  }
  .create-options.visible {
    visibility: visible;
    opacity: 1;
    transform: none;
  }
  .create-options :is(a, button) {
    padding-inline: 12px;
    color: var(--color-text);
  }
  .create-options :is(a, button):is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
  }
  .create-options :is(a, button):focus-visible {
    outline-offset: -2px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .create-trigger,
    .create-trigger :global(svg) {
      transition:
        background 0.16s,
        rotate 0.24s var(--ease-brand);
    }
    .create-trigger[aria-expanded='true'] :global(svg) {
      rotate: 45deg;
    }
    .create-options {
      transition:
        visibility 0.18s,
        opacity 0.18s,
        transform 0.2s var(--ease-brand);
    }
  }
  .tb-theme :global(button.crm-round-icon),
  .tb-actions :global(.alert-anchor > button.crm-round-icon) {
    border-color: transparent;
    transition:
      background-color var(--tb-feedback),
      color var(--tb-feedback),
      border-color var(--tb-feedback);
  }
  .tb-theme :global(button.crm-round-icon:hover),
  .tb-actions :global(.alert-anchor > button.crm-round-icon:is(:hover, [aria-expanded='true'])) {
    color: var(--color-text);
    background-color: var(--color-interaction-hover);
    border-color: var(--color-border-strong);
  }

  .crumb-trail > span:last-child {
    min-width: 0;
    flex-shrink: 1;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tb-breadcrumbs,
  .tb-search-inline {
    display: flex;
  }
  .tb-theme {
    display: inline-flex;
  }
  .tb-page-title {
    display: none;
  }
  .tb-icbtn.tb-search-close {
    display: inline-flex;
  }
  .tb-icbtn:is(.tb-search-toggle, .tb-search-close) {
    border-radius: 50%;
  }
  @container (max-width: 900px) {
    .tb-return {
      flex: 1;
    }
    .tb-breadcrumbs,
    .tb-search-inline,
    .create-trigger span {
      display: none;
    }
    .create-trigger {
      padding: 0;
    }
    .tb-page-title {
      display: flex;
    }
    .tb-icbtn.tb-search-toggle {
      display: inline-flex;
    }
  }
  @container (max-width: 520px) {
    .tb-theme {
      display: none;
    }
  }
  /*
    The menu follows the sidebar's mobile breakpoint. Search follows the
    header's available width; its close button remains available while open.

    Visibility is owned here (not via Tailwind's `md:hidden`) because the
    Svelte-scoped `.tb-icbtn.svelte-xxx` selector has higher specificity
    than a flat utility class, so its `display: inline-flex` would beat
    `md:hidden` and the buttons would leak onto desktop.

    44px touch target, matching the shared actions and search field.
  */
  .tb-icbtn {
    display: none;
    align-items: center;
    justify-content: center;
    height: 44px;
    width: 44px;
    border: 1px solid var(--color-border);
    background: transparent;
    color: var(--color-text-muted);
    border-radius: var(--radius-btn);
    flex-shrink: 0;
    transition:
      color 0.12s,
      border-color 0.12s,
      background 0.12s;
  }
  @media (max-width: 767px) {
    .tb-icbtn {
      display: inline-flex;
    }
  }
  .tb-icbtn:hover {
    color: var(--color-text);
    border-color: var(--color-border-strong);
    background: rgba(255, 255, 255, 0.025);
  }
  .tb-icbtn.tb-drawer-toggle {
    border-radius: 50%;
  }
  :global([data-theme='light']) .tb-icbtn:hover {
    background: rgba(0, 0, 0, 0.025);
  }
  @media (max-width: 360px) {
    .topbar {
      padding-inline: 8px;
    }
    .tb-normal,
    .tb-actions {
      gap: 4px;
    }
    .tb-page-title span {
      font-size: 14px;
      letter-spacing: -0.025em;
    }
  }
</style>
