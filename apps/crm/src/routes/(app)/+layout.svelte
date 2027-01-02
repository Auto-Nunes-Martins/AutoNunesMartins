<script lang="ts">
  import { crmRoute } from '$lib/paths';
  import { onMount } from 'svelte';
  import { installPressFeedback } from '$lib/interactions/pressFeedback';
  import { MediaQuery } from 'svelte/reactivity';
  import { scrollY } from 'svelte/reactivity/window';
  import UnsavedChangesGuard from '$lib/components/common/UnsavedChangesGuard.svelte';
  import { usesFullCrmWidth } from '$lib/layout/layoutWidth';
  import { navigating, page } from '$app/state';
  import CrmBrandHead from '$lib/components/brand/CrmBrandHead.svelte';
  import Sidebar from '$lib/components/shell/Sidebar.svelte';
  import Topbar from '$lib/components/shell/Topbar.svelte';
  import MobileBottomNav from '$lib/components/shell/MobileBottomNav.svelte';
  import QuickTaskBubble from '$lib/components/shell/QuickTaskBubble.svelte';
  import { sidebar, mobileDrawer } from '$lib/stores/sidebar';
  import type { LayoutData } from './$types';

  interface Props {
    children?: import('svelte').Snippet;
    data: LayoutData;
  }

  let { children, data }: Props = $props();
  const comfortableWidth = $derived(!usesFullCrmWidth(crmRoute(page.url.pathname)));
  // Kit reuses a page when only the route parameters change. These forms own
  // a draft (including files and a saved baseline) for one record. Recreate it
  // on a committed switch, never on refresh, a hash jump or a cancelled exit.
  const editorIdentity = $derived.by(() => {
    switch (page.route.id) {
      case '/(app)/oportunidades/novo':
        return (
          'intake:' +
          JSON.stringify(['viatura', 'cliente'].map((key) => page.url.searchParams.get(key)))
        );
      case '/(app)/viaturas/[id]/vender':
        return page.params.id + ':' + (page.url.searchParams.get('oportunidade') ?? '');
      case '/(app)/viaturas/[id]/editar':
      case '/(app)/viaturas/[id]/publicar':
      case '/(app)/clientes/[id]/editar':
      case '/(app)/tarefas/[id]/editar':
        return page.params.id;
      default:
        return null;
    }
  });

  // Only selection parameters change the subject of a form. Filters, message
  // pagination and anchors on the same record stay interactive.
  function sameRecord(url: URL) {
    if (url.pathname !== page.url.pathname) return false;
    const same = (name: string) => url.searchParams.get(name) === page.url.searchParams.get(name);
    switch (page.route.id) {
      case '/(app)/oportunidades':
        return same('id') && same('email');
      case '/(app)/oportunidades/novo':
        return same('cliente') && same('viatura');
      case '/(app)/viaturas/nova':
        return same('viatura');
      case '/(app)/viaturas/[id]/vender':
        return same('oportunidade');
      default:
        return true;
    }
  }

  // Back/Forward changes the native base URL before Kit commits the next page.
  // Until then a relative POST (e.g. ?/receipt) would target the wrong record.
  const historyPending = $derived(
    navigating.type === 'popstate' && !!navigating.to && !sameRecord(navigating.to.url),
  );
  function guardSubmission(event: SubmitEvent) {
    // Capture also covers modal dialogs and requestSubmit(), which bypass inert.
    if (!historyPending && sameRecord(new URL(location.href))) return;
    event.preventDefault();
    event.stopPropagation();
  }

  // Reversing a pending traversal can leave the same form mounted while Kit
  // restores the top of the page. Return to the exact reading position without
  // taking focus from a control the user chose in the meantime.
  let interrupted: { control: HTMLElement | null; href: string; top: number } | undefined;
  $effect.pre(() => {
    if (!historyPending || interrupted) return;
    const active = document.activeElement;
    interrupted = {
      control: active instanceof HTMLElement && active.closest('main') ? active : null,
      href: page.url.href,
      top: window.scrollY,
    };
  });
  $effect(() => {
    if (navigating.to || !interrupted) return;
    const { control, href, top } = interrupted;
    interrupted = undefined;
    if (page.error || page.url.href !== href || document.activeElement !== document.body) return;
    window.scrollTo({ top, behavior: 'instant' });
    if (control?.isConnected) control.focus({ preventScroll: true });
  });

  const mobileViewport = new MediaQuery('(max-width: 767px)');
  // Keep the page's ambient background visible through the fixed mobile bar
  // without letting the form text scroll behind its controls.
  const contentClip = $derived(
    mobileViewport.current && scrollY.current
      ? `inset(max(0px, calc(${scrollY.current}px - var(--hidden-header, 0px))) 0 0)`
      : undefined,
  );
  onMount(() => sidebar.hydrate());
  onMount(installPressFeedback);

  // Lock the body scroll while the mobile drawer is open. Adds a class on
  // <html> rather than mutating inline styles so the lock survives HMR and
  // route changes cleanly.
  $effect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('drawer-open', $mobileDrawer);
    return () => document.documentElement.classList.remove('drawer-open');
  });

  // Auto-close the drawer when navigation occurs — prevents the drawer
  // staying open on the next page after tapping a nav link.
  let lastPath = $state(page.url.pathname);
  $effect(() => {
    if (page.url.pathname !== lastPath) {
      lastPath = page.url.pathname;
      mobileDrawer.close();
    }
  });

  // Escape key closes the mobile drawer from anywhere.
  $effect(() => {
    if (!$mobileDrawer) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') mobileDrawer.dismiss();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
</script>

<CrmBrandHead />
<UnsavedChangesGuard />

<Sidebar
  vehicleCount={data.vehicleStats?.active ?? null}
  taskCount={data.taskStats?.mineActive ?? null}
/>

<!--
  Mobile drawer backdrop. Only visible below md, only when the drawer is
  open. Tap to dismiss. Sits between the main content (z-10) and the
  sidebar (z-5 desktop, z-40 mobile) so the sidebar floats above it.
-->
<div class="drawer-overlay" class:drawer-visible={$mobileDrawer} inert={!$mobileDrawer}>
  <button
    type="button"
    class="drawer-backdrop"
    aria-label="Fechar menu"
    onmousedown={(event) => event.preventDefault()}
    onclick={() => mobileDrawer.dismiss()}
  ></button>
</div>

<div
  class="main-area relative"
  class:scrolling={!mobileViewport.current && (scrollY.current ?? 0) > 1}
  inert={$mobileDrawer}
>
  <div class="relative z-10">
    <Topbar userKey={data.currentUser?.id ?? data.clerkUserId} />
    <main
      inert={historyPending}
      aria-busy={historyPending || undefined}
      onsubmitcapture={guardSubmission}
      class:comfortable-width={comfortableWidth}
      style:clip-path={contentClip}
      class="main-content"
    >
      {#key editorIdentity}
        {@render children?.()}
      {/key}
    </main>
  </div>
</div>

<MobileBottomNav />

{#key data.currentUser?.id ?? data.clerkUserId}<QuickTaskBubble />{/key}

<style>
  :global(html) {
    --sidebar-w: 0px;
    --sidebar-w-collapsed: 0px;
    --sidebar-w-mobile: min(355px, 92vw);
    --crm-desktop-header-height: 68px;
    --crm-desktop-meta-offset: 23px;
    --sidebar-motion: 320ms cubic-bezier(0.36, 0, 0.18, 1);
    --drawer-motion: 320ms cubic-bezier(0.2, 0.82, 0.16, 1);
  }
  .main-area {
    overflow-x: clip;
    min-height: 100dvh;
  }
  :global(body:has(.main-area)) {
    overflow-x: clip;
  }
  .main-content {
    padding: 0 var(--crm-page-gutter) 58px;
    min-width: 0;
  }
  @media (min-width: 768px) {
    :global(html:has(.main-area)) {
      scroll-padding-top: var(--crm-desktop-header-height);
    }
    .main-content {
      --crm-sticky-offset: var(--crm-desktop-header-height);
    }
  }
  @media (min-width: 768px) and (max-height: 750px) {
    :global(html) {
      --crm-desktop-header-height: 56px;
    }
  }
  @media (max-width: 767px) {
    .main-content {
      --crm-sticky-offset: 64px;
    }
  }
  .main-content[inert] {
    opacity: 0.56;
    transition: opacity 120ms ease 150ms;
  }
  @media (prefers-reduced-motion: reduce) {
    .main-content[inert] {
      transition-duration: 0s;
    }
  }
  .main-content.comfortable-width {
    /* Same 1720px content cap as the public site, plus the existing side padding. */
    max-width: calc(1720px + 48px);
    width: 100%;
    margin-inline: auto;
  }
  @media (max-width: 767px) {
    .main-content {
      padding-bottom: var(--dock-clearance);
    }
    .main-content > :global(.pt-8) {
      padding-top: 12px;
    }
    :global(.topbar-slot.scroll-hidden) + .main-content {
      --hidden-header: 64px;
      --crm-sticky-offset: 0px;
    }
  }

  /* Backdrop sits above main content but below the drawer itself. */
  .drawer-overlay {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 48;
    background: rgba(0, 0, 0, 0.55);
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity var(--drawer-motion),
      visibility var(--drawer-motion);
  }
  .drawer-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    appearance: none;
    background: transparent;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    padding: 0;
    outline: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .drawer-backdrop:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }
  .drawer-visible {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  :global([data-theme='light']) .drawer-overlay {
    background: rgba(20, 20, 24, 0.45);
  }
  @media (prefers-reduced-motion: reduce) {
    .drawer-overlay,
    .main-area {
      transition: none;
    }
  }

  /* Body scroll lock while the drawer is open. */
  :global(html.drawer-open),
  :global(html.drawer-open body) {
    overflow: hidden;
  }
  :global(html.drawer-open .travel.mobile) {
    visibility: hidden;
  }

  /* While a swipe gesture is in progress, fade the backdrop in lockstep
     with the drawer's drag progress (0 = closed, 1 = fully open). */
  :global(html.drawer-dragging) .drawer-visible {
    opacity: var(--drawer-drag-progress, 1);
    transition: none;
  }
</style>
