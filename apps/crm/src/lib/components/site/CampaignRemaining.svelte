<script lang="ts">
  import { onMount } from 'svelte';
  import { Clock3 } from 'lucide-svelte';
  let {
    endsAt,
    proposed = false,
    saved = false,
    ended = false,
  }: { endsAt: string; proposed?: boolean; saved?: boolean; ended?: boolean } = $props();
  const format = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const end = $derived(Date.parse(endsAt));
  let now = $state<number>();
  const expired = $derived(ended || (now !== undefined && now >= end));
  const moment = $derived(Number.isFinite(end) ? format.format(end).replace(', ', ' às ') : '');
  onMount(() => {
    const update = () => {
      if (!document.hidden) now = Date.now();
    };
    update();
    document.addEventListener('visibilitychange', update);
    const interval = setInterval(update, 30000);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  });
</script>

{#if moment}
  <time datetime={endsAt} title="Hora de Lisboa" class:expired>
    <Clock3 size={15} aria-hidden="true" />
    <span
      >{proposed
        ? expired
          ? 'Terminaria a'
          : 'Fim previsto'
        : expired
          ? 'Terminou a'
          : saved
            ? 'Fim guardado'
            : 'Até'}
      {moment}</span
    >
  </time>
{/if}

<style>
  time {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--color-text-muted);
    font: 520 13px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  time :global(svg) {
    flex: none;
  }
  .expired {
    color: var(--color-warning);
  }
</style>
