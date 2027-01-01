<script lang="ts">
  import { page } from '$app/stores';
  import { crmPath } from '$lib/paths';
  import {
    CalendarCheck,
    CarFront,
    MessagesSquare,
    UsersRound,
    ReceiptText,
    LayoutDashboard,
  } from 'lucide-svelte';
  let {
    vehicleCount = null,
    taskCount = null,
  }: { vehicleCount?: number | null; taskCount?: number | null } = $props();
  const items = $derived([
    $page.data.access?.dashboard === 'off'
      ? { path: '/clientes', label: 'Clientes', icon: UsersRound }
      : { path: '/dashboard', label: 'Hoje', icon: LayoutDashboard },
    { path: '/oportunidades', label: 'Pedidos', icon: MessagesSquare },
    { path: '/viaturas', label: 'Viaturas', icon: CarFront, count: vehicleCount },
    { path: '/vendas', label: 'Vendas', icon: ReceiptText },
    { path: '/tarefas', label: 'Tarefas', icon: CalendarCheck, count: taskCount },
  ]);
</script>

<nav class="bottom-nav" aria-label="Navegação principal">
  {#each items as item (item.path)}
    {@const href = crmPath(item.path)}
    {@const active = $page.url.pathname === href || $page.url.pathname.startsWith(href + '/')}
    <a
      class="bn-item"
      class:bn-item-active={active}
      {href}
      aria-current={active ? 'page' : undefined}
      title={item.path === '/oportunidades' ? 'Oportunidades' : item.label}
    >
      <span class="drawing"
        ><item.icon size={20} strokeWidth={active ? 2 : 1.75} />
        {#if item.count && item.count > 0}<span
            class="bn-badge"
            aria-label={item.count + ' ' + item.label.toLowerCase()}
            >{item.count > 99 ? '99+' : item.count}</span
          >{/if}
      </span>
      <span class="bn-label">{item.label}</span>
    </a>
  {/each}
</nav>

<style>
  .bottom-nav {
    display: none;
    position: fixed;
    inset: auto 0 0;
    z-index: 20;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    padding: 0 max(env(safe-area-inset-right), 4px) env(safe-area-inset-bottom)
      max(env(safe-area-inset-left), 4px);
    border-top: 1px solid var(--color-border);
    background: var(--color-bg-1);
  }
  @media (max-width: 767px) {
    .bottom-nav {
      display: grid;
    }
    :global(html[data-keyboard]) .bottom-nav {
      display: none;
    }
  }
  .bn-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 56px;
    gap: 4px;
    position: relative;
    color: var(--color-text-muted);
    font: 500 clamp(11px, 3vw, 13px)/1.2 var(--font-sans);
  }
  .bn-item-active {
    color: var(--color-text);
    font-weight: 650;
  }
  .bn-item-active:before {
    content: '';
    position: absolute;
    inset: -1px 18% auto;
    height: 2px;
    background: var(--color-red);
  }
  .bn-badge {
    position: absolute;
    top: -2px;
    left: calc(100% - 1px);
    background: var(--color-bg-1);
    padding: 1px 2px;
    font: 650 11px var(--font-sans);
    border-radius: 8px;
    color: var(--color-text);
  }
  .drawing {
    display: grid;
    place-items: center;
    position: relative;
  }
  .bn-item-active .drawing {
    color: var(--color-red-soft);
  }
  @media (hover: hover) {
    .bn-item:hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
  }
  .bottom-nav a:focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: -3px;
  }
  .bottom-nav :global([data-crm-press]) {
    opacity: 1;
    background: var(--color-interaction-active);
    color: var(--color-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .drawing {
      transition: scale 0.18s var(--ease-brand);
    }
    :global([data-crm-press]) .drawing {
      scale: 0.84;
      transition-duration: 65ms;
    }
  }
  @media (max-width: 354px) {
    .bottom-nav {
      grid-template-columns: repeat(5, minmax(0, 1fr));
      padding-inline: 0;
    }
    .bn-badge {
      font-size: 10px;
    }
  }
</style>
