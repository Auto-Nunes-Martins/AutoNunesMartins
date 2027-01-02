<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import { tick } from 'svelte';
  import Portrait from '../common/Portrait.svelte';
  import ThemeToggle from '../brand/ThemeToggle.svelte';
  import { LogOut, PanelTop, Rows3, X } from 'lucide-svelte';
  import { operation, type Area } from './destinations';
  import ModuleIcon from './ModuleIcon.svelte';
  import { SignOutButton, useClerkContext } from 'svelte-clerk';
  import Wordmark from '$lib/components/brand/Wordmark.svelte';
  import { quickTask } from '$lib/stores/quickTask';
  import { sidebar, mobileDrawer } from '$lib/stores/sidebar';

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
     * Open tasks in the linked agenda. Includes
     * tasks assigned to the current user OR unassigned ("general"),
     * status TODO + IN_PROGRESS (excludes DONE). Null hides the badge.
     */
    taskCount?: number | null;
  }

  let { vehicleCount = null, taskCount = null }: Props = $props();

  type Section = {
    heading: string;
    items: { key: Area; label: string }[];
  };

  const sections: Section[] = $derived.by(() => {
    const resources: Section['items'] = [];
    if ($page.data?.access?.editCatalog) resources.push({ key: 'site', label: 'Site público' });
    if ($page.data?.currentUser?.role === 'ADMIN')
      resources.push({ key: 'equipa', label: 'Equipa e acessos' });
    resources.push({ key: 'guia', label: 'Guia de venda e entrega' });
    return [
      {
        heading: 'Operação',
        items: operation.filter(
          ({ key }) => key !== 'dashboard' || $page.data?.access?.dashboard !== 'off',
        ),
      },
      {
        heading: 'Gestão',
        items: [
          { key: 'financeiro', label: 'Financeiro' },
          { key: 'atividade', label: 'Atividade' },
        ],
      },
      { heading: 'Recursos', items: resources },
    ];
  });

  // Prefer the explicit username; fall back to the user's full name, else
  // first name. (Avoids showing the email-prefix as a name.)
  const userName = $derived(
    ctx.user?.username ?? ctx.user?.fullName ?? ctx.user?.firstName ?? 'Admin',
  );
  const avatarUrl = $derived(ctx.user?.hasImage ? (ctx.user?.imageUrl ?? null) : null);

  function isActive(href: string, current: string): boolean {
    if (href === crmPath('/site/destaques')) href = crmPath('/site');
    return current === href || current.startsWith(href + '/');
  }

  let drawer: HTMLElement;
  let closer: HTMLButtonElement;
  $effect(() => {
    if (!$mobileDrawer) return;
    // The opener becomes inert, so transfer focus after the drawer can receive it.
    void tick().then(() => {
      if ($mobileDrawer && !drawer.contains(document.activeElement))
        closer?.focus({ preventScroll: true });
    });
    function travel(e: KeyboardEvent) {
      if (e.key !== 'Tab') return;
      const controls = [
        ...drawer.querySelectorAll<HTMLElement>('a,button:not([disabled]),[tabindex="0"]'),
      ].filter((el) => el.offsetWidth > 0);
      if (!controls.length) return;
      const start = controls[0]!,
        end = controls[controls.length - 1]!;
      if (!drawer.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? end : start).focus();
      } else if (e.shiftKey && document.activeElement === start) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        start.focus();
      }
    }
    document.addEventListener('keydown', travel);
    return () => document.removeEventListener('keydown', travel);
  });
</script>

<div
  id="crm-sidebar"
  role="dialog"
  aria-modal="true"
  aria-label="Áreas de trabalho"
  bind:this={drawer}
  inert={!$mobileDrawer}
  class="sidebar"
  class:mobile-open={$mobileDrawer}
  use:swipeToClose
