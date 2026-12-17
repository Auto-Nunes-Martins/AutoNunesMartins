<script lang="ts">
  import { page } from '$app/state';
  import { crmPath } from '$lib/paths';
  import ListTitle from '$lib/components/common/ListTitle.svelte';
  import '$lib/styles/administration.css';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();
  const tabs = $derived([
    { href: crmPath('/definicoes'), label: 'Preferências e perfil' },
    ...(data.currentUser?.role === 'ADMIN'
      ? [{ href: crmPath('/definicoes/oportunidades'), label: 'Oportunidades' }]
      : []),
  ]);
</script>

<section class="settings-area admin-page">
  <header>
    <div class="page-title"><ListTitle title="Definições" /></div>
    {#if tabs.length > 1}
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
    {/if}
  </header>
  {@render children()}
</section>

<style>
  .settings-area {
    container: personal / inline-size;
  }
  header {
    display:flex;
    align-items:center;
    flex-wrap:wrap;
    gap:4px clamp(36px,4vw,70px);
    border-bottom:1px solid var(--color-border);
    margin-bottom:22px;
  }
  .page-title {margin-bottom:16px}
  nav {display:flex;flex-wrap:wrap;
    align-self:stretch;
    margin:0;
    border:0;
    gap:clamp(22px,2.4vw,40px);
  }
  nav a {
    display:inline-flex;align-items:center;min-height:44px;color:var(--color-text-muted);
    padding:0 0 15px;
    border:0;
    position:relative;
    font:600 14px/1.35 var(--font-sans);
    letter-spacing:-.01em;
    transition:color 145ms var(--ease-brand);
  }
  nav a[aria-current],nav a:focus-visible {color:var(--color-text);}
  @media (hover:hover) and (pointer:fine) { nav a:hover {color:var(--color-text)} }
  nav a[aria-current]::after {
    content:'';
    position:absolute;
    inset:auto 0 -1px;
    height:2px;
    background:var(--color-red);
  }
  @media(max-width:767px){
    header{ margin-bottom:16px; }
    header:not(:has(nav)){ border:0; }
    nav {gap:clamp(12px,5vw,25px)}
    nav a{padding:0;min-height:50px;font-size:clamp(13px,3.8vw,14px)}
  }
  @container personal (max-width:570px) {
    nav a {padding:0}
    .page-title{margin-bottom:0}
  }
</style>
