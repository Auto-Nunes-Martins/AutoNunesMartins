<script lang="ts">
  import { formatDate } from '$lib/utils/format';

  let {
    label,
    date,
    formattedDate,
    nextOccurrenceDate,
  }: { label: string; date: string; formattedDate: string; nextOccurrenceDate?: string } = $props();
</script>

{#if nextOccurrenceDate}
  <div>Próxima ocorrência agendada para <time datetime={nextOccurrenceDate}>{formatDate(nextOccurrenceDate)}</time>.</div>
{/if}
{label} <time datetime={date}>{formattedDate}</time>.

<style>
  time {
    color: var(--color-text);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
