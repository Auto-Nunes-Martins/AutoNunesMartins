<script lang="ts">
  let { label, date, formattedDate }: { label: string; date: string; formattedDate: string } =
    $props();
</script>

{label} <time datetime={date}>{formattedDate}</time>.

<style>
  time {
    color: var(--color-text);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
