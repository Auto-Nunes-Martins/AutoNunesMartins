<script lang="ts">
  import { page } from '$app/stores';
  import { crmPath } from '$lib/paths';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import '$lib/styles/showcase.css';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
  const tabs = $derived([
    ['destaques', 'Destaques'],
    ['campanhas', 'Campanhas'],
    ...($page.data.currentUser?.role === 'ADMIN' ? [['reviews', 'Avaliações']] : []),
  ]);
</script>

<section class="site-workspace">
  <header>
    <div>
      <CollectionTitle title="Montra" />
      {#if $page.data.accountNotice}<span class="local">Demonstração local</span>{/if}
    </div>
    <nav class="crm-filter-line" use:selectionTrack aria-label="Secções do site público">
      {#each tabs as [slug, title]}
        <a
          href={crmPath('/site/' + slug)}
          aria-current={$page.route.id?.startsWith('/(app)/site/' + slug) ? 'page' : undefined}
          >{title}</a
        >
      {/each}
    </nav>
  </header>
  {@render children()}
</section>

<style>
  .site-workspace {
    min-width: 0;
    padding: 20px 0 46px;
    max-width: 1450px;
    margin: auto;
  }
  header,
  header div {
    display: flex;
    align-items: center;
    gap: 6px 16px;
    flex-wrap: wrap;
  }
  header {
    margin-bottom: 20px;
    justify-content: space-between;
  }
  .local {
    font: 550 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  nav {
    border-bottom: 1px solid var(--color-border);
    gap: clamp(16px, 2.4vw, 36px);
    flex-wrap: wrap;
    max-width: 100%;
  }
  @media (max-width: 767px) {
    .site-workspace {
      padding-top: 10px;
    }
    header {
      margin-bottom: 12px;
      gap: 6px;
    }
    header div {
      min-height: 44px;
      width: 100%;
      justify-content: space-between;
    }
    nav {
      width: 100%;
      gap: 0;
      justify-content: space-between;
      column-gap: 8px;
    }
    nav a {
      font-size: clamp(13px, 3.8vw, 15px);
    }
    nav a:last-child:nth-child(2) {
      margin-right: auto;
      margin-left: 20px;
    }
  }
</style>
