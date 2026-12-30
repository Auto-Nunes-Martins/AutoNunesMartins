<script lang="ts">
  let { until }: { until: string } = $props();
  const validity = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
</script>

<p class="validity">
  Preço válido até <time datetime={until}>{validity.format(new Date(until))}</time>
</p>

<style>
  .validity {
    grid-column: 1 / -1;
    margin: 0;
    font: 450 13px/1.45 var(--site-font);
    color: #e2e2e4;
  }
</style>
