<script lang="ts">
  let { title = 'Resultados', label, updating }: {
    title?: string;
    label?: string;
    updating: boolean;
  } = $props();
</script>

<header class="results-heading">
  <h2>{title}</h2>
  <span class="list-count" class:empty={!label && !updating} role="status" aria-live="polite" aria-atomic="true">
    <span class="count-slot" aria-hidden="true">
      <span class:hidden-text={updating}>{label}</span>
      <span class:hidden-text={!updating}>{label ? 'A atualizar…' : 'A carregar…'}</span>
    </span>
    <span class="sr-only">{updating ? (label ? 'A atualizar os resultados.' : 'A carregar os resultados.') : label}</span>
  </span>
</header>

<style>
  .results-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    min-height: 42px;
    padding: 8px 14px;
    border-block-end: 1px solid var(--color-border);
  }
  h2 {
    color: var(--color-text);
    font: 600 13px/1.4 var(--font-sans);
  }
  .list-count {
    padding-inline-start: 12px;
    border-inline-start: 1px solid var(--color-border);
  }
  .list-count.empty {
    border-color: transparent;
  }
  .count-slot {
    display: inline-grid;
    vertical-align: middle;
    color: var(--color-text-muted);
    font: 500 12px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .count-slot > span { grid-area: 1 / 1; }
  .hidden-text { visibility: hidden; }
</style>
