<script lang="ts">
  import { onMount } from 'svelte';
  import { standTrust } from '../about/standTrust';
  import { counterValue, COUNTER_DURATION } from '../motion/counterTiming';
  let statsElement: HTMLElement;
  let progress = $state(1);
  let entered = $state(false);
  let animateEntrance = $state(false);
  const format = new Intl.NumberFormat('pt-PT', { useGrouping: false });
  const durationFactors = [1, 1.04, 1.08, 1.02];
  const longestDuration = 1.08;
  onMount(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let observer: IntersectionObserver | undefined;
    const finish = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      progress = 1;
      animateEntrance = false;
      entered = true;
    };
    if (!reduced.matches && typeof IntersectionObserver === 'function') {
      progress = 0;
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          animateEntrance = true;
          entered = true;
          const start = performance.now();
          const tick = (now: number) => {
            progress = Math.min(1, (now - start) / (COUNTER_DURATION * longestDuration));
            if (progress < 1) frame = requestAnimationFrame(tick);
          };
          frame = requestAnimationFrame(tick);
        },
        { threshold: 0.5 },
      );
      observer.observe(statsElement);
    } else finish();
    const change = () => {
      if (reduced.matches) finish();
    };
    reduced.addEventListener('change', change);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      reduced.removeEventListener('change', change);
    };
  });
</script>

<section
  class="site-stats"
  class:entered
  class:animateEntrance
  aria-label="Auto Nunes Martins em números"
  bind:this={statsElement}
>
  <div class="stats-grid">
    {#each standTrust.metrics as metric, index}
      <div class="stat">
        <div class="stat-value" aria-hidden="true">
          {#each format
            .format(counterValue(metric.value, Math.min(1, (progress * longestDuration) / (durationFactors[index] ?? 1))))
            .padStart(String(metric.value).length, ' ')
            .split('') as digit}<span class="stat-digit">{digit === ' ' ? '\u00a0' : digit}</span
            >{/each}<span class="stat-suffix">{metric.suffix}</span>
        </div>
        <p aria-hidden="true">{metric.label}</p>
        <span class="sr-only">{metric.value}{metric.suffix} {metric.label}</span>
      </div>
    {/each}
  </div>
</section>

<style>
  .stats-grid {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(25px, 2vw, 36px) 8%;
  }
  .stat { min-width: 0; text-align: left; }
  .stat-value {
    font-family: var(--site-font);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    white-space: nowrap;
    margin-inline-start: -.055em;
    font-size: clamp(33px, 3.1vw, 52px);
    font-weight: var(--site-heading-weight);
    letter-spacing: -.045em;
  }
  /* Correct the side bearings without changing the fixed slots used by the counter. */
  .stat:first-child .stat-value { margin-inline-start: -.115em; }
  .stat-digit {
    display: inline-block;
    width: 1ch;
    text-align: center;
  }
  .stat-suffix {
    font-size: .73em;
    font-weight: 500;
    margin-left: 0.055em;
  }
  .stat p {
    margin: 6px 0 0;
    color: color-mix(in srgb,var(--text) 78%,var(--bg));
    letter-spacing: -.013em;
    font: 450 clamp(13px, 1vw, 16px)/1.3 var(--site-font);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: no-preference) {
    /* The labels are already visible before hydration: start them where the
       entrance starts, so activating it never moves visible text backwards. */
    :global(html[data-site-stats-motion]) .site-stats:not(.entered) .stat {
      opacity: 0.35;
      translate: 0 12px;
    }
    /* Reserve the final geometry, but do not flash the final values before counting. */
    :global(html[data-site-stats-motion]) .site-stats:not(.entered) .stat-value {
      opacity: 0;
    }
    .entered.animateEntrance .stat {
      animation: settle-in 600ms cubic-bezier(0.2, 0.65, 0.3, 1) both;
    }
    @keyframes settle-in {
      from {
        opacity: 0.35;
        translate: 0 12px;
      }
      to {
        opacity: 1;
        translate: 0 0;
      }
    }
  }
  @media (max-width: 800px) {
    .stat p { text-wrap: balance; }
  }
  @media (max-width: 770px) {
    .stats-grid { max-width: 485px; margin: 0; gap: 20px 12px; }
    .stat-value { font-size: clamp(26px, 7vw, 34px); }
    .stat p { margin-top: 5px; font-size: clamp(12px, 3.36vw, 14px); }
  }
</style>
