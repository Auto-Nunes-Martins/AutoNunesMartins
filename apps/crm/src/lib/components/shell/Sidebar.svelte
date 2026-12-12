<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import { onMount } from 'svelte';
  import { Activity, ChevronLeft, Globe, Inbox, Settings, UsersRound, X } from 'lucide-svelte';
  import type { IconComponent } from '$lib/types/ui';
  // Hand-drawn icons from the index.html prototype's `I.*` library
  // (same look/feel as the dashboard KPI icons).
  import BrandDash from '$lib/components/brand/icons/BrandDash.svelte';
  import BrandCar from '$lib/components/brand/icons/BrandCar.svelte';
  import BrandUsers from '$lib/components/brand/icons/BrandUsers.svelte';
  import BrandDeal from '$lib/components/brand/icons/BrandDeal.svelte';
  import BrandChart from '$lib/components/brand/icons/BrandChart.svelte';
  import BrandDoc from '$lib/components/brand/icons/BrandDoc.svelte';
  import BrandReceipt from '$lib/components/brand/icons/BrandReceipt.svelte';
  import BrandLogout from '$lib/components/brand/icons/BrandLogout.svelte';
  import { SignOutButton, useClerkContext } from 'svelte-clerk';
  import Wordmark from '$lib/components/brand/Wordmark.svelte';
  import { sidebar, mobileDrawer } from '$lib/stores/sidebar';
  import { navHint } from '$lib/actions/navHint';

  // Leave the system gesture areas free on both screen edges.
  function swipeToClose(drawer: HTMLElement) {
    let drag:
      | {
          x: number;
          y: number;
          lastX: number;
          lastTime: number;
          velocity: number;
          width: number;
          closing: boolean;
        }
      | undefined;
    const root = document.documentElement;

    function reset() {
      if (drag?.closing) {
        root.classList.remove('drawer-dragging');
        root.style.removeProperty('--drawer-drag-x');
        root.style.removeProperty('--drawer-drag-progress');
      }
      drag = undefined;
    }

    function onTouchStart(event: TouchEvent) {
      reset();
      const touch = event.touches[0];
      if (
        window.innerWidth >= 768 ||
        !get(mobileDrawer) ||
        event.touches.length !== 1 ||
        !touch ||
        touch.clientX < 24 ||
        touch.clientX > window.innerWidth - 24 ||
        (window.visualViewport?.scale ?? 1) > 1 ||
        !(event.target instanceof Element) ||
        !(drawer.contains(event.target) || event.target.closest('.drawer-overlay'))
      )
        return;
      drag = {
        x: touch.clientX,
        y: touch.clientY,
        lastX: touch.clientX,
        lastTime: performance.now(),
        velocity: 0,
        width: drawer.offsetWidth,
        closing: false,
      };
    }

    function onTouchMove(event: TouchEvent) {
      const touch = event.touches[0];
      if (!drag) return;
      if (!touch || event.touches.length !== 1 || !event.cancelable || !get(mobileDrawer)) {
        reset();
        return;
      }
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (!drag.closing) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (dx >= 0 || Math.abs(dx) < 1.35 * Math.abs(dy)) {
          reset();
          return;
        }
        drag.closing = true;
        root.classList.add('drawer-dragging');
      }
      event.preventDefault();
      const now = performance.now();
      drag.velocity = (touch.clientX - drag.lastX) / Math.max(1, now - drag.lastTime);
      drag.lastX = touch.clientX;
      drag.lastTime = now;
      const offset = Math.min(0, Math.max(-drag.width, dx));
      root.style.setProperty('--drawer-drag-x', `${offset}px`);
      root.style.setProperty('--drawer-drag-progress', String(1 + offset / drag.width));
    }

    function onTouchEnd(event: TouchEvent) {
      if (drag?.closing && event.cancelable) event.preventDefault();
      if (
        drag?.closing &&
        (drag.x - drag.lastX > drag.width * 0.4 ||
          (performance.now() - drag.lastTime < 100 && drag.velocity < -0.3))
      ) {
        mobileDrawer.dismiss();
      }
      reset();
    }

    function detach() {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', reset);
      reset();
    }
    const unsubscribe = mobileDrawer.subscribe((open) => {
      if (open) {
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchmove', onTouchMove, { passive: false });
        window.addEventListener('touchend', onTouchEnd, { passive: false });
        window.addEventListener('touchcancel', reset, { passive: true });
      } else {
        detach();
      }
    });
    return {
      destroy() {
        unsubscribe();
        detach();
      },
    };
  }

  const ctx = useClerkContext();

  interface Props {
    /**
     * Active-vehicle count shown as a small badge next to "Viaturas".
     * Active = AVAILABLE + RESERVED + DOCS_PENDING (everything still in
     * stock). Excludes SOLD and DELIVERED. Null hides the badge.
     */
    vehicleCount?: number | null;
    /**
     * Active task count shown as a red badge next to "Tarefas". Includes
     * tasks assigned to the current user OR unassigned ("general"),
     * status TODO + IN_PROGRESS (excludes DONE). Null hides the badge.
     */
    taskCount?: number | null;
  }

  let { vehicleCount = null, taskCount = null }: Props = $props();

  interface NavItem {
    href: string;
    label: string;
    /** Either a Brand* SVG component or a lucide icon — see IconComponent union. */
    icon: IconComponent;
    /** Returns the badge count for this item, or null to hide it. */
    badge?: () => number | null;
    /**
     * Visual tone of the badge:
     *   'dim'   — muted gray chip (passive count, e.g. inventory size)
     *   'alert' — brand-red chip (action-required, e.g. open tasks)
     * Defaults to 'dim'.
     */
    badgeTone?: 'dim' | 'alert';
  }

  interface NavSection {
    heading: string;
    items: NavItem[];
  }

  const isAdmin = $derived($page.data?.currentUser?.role === 'ADMIN');
  const sections: NavSection[] = $derived([
    {
      heading: 'Operação',
      items: [
        ...($page.data?.access?.dashboard === 'off' ? [] : [{ href: crmPath('/dashboard'), label: 'Dashboard', icon: BrandDash }]),
        {
          href: crmPath('/viaturas'),
          label: 'Viaturas',
          icon: BrandCar,
          badge: () => vehicleCount,
        },
        // Sits between Viaturas and Clientes to mirror the natural workflow:
        // first the car enters inventory, then it gets sold, then the buyer
        // shows up in the customer registry.
        { href: crmPath('/oportunidades'), label: 'Oportunidades', icon: Inbox },
        { href: crmPath('/vendas'), label: 'Vendas', icon: BrandReceipt },
        { href: crmPath('/clientes'), label: 'Clientes', icon: BrandUsers },
        {
          href: crmPath('/tarefas'),
          label: 'Tarefas',
          icon: BrandDeal,
          badge: () => taskCount,
          badgeTone: 'alert',
        },
      ],
    },
    {
      heading: 'Finanças',
      items: [{ href: crmPath('/financeiro'), label: 'Financeiro', icon: BrandChart }],
    },
    {
      heading: 'Histórico',
      // Keep the lucide Activity icon here — it's the same one used in the
      // activity log feed which the user wants preserved.
      items: [{ href: crmPath('/atividade'), label: 'Atividade', icon: Activity }],
    },
    {
      heading: 'Recursos',
      items: [
        ...($page.data?.access?.editCatalog ? [{ href: crmPath('/site/destaques'), label: 'Site público', icon: Globe }] : []),
        ...(isAdmin ? [{ href: crmPath('/equipa'), label: 'Equipa e acessos', icon: UsersRound }] : []),
        { href: crmPath('/guia'), label: 'Guia de Fluxo', icon: BrandDoc },
        { href: crmPath('/definicoes'), label: 'Definições', icon: Settings },
      ],
    },
  ]);

  // Prefer the explicit username; fall back to the user's full name, else
  // first name. (Avoids showing the email-prefix as a name.)
  const userName = $derived(
    ctx.user?.username ?? ctx.user?.fullName ?? ctx.user?.firstName ?? 'Admin',
  );
  const initials = $derived.by(() => {
    return userName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p: string) => p[0]?.toUpperCase() ?? '')
      .join('');
  });

  // Clerk's `imageUrl` is always populated (it returns a generated default if
  // no photo is uploaded). `hasImage` is true only when the user actually
  // uploaded a real picture — gate on that so we don't show Clerk's generic
  // colored chip when we'd rather use our branded red gradient + initials.
  const avatarUrl = $derived(ctx.user?.hasImage ? (ctx.user?.imageUrl ?? null) : null);

  function isActive(href: string, current: string): boolean {
    if (href === crmPath('/site/destaques')) href = crmPath('/site');
    return current === href || current.startsWith(href + '/');
  }

  let desktop = $state(true);
  onMount(() => {
    const breakpoint = matchMedia('(min-width: 768px)');
    const sync = () => (desktop = breakpoint.matches);
    sync();
    breakpoint.addEventListener('change', sync);
    return () => breakpoint.removeEventListener('change', sync);
  });
  const collapsed = $derived(desktop && $sidebar === 'collapsed');
  const mobileOpen = $derived($mobileDrawer);
