<script lang="ts">
  import type { Snippet } from 'svelte';
  import ExportMenu from './ExportMenu.svelte';
  import ListTitle from './ListTitle.svelte';

  let {
    title,
    detail,
    description,
    exportUrl,
    query,
    children,
  }: {
    title: string;
    date?: Date;
    detail?: string;
    description?: string;
    exportUrl?: string;
    query?: string;
    children?: Snippet;
  } = $props();
</script>

<header class="list-heading">
  <div class="identity">
    <ListTitle {title} />
    {#if description || detail}<div class="context">
        {#if description}
          <p>{description}</p>
        {/if}
        {#if detail}<span>{detail}</span>{/if}
      </div>{/if}
  </div>
  {#if exportUrl || children}
    <div class="actions">
      {#if exportUrl}
        <div class="export"><ExportMenu baseHref={exportUrl} extraQuery={query} /></div>
      {/if}
      {@render children?.()}
    </div>
  {/if}
</header>

<style>
  .list-heading,
  .actions,
  .context {
    display: flex;
    align-items: center;
  }
  .list-heading {
    justify-content: space-between;
    gap: 12px;
  }
  .identity {
    min-width: 0;
  }
  .context {
    margin-top: 7px;
    gap: 6px 8px;
    color: var(--color-text-muted);
    font: 500 13px/1.5 var(--font-sans);
    flex-wrap: wrap;
  }
  .context span {
    border-left: 1px solid var(--color-border-strong);
    margin-left: 4px;
    padding-left: 12px;
    font-variant-numeric: tabular-nums;
  }
  .actions {
    gap: 10px;
  }
  .actions :global(.crm-action) {
    font-weight: 600;
  }
  @media (prefers-reduced-motion: no-preference) {
    .actions :global(.crm-action svg) {
      transition: scale 200ms var(--ease-brand);
    }
    .actions :global(.crm-action:active svg) {
      scale: 0.88;
    }
  }
  @media (max-width: 767px) {
    .export,
    .actions :global(.desktop-only) {
      display: none;
    }
    .context span {
      flex-basis: 100%;
      margin: 0;
      padding: 0;
      border: 0;
    }
    :global(.registry) .identity {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .actions :global(.crm-action) {
      padding-inline: 12px;
    }
    .actions :global(.action-text) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .actions :global(.crm-action:has(.action-text)) {
      width: 44px;
      padding: 0;
    }
  }
</style>
