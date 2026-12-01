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
    actions,
    iconClass = 'text-[var(--color-text)]',
    variant = 'default',
  }: Props = $props();
</script>

<div
  class="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3"
  class:dashboard-header={variant === 'dashboard'}
>
  <div class="flex items-center gap-2.5 min-w-0">
    <Icon class="h-[18px] w-[18px] {iconClass} flex-shrink-0" />
    <div class="h-[18px] w-[1.5px] bg-[var(--color-red)] flex-shrink-0"></div>
    <svelte:element this={level === 2 ? 'h2' : 'h3'}
      id={focusTarget}
      tabindex={focusTarget ? -1 : undefined}
      class:wrap-title={wrapTitle}
      class="panel-heading-title font-display text-[18px] font-bold italic uppercase tracking-[-0.01em] leading-none text-[var(--color-text)] truncate"
    >
      {title}
    </svelte:element>
    {#if meta}
      <span
        class:meta-count={metaCount}
        class="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-faint)] ml-1"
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
  .wrap-title {
    white-space: normal;
    overflow-wrap: anywhere;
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
    grid-template-columns: 18px 1.5px minmax(0, 1fr);
    column-gap: 10px;
    row-gap: 6px;
  }
  .dashboard-header :global(svg) {
    width: 18px;
    height: 18px;
    grid-row: 1 / 3;
  }
  .dashboard-header > div:first-child > div {
    display: block;
    grid-row: 1 / 3;
    height: 32px;
  }
  .dashboard-header .panel-heading-title {
    grid-column: 3;
    font-size: 17px;
    line-height: 1.1;
    overflow: visible;
    white-space: normal;
  }
  .dashboard-header > div:first-child > span {
    grid-column: 3;
    margin-left: 0;
    font-size: 9px;
    letter-spacing: 0.09em;
  }
</style>
