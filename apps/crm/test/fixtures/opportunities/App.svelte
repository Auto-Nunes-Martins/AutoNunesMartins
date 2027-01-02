<script lang="ts">
  import { onMount } from 'svelte';
  import { Menu, Bell, RotateCcw, Sun, Moon } from 'lucide-svelte';
  import Inbox from '../../../src/routes/(app)/oportunidades/+page.svelte';
  import Settings from '../../../src/routes/(app)/definicoes/oportunidades/+page.svelte';
  import Customer from '../../../src/routes/(app)/clientes/[id]/+page.svelte';
  import Sidebar from '$lib/components/shell/Sidebar.svelte';
  import ContactNotificationList from '$lib/components/shell/ContactNotificationList.svelte';
  import { sidebar, mobileDrawer } from '$lib/stores/sidebar';
  import { installPressFeedback } from '$lib/interactions/pressFeedback';
  import { hasUnsavedForms } from '$lib/forms/formFeedback';
  import { read, dismiss, reset, options, customerDetail } from './data';

  const url = new URL(location.href);
  const customer = url.pathname.startsWith('/clientes/')
    ? customerDetail(url.pathname.slice(10))
    : null;
  let dark = $state(
    url.searchParams.get('tema') === 'escuro' ||
      (!url.searchParams.has('tema') && sessionStorage.getItem('theme') !== 'light'),
  );
  let data = $state.raw(read(url));
  let form = $state<null | import('../../../src/routes/(app)/oportunidades/$types').ActionData>(
    null,
  );
  let notices = $state(false);
  let info = $state('');
  const settings = {
    ...options,
    revision: 1,
    mode: 'rotation' as const,
    sellers: ['alice', 'bruno'],
    paused: [],
  };

  $effect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    sessionStorage.setItem('theme', document.documentElement.dataset.theme);
  });
  function drop(id: string) {
    dismiss(id);
    data = read(url);
    if (!data.notices.length) notices = false;
  }
  function restrict(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest?.('a');
    if (!link || link.hasAttribute('download')) return;
    const target = new URL(link.href, location.href);
    if (
      target.origin !== location.origin ||
      (!['/oportunidades', '/definicoes/oportunidades'].includes(target.pathname) &&
        !/^\/clientes\/[a-z0-9-]+$/.test(target.pathname))
    ) {
      event.preventDefault();
      info = 'Esta demonstração só inclui Oportunidades.';
      setTimeout(() => (info = ''), 3500);
    }
  }
  onMount(installPressFeedback);
  onMount(() => {
    sidebar.hydrate();
    function guard(event: BeforeUnloadEvent) {
      if (hasUnsavedForms()) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    function update(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      data = read(url);
      if (event.detail) form = event.detail;
    }
    function navigation() {
      url.href = location.href;
      form = null;
      data = read(url);
    }
    function restrictSubmission(event: SubmitEvent) {
      if (location.pathname === '/oportunidades' || location.pathname === '/') return;
      event.preventDefault();
      event.stopPropagation();
      info = 'Nesta demonstração só é possível guardar alterações nos pedidos.';
      setTimeout(() => (info = ''), 3500);
    }
    window.addEventListener('fixture-navigation', navigation);
    window.addEventListener('popstate', navigation);
    window.addEventListener('fixture-update', update);
    window.addEventListener('beforeunload', guard);
    document.addEventListener('click', restrict, true);
    document.addEventListener('submit', restrictSubmission, true);
    return () => {
      window.removeEventListener('fixture-navigation', navigation);
      window.removeEventListener('popstate', navigation);
      window.removeEventListener('fixture-update', update);
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('click', restrict, true);
      document.removeEventListener('submit', restrictSubmission, true);
    };
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') notices = false;
  }}
/>
<Sidebar />
<main inert={$mobileDrawer}>
  <header class="demo">
    <button
      id="crm-drawer-trigger"
      type="button"
      aria-label="Abrir navegação"
      onclick={() => mobileDrawer.open()}><Menu size={18} /></button
    >
    <span>Demo local · Sem envios</span>
    <button type="button" aria-label="Repor exemplos" title="Repor exemplos" onclick={reset}
      ><RotateCcw size={16} /></button
    >
    <button type="button" aria-label="Mudar tema" title="Mudar tema" onclick={() => (dark = !dark)}>
      {#if dark}<Sun size={18} />{:else}<Moon size={18} />{/if}
    </button>
    <button
      type="button"
      aria-label="Contactos por rever"
      aria-expanded={notices}
      onclick={() => (notices = !notices)}
    >
      <Bell size={18} />{#if data.notices.length}<span>{data.notices.length}</span>{/if}
    </button>
    {#if notices}
      <div class="notice-demo">
        {#if data.notices.length}
          <ContactNotificationList items={data.notices} onDelete={drop} onSeen={drop} />
        {:else}<p>Não há avisos por ler.</p>{/if}
      </div>
    {/if}
  </header>
  {#if info}<p role="status" class="demo-info">{info}</p>{/if}
  {#if customer}
    <a class="return" href="/oportunidades">Voltar às oportunidades</a>
    <Customer data={{ ...data, customer, picture: null }} />
  {:else if url.pathname === '/definicoes/oportunidades'}
    <a class="return" href="/oportunidades">Voltar às oportunidades</a>
    <Settings data={{ ...data, settings, email: options.email }} form={null} params={{}} />
  {:else}
    <Inbox {data} {form} params={{}} />
  {/if}
</main>

<style>
  main {
    margin-left: var(--sidebar-w);
    padding: 0 24px 80px;
    transition: margin-left var(--sidebar-duration);
  }
  :global([data-sidebar='collapsed']) main {
    margin-left: var(--sidebar-w-collapsed);
  }
  .demo {
    display: flex;
    align-items: center;
    gap: 4px;
    position: relative;
    padding-block: 4px;
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .demo > span {
    margin-inline-end: auto;
  }
  .demo > button {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    gap: 3px;
    border-radius: 6px;
  }
  .demo > button:hover,
  .demo > button[aria-expanded='true'] {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .demo > button span {
    border-radius: 20px;
    color: white;
    background: var(--color-red);
    font-weight: 600;
    padding: 2px 6px;
  }
  .demo-info,
  .notice-demo {
    padding: 16px;
    z-index: 50;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg-1);
    color: var(--color-text);
    font-size: 14px;
    box-shadow: 0 12px 32px #0002;
  }
  .notice-demo {
    position: absolute;
    inset: auto 0 auto auto;
    top: 100%;
    width: min(410px, 100%);
    max-height: 75vh;
    overflow: auto;
  }
  .demo-info {
    position: fixed;
    bottom: 20px;
    right: 16px;
  }
  #crm-drawer-trigger {
    display: none;
  }
  .return {
    display: block;
    margin: 20px 0;
  }
  @media (max-width: 767px) {
    main,
    :global([data-sidebar='collapsed']) main {
      margin-left: 0;
      padding-inline: 16px;
    }
    #crm-drawer-trigger {
      display: flex;
      margin-inline-start: -8px;
    }
    .demo {
      gap: 0;
      font-size: 11px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    main {
      transition: none;
    }
  }
</style>
