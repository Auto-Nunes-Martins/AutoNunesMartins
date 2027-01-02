<script lang="ts">
  import { crmPath, crmRoute } from '$lib/paths';
  import { page, navigating } from '$app/stores';
  import { flushSync, onMount } from 'svelte';
  import { afterNavigate, beforeNavigate } from '$app/navigation';
  import { Search, X } from 'lucide-svelte';
  import { useClerkContext } from 'svelte-clerk';
  import PrimaryNav from './MobileBottomNav.svelte';
  import Wordmark from '../brand/Wordmark.svelte';
  import Portrait from '../common/Portrait.svelte';
  import CreateMenu from './CreateMenu.svelte';
  import ContextBack from './ContextBack.svelte';
  import { transitionLocation } from './locationTransition';
  import {
    listContext,
    recordTarget,
    returnStep,
    type ReturnStep,
  } from '$lib/lists/navigationContext';

  import ThemeToggle from '$lib/components/brand/ThemeToggle.svelte';
  import NotificationBell from '$lib/components/shell/NotificationBell.svelte';
  import GlobalSearch from '$lib/components/shell/GlobalSearch.svelte';
  import type { SearchHit } from './searchNavigation';
  import { mobileDrawer } from '$lib/stores/sidebar';
  import { quickTask } from '$lib/stores/quickTask';

  interface Props {
    crumbs?: string[];
    showAddVehicle?: boolean;
    hasAlerts?: boolean;
    userKey?: string;
  }

  let { showAddVehicle = true, userKey = '' }: Props = $props();
  const clerk = useClerkContext();
  const operator = $derived($page.data.currentUser?.name || clerk.user?.fullName || 'Conta');
  const home = $derived($page.data?.access?.dashboard === 'off' ? '/viaturas' : '/dashboard');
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
        compact:
          prev.label === 'Ficha da viatura'
            ? 'Viatura'
            : prev.label === 'Ficha do cliente'
              ? 'Cliente'
              : prev.label === 'Ficha da venda'
                ? 'Venda'
                : undefined,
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
  const pinned = $derived(mobileSearchOpen || $mobileDrawer || notificationsOpen);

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
      if (document.querySelector('dialog:modal')) return;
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
  <header class="topbar relative" class:searching={mobileSearchOpen} bind:this={header}>
    <div class="tb-normal" class:search-open={mobileSearchOpen} inert={mobileSearchOpen}>
      <button
        id="crm-drawer-trigger"
        type="button"
        class="crm-round-icon tb-icbtn tb-drawer-toggle"
        onclick={() => mobileDrawer.toggle()}
        aria-label="Abrir menu"
        aria-expanded={$mobileDrawer}
        aria-controls="crm-sidebar"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="2.15"
          aria-hidden="true"><path d="M3 6h18M3 12h13M3 18h16" /></svg
        >
      </button>

      {#if !parent}
        <a
          href={crmPath(home)}
          class="home"
          aria-label={home === '/dashboard' ? 'Ir para Hoje' : 'Ir para Viaturas'}
        >
          <Wordmark size="sm" />
        </a>
      {:else}
        <div class="tb-return">
          <ContextBack
            {parent}
            href={trail.at(-1)?.href === parent.href
              ? parent.href
              : (lists[parent.href.slice(1)] ?? parent.href)}
          />
        </div>
      {/if}
      <PrimaryNav desktop />
      <div class="tb-search-inline" bind:this={searchHost}>
        <GlobalSearch {userKey} bind:recentHits />
      </div>

      <div class="tb-actions">
        <!-- Mobile-only search icon button (replaces inline search field). -->
        <button
          type="button"
          class="crm-round-icon tb-icbtn tb-search-toggle"
          bind:this={searchToggle}
          onclick={openSearch}
          aria-label="Pesquisar"
          title="Pesquisar no CRM"
          aria-expanded={mobileSearchOpen}
        >
          <Search size={22} strokeWidth={2.25} aria-hidden="true" />
        </button>

        <div class="tb-theme">
          <ThemeToggle size={44} round />
        </div>

        {#key JSON.stringify([userKey, $page.data.currentUser?.role])}<NotificationBell
            bind:isOpen={notificationsOpen}
          />{/key}

        <div class="tb-create"><CreateMenu {showAddVehicle} /></div>
        <a
          href={crmPath('/definicoes')}
          class="operator"
          aria-label={'Definições de ' + operator}
          title="Definições"
        >
          <Portrait
            name={operator}
            src={clerk.user?.hasImage ? clerk.user.imageUrl : null}
            size={36}
            priority
          />
        </a>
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
  .topbar {
    padding: 0 var(--crm-page-gutter);
    position: relative;
    z-index: 25;
  }
  .tb-normal {
    --identity-width: clamp(112px, calc(11vw + 6px), 166px);
    height: var(--crm-desktop-header-height);
    display: flex;
    align-items: center;
    gap: clamp(6px, 1.3vw, 26px);
    max-width: 1800px;
    margin-inline: auto;
  }
  .home {
    width: 107px;
    min-height: 44px;
    display: grid;
    place-items: center;
    flex: none;
    outline-offset: 3px;
    border-radius: 10px;
  }
  .home :global(.wordmark) {
    width: 100%;
    margin-left: -7px;
  }
  .tb-return {
    container-type: inline-size;
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 8px;
    white-space: nowrap;
  }
  @media (min-width: 768px) {
    .topbar-slot {
      height: var(--crm-desktop-header-height);
    }
    .topbar {
      position: fixed;
      inset: 0 0 auto;
      background: var(--color-bg-0);
    }
    :global(.main-area.scrolling) .topbar::before {
      content: '';
      pointer-events: none;
      position: absolute;
      inset: 100% 0 auto;
      height: 7px;
      background: linear-gradient(to bottom, var(--color-bg-0), transparent);
      border-top: 1px solid color-mix(in srgb, var(--color-text) 8%, transparent);
    }
    .tb-return,
    .home {
      flex: 0 0 var(--identity-width);
    }
    .home {
      justify-items: start;
    }
    .home :global(.wordmark) {
      width: 107px;
    }
  }
  .tb-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-left: auto;
  }
  .tb-actions .operator {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    flex: none;
    border-radius: 50%;
  }
  @media (hover: hover) and (pointer: fine) {
    .tb-actions .operator:hover :global(.portrait) {
      box-shadow:
        0 0 0 2px var(--color-bg-0),
        0 0 0 4px var(--brand-focus);
    }
  }
  .tb-actions .operator:global([data-crm-press]) :global(.portrait) {
    scale: 0.88;
  }
  .tb-icbtn,
  .tb-actions :global(.alert-anchor > button.crm-round-icon),
  .tb-theme :global(button.crm-round-icon) {
    border: none;
    background: none;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    color: var(--color-text);
    border-radius: 50%;
    flex: none;
    padding: 0;
    cursor: pointer;
  }
  .tb-actions :global(.alert-anchor > button.crm-round-icon svg) {
    width: 22px;
    height: 22px;
  }
  @media (hover: hover) and (pointer: fine) {
    .tb-icbtn:hover,
    .tb-actions :global(.alert-anchor > button.crm-round-icon:hover),
    .tb-theme :global(button.crm-round-icon:hover) {
      background: var(--color-interaction-hover);
    }
  }
  .tb-drawer-toggle {
    margin-inline-start: -10px;
  }
  .tb-search-inline {
    display: none;
    min-width: 0;
    flex: 1;
  }
  .tb-create {
    margin-inline: 4px 6px;
  }
  .tb-theme {
    display: none;
  }
  @container (min-width:1420px) {
    .tb-search-inline {
      display: block;
      max-width: 380px;
    }
    .tb-normal :global(.travel.desktop) {
      min-width: 630px;
    }
    :global(html[data-sidebar='collapsed']) .tb-normal :global(.travel.desktop) {
      min-width: 324px;
    }
    .tb-search-toggle {
      display: none;
    }
    .tb-theme {
      display: block;
    }
  }
  @media (max-width: 970px) {
    .tb-normal {
      gap: 4px;
    }
    .tb-actions {
      gap: 0;
    }
    .tb-normal {
      --identity-width: 112px;
    }
  }
  @media (max-width: 767px) {
    .tb-normal {
      height: 64px;
      gap: 6px;
    }
    .tb-create {
      display: none;
    }
    .home {
      width: clamp(99px, 27vw, 112px);
    }
    .tb-actions {
      gap: 2px;
      margin-right: -4px;
    }
    .tb-return {
      flex: 1;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .operator :global(.portrait),
    .tb-icbtn svg {
      transition:
        scale 0.18s var(--ease-brand),
        box-shadow 0.2s ease;
    }
    .tb-icbtn:global([data-crm-press]) svg {
      scale: 0.85;
      transition-duration: 65ms;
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
    border-radius: 22px;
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
      max-width: 760px;
      margin-inline: auto;
    }
    .tb-search-inline :global(.gs-dropdown) {
      width: max(100%, 496px);
      inset-inline: auto 0;
    }
  }
  @media (max-width: 767px) {
    .topbar-slot {
      height: 64px;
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
</style>
