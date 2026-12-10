<script lang="ts">
  import { page } from '$app/state';
  import { crmPath } from '$lib/paths';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();
  const tabs = $derived([
    { href: crmPath('/definicoes'), label: 'Preferências e perfil' },
    ...(data.currentUser?.role === 'ADMIN'
      ? [{ href: crmPath('/definicoes/oportunidades'), label: 'Oportunidades' }]
      : []),
  ]);
</script>

<section class="list-frame settings-area">
  <PageTitle text="Definições" />
  <nav aria-label="Secções de definições">
    {#each tabs as tab (tab.href)}
      <a
        href={tab.href}
        aria-current={page.url.pathname.replace(/\/$/, '') === tab.href ? 'page' : undefined}
      >
        {tab.label}
      </a>
    {/each}
  </nav>
  {@render children()}
</section>

<style>
  .settings-area {
    padding-block: 32px 48px;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    border-bottom: 1px solid var(--color-border);
    margin: 20px 0 24px;
  }
  nav a {
    display: inline-flex;
    align-items: center;
    min-height: 46px;
    padding: 8px 14px;
    border-bottom: 2px solid transparent;
    color: var(--color-text-muted);
    font-weight: 650;
    font-size: 15px;
  }
  nav a:hover,
  nav a[aria-current] {
    color: var(--color-text);
    border-color: var(--color-red);
  }
  @media (max-width: 767px) {
    .settings-area {
      padding-block: 18px 24px;
    }
    nav {
      margin-block: 12px 18px;
    }
  }
</style>
