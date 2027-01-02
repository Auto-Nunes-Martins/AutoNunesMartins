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

<div class="empty">
  <span class="symbol" aria-hidden="true"><Icon size={23} /></span>
  <div class="copy">
    <h3>{title}</h3>
    {#if description}<p>{description}</p>{/if}
  </div>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  .empty {
    display: grid;
    justify-items: center;
    gap: 14px;
    text-align: center;
    padding: clamp(24px, 6vh, 60px) clamp(10px, 4vw, 36px);
  }
  .symbol {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    color: var(--color-text-muted);
    background: color-mix(in srgb, var(--color-text) 6%, transparent);
    border-radius: 50%;
  }
  .copy {
    max-width: min(100%, 46ch);
    overflow-wrap: anywhere;
  }
  h3 {
    font: 695 clamp(18px, 2.1vw, 22px)/1.3 var(--font-display);
    letter-spacing: -0.02em;
    color: var(--color-text);
  }
  p {
    margin: 6px 0 0;
    font: 500 14px/1.53 var(--font-sans);
    color: var(--color-text-muted);
    text-wrap: pretty;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
</style>
