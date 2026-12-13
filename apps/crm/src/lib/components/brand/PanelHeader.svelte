<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconComponent } from '$lib/types/ui';

  interface Props {
    icon: IconComponent;
    title: string;
    level?: 2 | 3;
    wrapTitle?: boolean;
    focusTarget?: string;
    meta?: string;
    metaCount?: boolean;
    titleGroup?: Snippet<[Snippet]>;
    actions?: Snippet;
    /** Override the icon color (e.g. "text-[#e6b800]" for the trophy). Defaults to text. */
    iconClass?: string;
    variant?: 'default' | 'dashboard';
  }

  let {
    icon: Icon,
    title,
    level = 3,
    wrapTitle = false,
    focusTarget,
    meta,
    metaCount = false,
    titleGroup,
    actions,
    iconClass = 'text-[var(--color-text)]',
    variant = 'default',
  }: Props = $props();
</script>

<div
  class="panel-header flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3"
  class:dashboard-header={variant === 'dashboard'}
>
  <div class="flex items-center gap-2.5 min-w-0">
    <span class="panel-icon {iconClass}"><Icon size={variant === 'dashboard' ? 21 : 16} aria-hidden="true" /></span>
    {#snippet heading()}
      <svelte:element this={level === 2 ? 'h2' : 'h3'}
        id={focusTarget}
        tabindex={focusTarget ? -1 : undefined}
        class:wrap-title={wrapTitle}
        class="panel-heading-title truncate"
      >
        {title}
      </svelte:element>
    {/snippet}
    {#if titleGroup}
      {@render titleGroup(heading)}
    {:else}
      {@render heading()}
    {/if}
    {#if meta}
      <span
        class:meta-count={metaCount}
        class="panel-meta"
      >
        {meta}
      </span>
    {/if}
  </div>
  {#if actions}
    <div class="flex items-center gap-2">{@render actions()}</div>
  {/if}
</div>

<style>
  .panel-header {
    background: color-mix(in oklab, var(--color-bg-2) 45%, transparent);
  }
  .panel-icon {
    display: grid;
    flex: 0 0 30px;
    width: 30px;
    height: 30px;
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg-1);
  }
  .panel-heading-title {
    color: var(--color-text);
    font: 650 15px/1.35 var(--font-sans);
    letter-spacing: -0.01em;
  }
  .wrap-title {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .panel-meta {
    margin-inline-start: 4px;
    color: var(--color-text-muted);
    font: 500 12px/1.35 var(--font-sans);
  }
  .meta-count {
    flex: none;
    margin-inline-start: 6px;
    color: var(--color-text-muted);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    letter-spacing: .02em;
    line-height: 1;
    white-space: nowrap;
  }
  .panel-heading-title[tabindex] {
    scroll-margin-block: 82px;
  }
  .panel-heading-title[tabindex]:focus-visible {
    outline-offset: 3px;
  }
  .dashboard-header {
    padding: 18px 20px;
    align-items: center;
    flex-wrap: wrap;
    row-gap: 12px;
  }
  .dashboard-header > div:first-child {
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr);
    column-gap: 12px;
    row-gap: 4px;
  }
  .dashboard-header .panel-icon {
    align-self: stretch;
    width: 42px;
    height: auto;
    min-height: 42px;
    border-radius: 5px;
  }
  .dashboard-header > div:first-child:has(.panel-meta) .panel-icon {
    grid-row: 1 / 3;
  }
  .dashboard-header .panel-heading-title {
    grid-column: 2;
    overflow: visible;
    white-space: normal;
  }
  .dashboard-header .panel-meta {
    grid-column: 2;
    margin-left: 0;
    font-size: 11px;
  }
</style>
