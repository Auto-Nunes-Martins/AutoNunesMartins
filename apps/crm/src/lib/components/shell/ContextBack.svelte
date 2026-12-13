<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { ArrowLeft } from 'lucide-svelte';
  import { page } from '$app/stores';
  import { crmPath, crmRoute } from '$lib/paths';
  import { contextualParent, listContext } from '$lib/lists/navigationContext';
  let { userKey }: { userKey: string } = $props();
  let lists = $state<Record<string, string>>({});
  $effect(() => {
    userKey;
    lists = {};
  });
  afterNavigate(({ from }) => {
    const previous = from && listContext(crmRoute(from.url.pathname), from.url.search);
    if (previous) lists = { ...lists, [previous.section]: previous.href };
    const context = listContext(crmRoute($page.url.pathname), $page.url.search);
    if (context) lists = { ...lists, [context.section]: context.href };
  });
  const parent = $derived(contextualParent(crmRoute($page.url.pathname)));
  const sale = $derived(/^\/viaturas\/[^/]+\/vender\/?$/.test(crmRoute($page.url.pathname)));
  const href = $derived(
    parent && /^\/[a-z]+$/.test(parent.href)
      ? (lists[parent.href.slice(1)] ?? parent.href)
      : parent?.href,
  );
</script>

{#if parent && href}
  <a class="context-back" class:sale href={crmPath(href)}>
    {#if sale}<ArrowLeft size={16} aria-hidden="true" />{:else}← {/if}{parent.label}
  </a>
{/if}

<style>
  .context-back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    gap: 8px;
    font-size: 13px;
    color: var(--color-text-muted);
    text-decoration: none;
    margin-top: 16px;
  }
  .context-back:hover {
    color: var(--color-text);
  }
  .context-back:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .context-back.sale {
    position: relative;
    isolation: isolate;
    margin-top: 4px;
    font-weight: 500;
    gap: 9px;
    border-radius: var(--radius-btn);
    transition: color 160ms ease;
  }
  .sale::before {
    content: '';
    position: absolute;
    inset: 5px -9px;
    z-index: -1;
    border-radius: inherit;
    background: var(--color-bg-2);
    opacity: 0;
    transition: opacity 160ms ease;
    pointer-events: none;
  }
  .sale:is(:hover, :focus-visible)::before { opacity: 1; }
  @media (prefers-reduced-motion: no-preference) {
    .sale :global(svg) { transition: transform 190ms var(--ease-brand); }
    .sale:is(:hover, :focus-visible) :global(svg) { transform: translateX(-3px); }
  }
</style>
