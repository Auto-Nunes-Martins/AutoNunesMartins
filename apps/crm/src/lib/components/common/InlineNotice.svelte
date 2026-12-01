<script lang="ts">
  import { CircleAlert, TriangleAlert } from 'lucide-svelte';
  import type { Snippet } from 'svelte';

  let {
    title,
    tone = 'danger',
    actions,
  }: {
    title: string;
    tone?: 'danger' | 'warning';
    actions?: Snippet;
  } = $props();
  const Icon = $derived(tone === 'danger' ? CircleAlert : TriangleAlert);
</script>

<div class="inline-notice status-surface" data-tone={tone}>
  <span class="symbol" aria-hidden="true"><Icon size={18} /></span>
  <div class="copy">
    <strong role={tone === 'danger' ? 'alert' : 'status'}>{title}</strong>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
</div>

<style>
  .inline-notice {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px;
    border-radius: var(--radius-card);
    color: var(--color-text);
  }
  .symbol {
    display: grid;
    place-items: center;
    flex: 0 0 32px;
    height: 32px;
    border-radius: var(--radius-btn);
    color: var(--status-accent);
    background: color-mix(in srgb, currentColor 11%, transparent);
  }
  .copy { min-width: 0; overflow-wrap: anywhere; }
  strong { display: block; font-size: 13px; font-weight: 650; line-height: 1.5; }
  .actions { margin-top: 10px; }
</style>
