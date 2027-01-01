<script lang="ts">
  import { page } from '$app/stores';
  import { crmPath } from '$lib/paths';
  import PageTitle from '$lib/components/brand/PageTitle.svelte';
  import { Star, MessageSquare, Tag } from 'lucide-svelte';
  import type { Snippet } from 'svelte';
  let { children }: { children: Snippet } = $props();
  const reviews = $derived($page.route.id?.startsWith('/(app)/site/reviews'));
  const campaigns = $derived($page.route.id === '/(app)/site/campanhas');
  let tabs: HTMLElement;

  $effect(() => {
    const index = reviews ? 2 : campaigns ? 1 : 0;
    const tab = tabs?.children[index];
    if (!tab || tabs.scrollWidth <= tabs.clientWidth) return;
    const container = tabs.getBoundingClientRect();
    const item = tab.getBoundingClientRect();
    if (item.left < container.left) tabs.scrollLeft += item.left - container.left;
    else if (item.right > container.right) tabs.scrollLeft += item.right - container.right;
  });
</script>

<section class="site-workspace">
  <header>
    <p class="crm-field-caption">Gestão da montra online</p>
    <PageTitle text="Site público" size="lg" />
  </header>
  <nav bind:this={tabs} aria-label="Secções do site público">
    <a href={crmPath('/site/destaques')} aria-current={!reviews && !campaigns ? 'page' : undefined}
      ><Star size={17} aria-hidden="true" />Destaques</a
    >
    <a href={crmPath('/site/campanhas')} aria-current={campaigns ? 'page' : undefined}
      ><Tag size={17} aria-hidden="true" />Campanhas</a
    >
    {#if $page.data.currentUser?.role === 'ADMIN'}
      <a href={crmPath('/site/reviews')} aria-current={reviews ? 'page' : undefined}
        ><MessageSquare size={17} aria-hidden="true" />Avaliações</a
      >
    {/if}
  </nav>
  {@render children()}
</section>

<style>
  .site-workspace {
    padding: 32px 0 48px;
    min-width: 0;
  }
  header {
    margin-bottom: 26px;
  }
  header p {
    margin-bottom: 8px;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
    border-bottom: 1px solid var(--color-border-strong);
    margin-bottom: 28px;
  }
  nav a {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-height: 48px;
    padding: 0 2px 12px;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 600;
  }
  nav a[aria-current='page'] {
    border-bottom-color: var(--color-red);
    color: var(--color-text);
  }
  nav a:hover {
    color: var(--color-text);
  }
  nav a:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
    border-radius: 3px;
  }
  @media (max-width: 767px) {
    header {
      position: absolute;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
      overflow: hidden;
    }
    .site-workspace {
      padding-top: 0;
    }
    nav {
      justify-content: space-between;
      margin-bottom: 16px;
      gap: 8px;
      flex-wrap: nowrap;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: thin;
    }
    nav a {
      padding: 0;
      font-size: clamp(12.5px, 3.55vw, 14px);
      gap: 4px;
      flex: 0 0 auto;
      white-space: nowrap;
      margin-bottom: 0;
    }
    nav a:focus-visible {
      outline-offset: -2px;
    }
  }
  @media (max-width: 400px) {
    nav a :global(svg) {
      display: none;
    }
  }
</style>
