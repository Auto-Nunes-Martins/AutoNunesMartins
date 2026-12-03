<script lang="ts">
  import { ChevronRight } from 'lucide-svelte';
  import Button from '$lib/components/common/Button.svelte';

  let { href, label, summary }: { href: string; label: string; summary?: string } = $props();
</script>

<footer class="panel-footer">
  {#if summary}<span>{summary}</span>{/if}
  <Button {href} variant="ghost" size="sm" class="ms-auto">
    {label}
    <ChevronRight size={14} aria-hidden="true" />
  </Button>
</footer>

<style>
  .panel-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    min-height: 56px;
    padding: 5px 12px 5px 16px;
    border-top: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font: 500 12px/1.5 var(--font-sans);
  }
</style>