>
  <div class="brand-block">
    <a
      href={crmPath($page.data?.access?.dashboard === 'off' ? '/viaturas' : '/dashboard')}
      aria-label="Início"
      onclick={() => mobileDrawer.close()}><Wordmark size="sm" /></a
    >
    <ThemeToggle size={44} round />
    <button
      type="button"
      class="drawer-close"
      aria-label="Fechar navegação"
      bind:this={closer}
      onclick={() => mobileDrawer.dismiss()}><X size={20} aria-hidden="true" /></button
    >
  </div>
  <nav class="nav-scroll" aria-label="Todas as áreas">
    {#each sections as section (section.heading)}
      <div class="nav-section" role="group" aria-label={section.heading}>
        <h2>{section.heading}</h2>
        {#each section.items as item (item.key)}
          {@const href = crmPath(item.key === 'site' ? '/site/destaques' : '/' + item.key)}
          {@const active = isActive(href, $page.url.pathname)}
          {@const count =
            (item.key === 'viaturas' ? vehicleCount : item.key === 'tarefas' ? taskCount : 0) ?? 0}
          <a
            class="nav-item"
            href={item.key === 'tarefas' && $page.data.taskStats?.path
              ? crmPath($page.data.taskStats.path)
              : href}
            aria-current={active ? 'page' : undefined}
            onclick={() => mobileDrawer.close()}
          >
            <ModuleIcon type={item.key} size={21} />
            {item.label}
            {#if count > 0}<span class="nav-badge"
                >{count} {item.key === 'viaturas' ? 'em stock' : 'por concluir'}</span
              >{/if}
          </a>
        {/each}
      </div>
    {/each}
    <button
      type="button"
      class="nav-item sidebar-toggle"
      onclick={() => sidebar.toggle()}
      aria-label={$sidebar === 'collapsed' ? 'Expandir menu' : 'Colapsar menu'}
      aria-expanded={$sidebar !== 'collapsed'}
    >
      {#if $sidebar === 'collapsed'}<Rows3 size={20} aria-hidden="true" />{:else}<PanelTop
          size={20}
          aria-hidden="true"
        />{/if}{$sidebar === 'collapsed' ? 'Mostrar legendas' : 'Só ícones na navegação'}
    </button>
  </nav>
  <div class="foot">
    <button
      type="button"
      data-quick-task
      class="drawer-task"
      aria-haspopup="dialog"
      aria-label="Tarefas rápidas"
      aria-expanded={$quickTask}
      onclick={() => {
        mobileDrawer.close();
        quickTask.toggle();
      }}
    >
      <ModuleIcon type="tarefas" size={21} /><span>Tarefas rápidas</span>
    </button>
    <div class="user-footer">
      <a
        class="user-profile-link"
        href={crmPath('/definicoes')}
        onclick={() => mobileDrawer.close()}
        aria-label={'Definições de ' + userName}
      >
        <Portrait name={userName} src={avatarUrl} size={38} />
        <div><strong>{userName}</strong><span>Definições</span></div>
        <ModuleIcon type="definicoes" size={20} />
      </a>
      <SignOutButton class="sign-out" redirectUrl={crmPath('/')}>
        <span class="sr-only">Terminar sessão</span><LogOut size={20} aria-hidden="true" />
      </SignOutButton>
    </div>
  </div>
</div>

<style>
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    width: var(--sidebar-w-mobile);
    max-height: 100dvh;
    background: var(--color-bg-1);
    z-index: 49;
    visibility: hidden;
    transform: translateX(-104%);
    display: flex;
    flex-direction: column;
    transition:
      transform var(--drawer-motion),
      visibility var(--drawer-motion);
    border-radius: 0 28px 28px 0;
    box-shadow: var(--shadow-floating);
  }
  .mobile-open {
    visibility: visible;
    transition: transform var(--drawer-motion);
    transition-property: transform;
    transform: translateX(var(--drawer-drag-x, 0px));
  }
  :global(html.drawer-dragging) .sidebar {
    transition: none;
  }
  .brand-block,
  .foot {
    flex: none;
    padding-inline: 16px;
  }
  .brand-block {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 84px;
    padding-top: env(safe-area-inset-top);
  }
  .brand-block a {
    margin-right: auto;
    max-width: 48%;
  }
  .brand-block :global(.wordmark) {
    width: 124px;
  }
  .drawer-close,
  .user-footer :global(.sign-out) {
    display: grid;
    place-items: center;
    min-height: 44px;
    min-width: 44px;
    border-radius: 50%;
    background: var(--color-bg-2);
    cursor: pointer;
  }
  .nav-scroll {
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0 16px 12px;
    flex: 1;
  }
  h2 {
    font: 670 12px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    margin: 18px 14px 6px;
  }
  .nav-section:first-child h2 {
    margin-top: 5px;
  }
  .nav-item,
  .drawer-task,
  .user-profile-link {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 47px;
    font: 650 15px/1.35 var(--font-sans);
    border-radius: 15px;
    cursor: pointer;
    padding: 7px 14px;
    width: 100%;
    text-align: left;
  }
  .nav-item :global(svg) {
    flex: none;
  }
  .nav-badge {
    margin-left: auto;
    text-align: right;
    font-size: 12px;
    font-weight: 595;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .nav-item[aria-current] {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  .drawer-task {
    background: var(--color-text);
    color: var(--color-bg-1);
    justify-content: center;
  }
  .foot {
    padding-block: 12px calc(11px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--color-border);
  }
  .user-footer {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 48px;
    align-items: center;
    margin-top: 8px;
    gap: 12px;
  }
  .user-footer :global(.sign-out) {
    width: 48px;
    height: 48px;
    cursor: pointer;
  }
  .user-profile-link :global(svg) {
    flex: none;
  }
  .user-profile-link {
    min-width: 0;
    gap: 9px;
    padding-inline: 4px 11px;
  }
  .user-profile-link div {
    display: grid;
    flex: 1;
    min-width: 0;
  }
  .user-profile-link strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .user-profile-link span {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .sidebar-toggle {
    margin-top: 12px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  @media (hover: hover) and (pointer: fine) {
    .sidebar :is(.nav-item, .drawer-close, .user-profile-link):hover,
    .user-footer :global(.sign-out:hover) {
      background: var(--color-interaction-hover);
    }
    .drawer-task:hover {
      background: var(--action);
      color: var(--action-ink);
    }
  }
  .sidebar :global(:is(.sign-out, .nav-item, .drawer-close, .user-profile-link)[data-crm-press]) {
    background: var(--color-interaction-active);
    opacity: 1;
  }
  .sidebar :global(:is(.sign-out, .nav-item, .drawer-close, .user-profile-link):focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  @media (max-height: 500px) {
    .brand-block {
      min-height: 57px;
    }
    .foot {
      padding-block: 5px calc(5px + env(safe-area-inset-bottom, 0px));
    }
    .user-footer {
      margin-top: 4px;
    }
    .user-profile-link {
      padding-block: 3px;
    }
  }
  @media (max-width: 767px) {
    .sidebar-toggle {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sidebar {
      transition: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .sidebar :is(a, button) {
      transition:
        background 0.16s ease,
        color 0.16s ease;
    }
  }
</style>
