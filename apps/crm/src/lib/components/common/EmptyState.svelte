<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconComponent } from '$lib/types/ui';

  interface Props {
    icon: IconComponent;
    title: string;
    description?: string;
    actions?: Snippet;
  }

  let { icon: Icon, title, description, actions }: Props = $props();
</script>

<div class="flex flex-col items-center text-center px-6 py-16">
  <div class="symbol mb-4" aria-hidden="true">
    <Icon class="h-6 w-6" />
  </div>
  <h3 class="font-display text-[26px] font-bold italic tracking-[-0.015em] mb-2">
    {title}
  </h3>
  {#if description}
    <p class="text-[14px] text-[var(--color-text-muted)] max-w-[460px] mb-6">
      {description}
    </p>
  {/if}
  {#if actions}
    <div class="flex items-center gap-2">{@render actions()}</div>
  {/if}
</div>

<style>
  .symbol {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border: 1px solid color-mix(in srgb, var(--color-red) 22%, var(--color-border));
    border-radius: var(--radius-card);
    color: var(--color-red-soft);
    background: color-mix(in srgb, var(--color-red) 8%, var(--color-bg-elevated));
  }
</style>
