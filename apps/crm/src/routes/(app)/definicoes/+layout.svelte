<script lang="ts">
  import { page } from '$app/state';
  import { crmPath } from '$lib/paths';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import '$lib/styles/administration.css';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();
  const tabs = $derived([
    { href: crmPath('/definicoes'), label: 'Conta e preferências' },
    ...(data.currentUser?.role === 'ADMIN'
      ? [{ href: crmPath('/definicoes/oportunidades'), label: 'Pedidos' }]
      : []),
  ]);
</script>

<section class="settings-area admin-page">
  <header>
    <div class="page-title"><CollectionTitle title="Definições" /></div>
    {#if tabs.length > 1}
      <nav class="crm-filter-line" use:selectionTrack aria-label="Secções de definições">
        {#each tabs as tab (tab.href)}
          <a
            href={tab.href}
            aria-current={page.url.pathname.replace(/\/$/, '') === tab.href ? 'page' : undefined}
          >
            {tab.label}
          </a>
        {/each}
      </nav>
    {/if}
  </header>
  {@render children()}
</section>

<style>
  .settings-area {
    container: personal / inline-size;
    max-width: 1180px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 24px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }
  nav {
    border-bottom: 1px solid var(--color-border);
  }
  @container personal (max-width:600px) {
    nav {
      width: 100%;
      justify-content: start;
      gap: 26px;
    }
    header {
      gap: 4px;
      margin-bottom: 17px;
    }
  }
</style>
