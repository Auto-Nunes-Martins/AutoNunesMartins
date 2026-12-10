<script lang="ts">
  import { X } from 'lucide-svelte';
  import TaskCompletionButtonMark from './TaskCompletionButtonMark.svelte';

  let { status }: { status: 'preview' | 'pending' | 'confirmed' | 'failed' } = $props();
</script>

{#if status === 'failed'}
  <X size={22} aria-hidden="true" />
{:else}
  <TaskCompletionButtonMark size={22} pending={status === 'pending'} confirmed={status === 'confirmed'} />
{/if}
