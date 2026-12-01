<script module lang="ts">
  const timeZone = 'Europe/Lisbon';
  const formatter = new Intl.DateTimeFormat('pt-PT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  const isoDate = new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  });
</script>

<script lang="ts">
  let { date = new Date() }: { date?: Date } = $props();
</script>

<time class="page-date" datetime={isoDate.format(date)}>{formatter.format(date)}</time>

<style>
  .page-date {
    display: inline-block;
    color: var(--color-text-muted);
    font: 400 13px/1.5 var(--font-sans);
  }
  .page-date::first-letter {
    text-transform: uppercase;
  }
</style>
