<script lang="ts">
  import { resolveLayout, type LayoutId } from './layouts';
  let { view, date }: { view: LayoutId; date: Date | number } = $props();
  const day = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
</script>

<div class="welcome" data-welcome={view}>
  <p>{day.format(date)}</p>
  <h1>{resolveLayout(view).name}</h1>
</div>

<style>
  .welcome {
    min-width: 0;
  }
  p {
    font: 580 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    margin-bottom: 4px;
  }
  p::first-letter {
    text-transform: uppercase;
  }
  h1 {
    font: 750 clamp(32px, 3cqi, 43px)/1.14 var(--font-display);
    letter-spacing: -0.02em;
    color: var(--color-text);
  }
  @container dashboard (width<700px) {
    p {
      font-size: 12px;
    }
    h1 {
      font-size: clamp(26px, 7cqi, 32px);
    }
  }
</style>
