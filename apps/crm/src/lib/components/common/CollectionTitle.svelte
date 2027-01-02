<script lang="ts">
  import type { Snippet } from 'svelte';
  let {
    title,
    children,
    hidden = false,
    compact = false,
  }: {
    title: string;
    children?: Snippet;
    hidden?: boolean;
    compact?: boolean;
  } = $props();
</script>

<h1 class="collection-title" class:compact class:sr-only={hidden}>
  {title}{#if children}<span class="amount" aria-live="polite">{@render children()}</span>{/if}
</h1>

<style>
  .collection-title {
    min-width: max-content;
    max-width: 100%;
    margin: 0;
    font: 745 clamp(34px, 3vw, 42px)/1.14 var(--font-display);
    letter-spacing: -0.03em;
    color: var(--color-text);
  }
  .collection-title:not(.sr-only) {
    display: flex;
    align-items: baseline;
    gap: 0.31em;
  }
  .amount {
    font: 550 0.59em/1.1 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
    letter-spacing: 0;
  }
  .amount:empty {
    display: none;
  }
  .collection-title.sr-only {
    min-width: 0;
  }
  .collection-title.compact {
    font-size: clamp(25px, 2.4vw, 32px);
  }
  @media (max-width: 767px) {
    .collection-title,
    .collection-title.compact {
      font-size: clamp(25px, 7.44vw, 31px);
      letter-spacing: -0.026em;
    }
  }
  @media (max-width: 355px) {
    .collection-title,
    .collection-title.compact {
      font-size: 24px;
      gap: 6px;
    }
  }
</style>
