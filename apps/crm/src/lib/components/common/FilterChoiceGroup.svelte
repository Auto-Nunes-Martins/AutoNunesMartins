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
    align-items: center;
    min-width: 0;
  }
  .choice-category {
    font: 550 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    align-items: center;
    padding: 4px;
    background: var(--color-control, var(--color-bg-0));
    border-radius: 8px;
    width: fit-content;
    max-width: 100%;
    box-shadow: inset 0 0 0 1px var(--color-border);
  }
  @container list-controls (max-width: 950px) {
    .choices {
      width: 100%;
    }
    .choices :global(button.filter-choice) {
      flex: 1 0 auto;
      min-width: 28%;
    }
  }
  @container list-controls (max-width: 760px) {
    .filter-choice-group {
      grid-template-columns: minmax(0, 1fr);
      gap: 6px;
    }
  }
</style>
