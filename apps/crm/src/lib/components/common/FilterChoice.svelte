<script lang="ts">
  import type { Snippet } from 'svelte';
  let {
    selected = false,
    disabled = false,
    compact = false,
    onclick,
    title,
    markerColor,
    children,
  }: {
    selected?: boolean;
    disabled?: boolean;
    compact?: boolean;
    onclick?: (event: MouseEvent) => void;
    title?: string;
    markerColor?: string;
    children?: Snippet;
  } = $props();
</script>

<button
  type="button"
  class="filter-choice"
  class:compact
  aria-pressed={selected}
  {disabled}
  {onclick}
  {title}
>
  {#if markerColor}<span class="choice-marker" style:background={markerColor} aria-hidden="true"
    ></span>{/if}
  <span class="choice-label">{@render children?.()}</span>
  <svg class="choice-check" viewBox="0 0 16 16" fill="none" aria-hidden="true"
    ><path
      d="m3.5 8 3 3 6-6"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    /></svg
  >
</button>

<style>
  .filter-choice {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    position: relative;
    gap: 6px;
    min-height: 34px;
    max-width: 100%;
    padding: 5px 16px;
    border: 1px solid transparent;
    border-radius: var(--radius-btn);
    background-color: transparent;
    color: var(--color-text-muted);
    font: 550 13px/1.4 var(--font-sans);
    text-align: left;
    transition:
      background-color 200ms,
      border-color 200ms,
      color 180ms;
  }
  @media (hover: hover) {
    .filter-choice:enabled:not([aria-pressed='true']):hover {
      background-color: var(--color-bg-2);
      border-color: var(--color-border);
      color: var(--color-text);
    }
  }
  .filter-choice[aria-pressed='true'] {
    color: var(--color-text);
    background-color: color-mix(in srgb, var(--color-text) 10%, var(--color-bg-2));
    border-color: color-mix(in srgb, var(--color-text) 18%, var(--color-bg-2));
  }
  .filter-choice.compact {
    min-height: 26px;
    padding-inline: 8px;
  }
  .filter-choice:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 2px;
  }
  .filter-choice:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .choice-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .choice-marker {
    width: 6px;
    height: 6px;
    flex-shrink: 0;
    border-radius: 50%;
  }
  .choice-check {
    position: absolute;
    right: 5px;
    width: 12px;
    height: 12px;
    opacity: 0;
    stroke-dasharray: 14;
    stroke-dashoffset: 14;
  }
  [aria-pressed='true'] .choice-check {
    opacity: 1;
    stroke-dashoffset: 0;
  }
  [aria-pressed='true'] :is(.choice-label, .choice-marker) {
    transform: translateX(-6px);
  }
  @media (prefers-reduced-motion: no-preference) {
    .choice-label,
    .choice-marker {
      transition: transform 230ms var(--ease-brand);
    }
    .choice-check {
      transition:
        opacity 160ms ease,
        stroke-dashoffset 280ms var(--ease-brand);
    }
    .filter-choice:enabled:active .choice-label {
      scale: 0.97;
    }
  }
  @container list-controls (max-width: 510px) {
    .filter-choice {
      font-size: 12px;
      padding-inline: 12px;
    }
    .choice-check {
      right: 2px;
    }
  }
  @media (pointer: coarse) {
    .filter-choice,
    .filter-choice.compact {
      min-height: 40px;
      padding-block: 6px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .filter-choice {
      transition: none;
    }
  }
</style>
