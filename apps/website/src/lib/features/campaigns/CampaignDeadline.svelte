<script lang="ts">
  let { deadline, parts, date }: {
    deadline: string;
    parts: { value: number; label: string }[];
    date: string;
  } = $props();
</script>

<div class="countdown">
  <span>{parts.length ? 'Termina em' : 'Até'}</span>
  <time datetime={deadline} title={`Até ${date} (Lisboa)`} aria-label={`Até ${date}, hora de Lisboa`}>
    {#if parts.length}
      {#each parts as part, index}
        <b class="countdown-unit">{String(part.value).padStart(2, '0')}<small>{['d', 'h', 'min', 's'][index]}</small></b>
      {/each}
    {:else}
      {date}
    {/if}
  </time>
</div>

<style>
  .countdown, time { display: flex; align-items: baseline; flex-wrap: wrap; }
  .countdown {
    justify-content: space-between;
    gap: 5px;
    color: var(--deal-ink);
    font: 480 clamp(12px,4cqi,14px)/1.2 var(--site-font);
    letter-spacing: -.018em;
  }
  .countdown > span, small { color: var(--deal-soft); }
  time {
    gap: clamp(5px,2.4cqi,12px);
    font: 560 clamp(15px,5.55cqi,21px)/1.12 var(--site-font);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.04em;
  }
  b { font-weight: inherit; }
  small {
    font-size: clamp(10px,3.55cqi,13px);
    font-weight: 450;
    margin-left: .13em;
    letter-spacing: -.012em;
  }
  @container (max-width: 283px) {
    :global([data-card='dupla']) .countdown { gap: 8px; }
    :global([data-card='dupla']) .countdown > span { max-width: calc(100% - 88px); }
    .countdown { flex-direction: column; }
  }
</style>
