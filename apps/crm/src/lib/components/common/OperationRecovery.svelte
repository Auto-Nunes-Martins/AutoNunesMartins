<script lang="ts">
  import Button from './Button.svelte';
  import { onMount } from 'svelte';
  let { message, actionLabel = 'Verificar estado', pending = false, onrecover, href }: {
    message: string; actionLabel?: string; pending?: boolean; onrecover: () => void; href?: string;
  } = $props();
  let root: HTMLDivElement;
  onMount(() => root.querySelector('button')?.focus({ preventScroll: true }));
</script>

<div bind:this={root} class="operation-recovery status-surface" data-tone="warning">
  <p role="status" aria-live="polite">{message}</p>
  <Button variant="outline" loading={pending} disabled={pending} onclick={onrecover}>{actionLabel}</Button>
  {#if href}<a {href} target="_blank" rel="noopener noreferrer">Consultar ficha registada</a>{/if}
</div>

<style>
  .operation-recovery { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px; }
  p { flex: 1 1 260px; font-size: 13px; }
</style>
