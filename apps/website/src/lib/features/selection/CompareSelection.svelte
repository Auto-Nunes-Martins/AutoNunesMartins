<script lang="ts">
  import { goto } from '$app/navigation';
  import { ArrowUpRight } from 'lucide-svelte';
  import { COMPARISON_LIMIT, useComparison } from '$lib/comparison';

  let { candidates }: { candidates: string[] } = $props();
  const comparison = useComparison();
  const { ids, ready } = comparison;
  const compatible = $derived(candidates.length >= 2 && candidates.length <= COMPARISON_LIMIT &&
    $ids.length < candidates.length && $ids.every((id) => candidates.includes(id)));

  function includeSelection() {
    if (comparison.addSelection(candidates)) void goto('/comparar');
  }
</script>

{#if $ready && compatible}
  <button type="button" onclick={includeSelection}>
    Comparar estas {candidates.length} viaturas <ArrowUpRight size={16} aria-hidden="true" />
  </button>
{:else if $ids.length}
  <a href="/comparar">Ver comparação ({$ids.length}) <ArrowUpRight size={16} aria-hidden="true" /></a>
{/if}

<style>
  button, a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0;
    color: var(--text);
    background: transparent;
    border: 0;
    font: 520 14px/1.45 var(--site-font);
    letter-spacing: -.018em;
    text-decoration: none;
    cursor: pointer;
  }
  :is(button, a) :global(svg) { color: var(--red); }
  :is(button, a):focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    :is(button, a):hover { color: var(--red); }
  }
</style>
