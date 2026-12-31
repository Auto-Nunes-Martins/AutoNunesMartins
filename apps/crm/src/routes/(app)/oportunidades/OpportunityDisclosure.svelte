<script lang="ts">
  import { ChevronDown } from 'lucide-svelte';
  import type { Snippet } from 'svelte';
  import type { IconComponent } from '$lib/types/ui';

  let {
    icon: Icon,
    label,
    shortLabel,
    expanded = $bindable(false),
    danger = false,
    quiet = false,
    id,
    children,
  }: {
    icon?: IconComponent;
    label: string;
    shortLabel?: string;
    expanded?: boolean;
    danger?: boolean;
    quiet?: boolean;
    id?: string;
    children: Snippet;
  } = $props();

  const contentId = $props.id();
</script>

<button
  {id}
  type="button"
  class:danger
  class:quiet
  aria-label={shortLabel ? label : undefined}
  aria-expanded={expanded}
  aria-controls={contentId}
  onclick={() => (expanded = !expanded)}
>
  {#if Icon}<Icon size={17} aria-hidden="true" />{/if}
  <span class:long-label={!!shortLabel}>{label}</span>
  {#if shortLabel}<span class="short-label">{shortLabel}</span>{/if}
  <ChevronDown class="indicator" size={16} aria-hidden="true" />
</button>
<div class="disclosure-body" class:expanded id={contentId} inert={!expanded}>
  <div class="disclosure-clip">
    <div class="disclosure-content">{@render children()}</div>
  </div>
</div>

<style>
  button {
    --disclosure-surface: var(--color-control, var(--color-bg-0));
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 8px;
    width: fit-content;
    min-height: 44px;
    max-width: 100%;
    padding: 8px 11px 8px 12px;
    scroll-margin-block-start: 76px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--disclosure-surface);
    box-shadow: none;
    color: var(--color-text);
    font-size: 15px;
    font-weight: 650;
    line-height: 1.35;
    text-align: start;
    vertical-align: top;
    cursor: pointer;
    -webkit-tap-highlight-color: var(--color-interaction-active);
  }
  button span {
    min-width: 0;
  }
  .short-label {
    display: none;
  }
  @container detail (max-width: 550px) {
    .long-label {
      display: none;
    }
    .short-label {
      display: inline;
    }
  }
  button :global(svg) {
    flex: none;
  }
  button :global(.indicator) {
    margin-inline-start: 4px;
    color: var(--color-text-muted);
  }
  button.danger,
  button.danger :global(.indicator) {
    color: var(--color-danger);
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover {
      background: color-mix(in srgb, var(--color-text) 6%, var(--disclosure-surface));
      border-color: var(--color-border-strong);
    }
    button[aria-expanded='true']:hover {
      background: color-mix(in srgb, var(--color-text) 6%, var(--color-bg-3));
    }
  }
  button[aria-expanded='true'] {
    background: var(--color-bg-3);
    border-color: var(--color-border-strong);
  }
  button[aria-expanded='true'] :global(.indicator) {
    transform: rotate(180deg);
  }
  @media (hover: hover) and (pointer: fine) {
    button:active:hover,
    button[aria-expanded='true']:active:hover {
      background: color-mix(in srgb, var(--color-text) 15%, var(--disclosure-surface));
    }
  }
  button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  button.quiet {
    --disclosure-surface: transparent;
    border-color: transparent;
    font-weight: 600;
  }
  button.quiet[aria-expanded='true'] {
    background: var(--color-bg-1);
  }
  @media (hover: hover) and (pointer: fine) {
    button.quiet:hover {
      background: color-mix(in srgb, currentColor 6%, transparent);
    }
    button.quiet[aria-expanded='true']:hover {
      background: color-mix(in srgb, currentColor 6%, var(--color-bg-1));
    }
    button.quiet:active:hover,
    button.quiet[aria-expanded='true']:active:hover {
      background: color-mix(in srgb, currentColor 11%, transparent);
    }
  }
  .disclosure-body {
    display: grid;
    grid-template-rows: 0fr;
  }
  .disclosure-body.expanded {
    grid-template-rows: 1fr;
  }
  .disclosure-clip {
    min-height: 0;
    overflow: clip;
    overflow-clip-margin: 4px;
  }
  .disclosure-content {
    display: grid;
    gap: 10px;
    padding-block: 12px 4px;
  }
  @media (prefers-reduced-motion: reduce) {
    button,
    button :global(.indicator),
    .disclosure-body {
      transition-property: none;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition:
        background-color 140ms,
        border-color 140ms;
    }
    button :global(.indicator) {
      transition: transform 200ms ease;
    }
    .disclosure-body {
      transition: grid-template-rows 240ms ease;
    }
  }
</style>
