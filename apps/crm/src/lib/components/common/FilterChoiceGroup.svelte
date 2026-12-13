<script lang="ts">
  import type { Snippet } from 'svelte';
  let { label, children }: { label: string; children?: Snippet } = $props();
</script>

<div class="filter-choice-group" role="group" aria-label={label}>
  <span class="choice-category">{label}</span>
  <div class="choices">{@render children?.()}</div>
</div>

<style>
  .filter-choice-group {
    display: grid;
    grid-template-columns: 102px minmax(0, 1fr);
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }
  .choice-category { font: 550 13px/1.45 var(--font-sans); color: var(--color-text-muted); }
  .choices { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  @container list-controls (max-width: 760px) {
    .filter-choice-group { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  }
</style>