</script>

<!--
  Sidebar collapse/expand animation:

  • The container animates its `width` between two CSS variables.
  • All inner items use a fixed *expanded-width* inner box (`.sidebar-inner`)
    and `overflow: hidden` on the container clips the right side as the
    sidebar narrows. This avoids any text reflow during the transition —
    icons stay put, labels just get clipped + faded.
  • Icons are pinned at a horizontal position that happens to coincide with
    the center of the collapsed sidebar (padding-left = (68-18)/2 ≈ 25px),
    so the icon doesn't translate when collapsing/expanding.
  • Labels fade via opacity; they never change width, never wrap.
-->

<aside
  id="crm-sidebar"
  data-nav-hint-boundary
  use:swipeToClose
  class="sidebar"
  class:collapsed
  class:mobile-open={mobileOpen}
  aria-hidden={!mobileOpen ? undefined : 'false'}
>
  <div class="sidebar-inner">
    <!--
      Brand block:
        • The wordmark is a link to /dashboard — clicking the logo from any
          page returns to the panel home.
        • The collapse toggle lives in the top-right corner of this row. It
          stays inside the sidebar (no overflow clipping) and is always
          visible: when expanded it sits next to the wordmark; when
          collapsed it occupies the center of the 68px-wide column.
    -->
    <div class="brand-block">
      <a
        href={crmPath('/dashboard')}
        class="brand-link"
        aria-label="Ir para o painel"
        title="Ir para o painel"
        inert={collapsed}
      >
        <div class="brand-content">
          <Wordmark size="sm" />
        </div>
      </a>
      <button
        type="button"
        onclick={() => sidebar.toggle()}
        class="sidebar-toggle"
        title={collapsed ? 'Expandir menu' : 'Colapsar menu'}
        aria-label={collapsed ? 'Expandir menu' : 'Colapsar menu'}
        aria-expanded={!collapsed}
      >
        <ChevronLeft class="h-[18px] w-[18px] toggle-icon" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="crm-round-icon drawer-close"
        onclick={() => mobileDrawer.dismiss()}
        aria-label="Fechar navegação"
      >
        <X class="h-5 w-5" aria-hidden="true" />
      </button>
    </div>

    <!-- Nav -->
    <nav class="nav-scroll">
      {#each sections as section (section.heading)}
        <div class="nav-section" role="group" aria-label={section.heading}>
          <div class="nav-heading">{section.heading}</div>
          {#each section.items as item (item.href)}
            {@const active = isActive(item.href, $page.url.pathname)}
            {@const badge = item.badge?.() ?? null}
            {@const tone = item.badgeTone ?? 'dim'}
            <a
              href={item.href}
              class="nav-item"
              class:nav-item-active={active}
              aria-current={active ? 'page' : undefined}
              use:navHint={{ enabled: collapsed, label: item.label }}
            >
              <item.icon class="nav-icon h-[18px] w-[18px] flex-shrink-0" />
              <span class="nav-label">{item.label}</span>
              {#if badge !== null && badge > 0}
                <span
                  class="nav-badge crm-nav-count"
                  class:nav-badge-active={active}
                  class:nav-badge-alert={tone === 'alert'}
                >
                  {badge}
                </span>
              {/if}
            </a>
          {/each}
        </div>
      {/each}
    </nav>

    <!-- User footer -->
    <div class="user-footer">
      <a
        class="user-profile-link"
        href={crmPath('/definicoes')}
        aria-label={`Definições de ${userName}`}
        use:navHint={{ enabled: collapsed, label: 'Definições' }}
      >
        <div class="user-avatar">
          {#if avatarUrl}
            <img src={avatarUrl} alt={userName} referrerpolicy="no-referrer" />
          {:else}
            <span class="user-avatar-initials">{initials || 'A'}</span>
          {/if}
          <span class="user-presence"></span>
        </div>
        <div class="user-meta">
          <div class="user-name">{userName}</div>
          <div class="user-role">{isAdmin ? 'Administrador' : 'Gerente'}</div>
        </div>
      </a>
      <SignOutButton class="sign-out" redirectUrl={crmPath('/')}>
        <span class="sr-only">Terminar sessão</span>
        <BrandLogout class="h-[18px] w-[18px]" />
      </SignOutButton>
    </div>
  </div>

</aside>

<style>
  /* ─── Container ─────────────────────────────────────────────────────── */
  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    width: var(--sidebar-w, 240px);
    background: linear-gradient(180deg, #0a0a0b 0%, #0e0e10 100%);
    border-right: 1px solid var(--color-border);
    z-index: 5;
    overflow: hidden; /* clip the inner expanded box when collapsed */
    transition: width var(--sidebar-duration) var(--ease-brand);
  }
  .sidebar.collapsed {
    width: var(--sidebar-w-collapsed, 68px);
  }
  :global([data-theme='light']) .sidebar {
    background: linear-gradient(180deg, var(--color-shell), var(--color-bg-0));
  }

  /*
    ─── Mobile drawer mode ─────────────────────────────────────────────
    Below md: the sidebar is a fixed off-canvas drawer. It's always at its
    expanded width regardless of the desktop `.collapsed` class (collapse is
    desktop-only), and slides in/out via translateX. Sits above the
    backdrop (which is z-30) so it overlays everything.
  */
  @media (max-width: 767px) {
    .sidebar,
    .sidebar.collapsed {
      width: var(--sidebar-w-mobile, 280px);
      transform: translateX(-100%);
      visibility: hidden;
      transition:
        transform var(--drawer-duration) var(--ease-brand),
        visibility var(--drawer-duration);
      z-index: 40;
      box-shadow: 0 0 40px rgba(0, 0, 0, 0.5);
    }
    .sidebar.mobile-open,
    .sidebar.collapsed.mobile-open {
      transform: translateX(0);
      visibility: visible;
    }
    /* While a swipe gesture is in progress, drop the transition and drive
       position from --drawer-drag-x (set on <html> during the drag). The var
       is a negative px value: 0 = fully open, -<drawer-width>px = closed. */
    :global(html.drawer-dragging) .sidebar,
    :global(html.drawer-dragging) .sidebar.mobile-open,
    :global(html.drawer-dragging) .sidebar.collapsed,
    :global(html.drawer-dragging) .sidebar.collapsed.mobile-open {
      transform: translateX(var(--drawer-drag-x, 0));
      transition: none;
    }
    /* Inner box is the mobile width too — no clipping needed since
       collapse doesn't apply below md. */
    .sidebar .sidebar-inner,
    .sidebar.collapsed .sidebar-inner {
      width: var(--sidebar-w-mobile, 280px);
    }
  }

  /* Inner box keeps the EXPANDED width even when the sidebar is collapsed —
     so nothing inside reflows. The container's overflow:hidden clips it. */
  .sidebar-inner {
    width: var(--sidebar-w, 240px);
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  /* ─── Brand block ───────────────────────────────────────────────────── */
  .brand-block {
    --sidebar-control-size: 40px;
    --sidebar-toggle-inset: calc((var(--sidebar-w-collapsed, 68px) - var(--sidebar-control-size)) / 2);
    position: relative;
    /* Reserve space on the right for the absolutely-positioned toggle so
       the wordmark never overlaps it in the expanded state. */
    padding: 18px calc(var(--sidebar-control-size) + 30px) 18px 22px;
    border-bottom: 1px solid var(--color-border);
    min-height: 72px;
    display: flex;
    align-items: center;
  }
  @media (min-width: 768px) {
    .brand-block {
      /* Match the Topbar controls while retaining the wordmark's 70px reserve. */
      --sidebar-control-size: 44px;
      flex: 0 0 var(--crm-desktop-header-height);
      padding-block: 0;
      padding-right: calc(var(--sidebar-control-size) + 26px);
    }
  }
  .brand-link {
    display: block;
    min-width: 0;
    flex: 1;
    color: inherit;
    text-decoration: none;
    border-radius: var(--radius-btn);
    cursor: pointer;
  }
  .brand-link:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 4px;
  }
  .brand-content {
    transition: opacity 0.15s ease;
  }
  .brand-content :global(img) {
    /* Match the public footer's compensation for 33px of padding in the 360px logo. */
    transform: translateX(-9.166667%);
  }
  .sidebar.collapsed .brand-content {
    opacity: 0;
    pointer-events: none;
  }

  /*
    ─── Collapse/expand toggle ─────────────────────────────────────────
    The toggle is ALWAYS absolutely positioned. Its `left` value animates
    in sync with the sidebar's width transition:
      • Expanded: same right inset as the collapsed toggle.
      • Collapsed: centred in the 68px column.
    This way the button slides smoothly between positions instead of
    snapping when the class changes.
  */
  .sidebar-toggle,
  .drawer-close {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    left: calc(var(--sidebar-w, 240px) - var(--sidebar-control-size) - var(--sidebar-toggle-inset));
    height: var(--sidebar-control-size);
    width: var(--sidebar-control-size);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-muted);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: 50%;
    cursor: pointer;
    transition:
      left var(--sidebar-duration) var(--ease-brand),
      color 0.12s,
      border-color 0.12s,
      background 0.12s;
  }
  .sidebar.collapsed .sidebar-toggle {
    left: var(--sidebar-toggle-inset);
  }
  .drawer-close {
    display: none;
    background: transparent;
    left: auto;
    right: 16px;
    width: 44px;
    height: 44px;
    -webkit-tap-highlight-color: transparent;
  }
  @media (max-width: 767px) {
    .sidebar-toggle {
      display: none;
    }
    .drawer-close {
      display: inline-flex;
    }
    .brand-block {
      padding-right: 68px;
    }
  }
  .sidebar-toggle {
    background: transparent;
  }
  .sidebar-toggle:hover {
    color: var(--color-text);
    border-color: var(--color-border-strong);
    background: var(--color-bg-2);
  }
  .drawer-close:hover {
    color: var(--color-red);
    border-color: var(--color-red);
    background: color-mix(in oklab, var(--color-red) 6%, transparent);
  }
  :is(.sidebar-toggle, .drawer-close):focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 2px;
  }
  .sidebar-toggle :global(.toggle-icon) {
    transform: rotate(0deg);
    transform-origin: center;
    transition: transform var(--sidebar-duration) var(--ease-brand);
  }
  .sidebar.collapsed .sidebar-toggle :global(.toggle-icon) {
    /* Flip the chevron so it points right (= "expand") when collapsed. */
    transform: rotate(180deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .sidebar,
    .sidebar.collapsed,
    .sidebar-toggle,
    .drawer-close,
    .sidebar-toggle :global(.toggle-icon) {
      transition: none;
    }
  }

  /* ─── Nav ───────────────────────────────────────────────────────────── */
  .nav-scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 0 8px;
  }
  .nav-section + .nav-section {
    margin-top: 18px;
  }
  @media (min-width: 768px) {
    .nav-scroll {
      padding-block-start: var(--crm-desktop-meta-offset);
    }
    .nav-section + .nav-section {
      margin-top: 22px;
    }
    .nav-section:first-child .nav-heading {
      line-height: 19.5px;
    }
  }
  .nav-heading {
    padding: 0 26px;
    margin-bottom: 6px;
    font: 400 9.5px/1.45 var(--font-mono);
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--color-text-muted);
    white-space: nowrap;
    transition: opacity 0.15s ease;
  }
  .sidebar.collapsed .nav-heading {
    opacity: 0;
    pointer-events: none;
  }

  .nav-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 19px 10px 25px;
    color: var(--color-text-muted);
    font-size: 13.5px;
    white-space: nowrap;
    transition:
      color 0.12s,
      background-color 0.12s;
  }
  .nav-item:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .nav-item-active,
  .nav-item-active:hover {
    color: var(--color-text);
    font-weight: 600;
    background: linear-gradient(
      90deg,
      color-mix(in oklab, var(--color-red) 15%, transparent),
      color-mix(in oklab, var(--color-red) 5%, transparent)
    );
  }
  .nav-item-active::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    border-radius: 2px;
    background: var(--color-red);
  }
  .nav-item:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }

  .nav-label {
    transition: opacity 0.15s ease;
  }
  .sidebar.collapsed .nav-label {
    opacity: 0;
    pointer-events: none;
  }

  /* Inventory counts and pending tasks use the same badge geometry. */
  .nav-badge {
    margin-left: auto;
    font-family: var(--font-sans);
    font-size: 10px;
    font-weight: 500;
    line-height: 1;
    padding: 2px 6px;
    background-color: rgba(255, 255, 255, 0.06);
    color: var(--color-text-muted);
    border-radius: 6px;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }
  .nav-item:is(:hover, :focus-visible) .nav-badge {
    color: var(--color-text);
    background-color: rgba(255, 255, 255, 0.09);
  }
  .nav-badge.nav-badge-active {
    background-color: rgba(255, 255, 255, 0.08);
    color: var(--color-text);
  }
  :global([data-theme='light']) .nav-badge {
    background-color: rgba(15, 15, 17, 0.06);
    color: var(--color-text-muted);
  }
  :global([data-theme='light']) .nav-item:is(:hover, :focus-visible) .nav-badge {
    background-color: rgba(15, 15, 17, 0.1);
    color: var(--color-text);
  }
  :global([data-theme='light']) .nav-badge.nav-badge-active {
    background-color: rgba(15, 15, 17, 0.08);
    color: var(--color-text);
  }
  .sidebar.collapsed .nav-badge {
    opacity: 0;
    pointer-events: none;
  }

  .nav-badge-alert {
    --count-light: 8%;
    --count-light-emphasis: 13%;
    background-color: var(--color-red) !important;
    color: #fff !important;
    font-weight: 600;
  }
  .nav-item:is(:hover, :focus-visible) .nav-badge-alert {
    background-color: color-mix(in srgb, var(--color-red) 80%, var(--color-red-deep)) !important;
  }

  /* ─── User footer ───────────────────────────────────────────────────── */
  .user-footer {
    border-top: 1px solid var(--color-border);
    padding: 14px 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
  }
  .user-avatar {
    position: relative;
    height: 40px;
    width: 40px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    overflow: hidden;
    /* Red gradient acts as the fallback background behind the initials when
       no Clerk photo is available; the <img> overlays it edge-to-edge when
       one is. */
    background: linear-gradient(135deg, var(--color-red) 0%, var(--color-red-deep) 100%);
    /* Subtle ring so the photo doesn't melt into the dark footer background. */
    box-shadow: 0 0 0 1px var(--color-border);
  }
  .user-profile-link {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
    min-width: 0;
    min-height: 44px;
    border-radius: var(--radius-btn);
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    transition: background-color 140ms;
  }
  .user-profile-link:hover {
    background: var(--color-interaction-hover);
  }
  .user-profile-link:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 4px;
  }
  .user-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .user-avatar-initials {
    font-family: 'Barlow', system-ui, sans-serif;
    font-weight: 900;
    font-style: italic;
    font-size: 14px;
    color: #fff;
    /* tiny optical balance — italic shifts characters right of center */
    letter-spacing: -0.02em;
  }
  .user-presence {
    position: absolute;
    bottom: 5px;
    right: 5px;
    height: 8px;
    width: 8px;
    border-radius: 50%;
    background: var(--color-success);
    border: 2px solid var(--color-bg-0);
  }
  .user-meta {
    min-width: 0;
    flex: 1;
    transition: opacity 0.15s ease;
  }
  .sidebar.collapsed .user-meta {
    opacity: 0;
    pointer-events: none;
  }
  .user-name {
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .user-role {
    font: 500 11px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .user-footer :global(.sign-out) {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: transparent;
    box-shadow: none;
    color: var(--color-text-muted);
    transition:
      background-color 140ms,
      color 140ms,
      opacity 150ms ease,
      visibility 0s;
    flex-shrink: 0;
    cursor: pointer;
  }
  .user-footer :global(.sign-out:is(:hover, :focus-visible)) {
    background: color-mix(in srgb, var(--color-red) 10%, transparent);
    color: var(--color-red);
  }
  .sidebar.collapsed :global(.sign-out) {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition-delay: 0s, 0s, 0s, 150ms;
  }

  @media (min-width: 768px) {
    .sidebar-toggle {
      border-color: color-mix(in srgb, var(--color-border) 60%, transparent);
      box-shadow: none;
    }
    .sidebar-toggle:focus-visible {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
    @media (hover: hover) {
      .sidebar-toggle:hover {
        color: var(--color-text);
        border-color: var(--color-border);
        background: var(--color-interaction-hover);
      }
    }
    .sidebar-toggle:active {
      background: var(--color-interaction-active);
    }
    .sidebar {
      box-shadow: 8px 0 18px -12px rgba(0, 0, 0, 0.7);
    }
    :global([data-theme='light']) .sidebar {
      box-shadow: 7px 0 16px -12px rgba(37, 45, 45, 0.28);
    }
  }

  /* Hide scrollbars but keep scroll behaviour */
  .nav-scroll::-webkit-scrollbar {
    width: 0;
    height: 0;
  }
</style>
