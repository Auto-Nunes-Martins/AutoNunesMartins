<script lang="ts">
  let { label, updating }: { label: string; updating: boolean } = $props();
</script>

<span class="list-count" role="status" aria-live="polite" aria-atomic="true"
  title={updating ? 'A atualizar os resultados. A lista anterior mantém-se visível até à resposta.' : undefined}>
  <span class="count-slot" aria-hidden="true">
    <span class:hidden-text={updating}>{label}</span>
    <span class:hidden-text={!updating}>A atualizar…</span>
  </span>
  <span class="sr-only">{updating ? 'A atualizar os resultados. A lista anterior mantém-se visível até à resposta.' : label}</span>
</span>

<style>
  .count-slot { display: inline-grid; vertical-align: middle; font-variant-numeric: tabular-nums; }
  .count-slot > span { grid-area: 1 / 1; }
  .hidden-text { visibility: hidden; }
</style>
