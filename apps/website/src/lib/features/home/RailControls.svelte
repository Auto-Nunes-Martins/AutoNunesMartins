<script lang="ts">
  import { ArrowLeft, ArrowRight } from 'lucide-svelte';

  let { track, label }: { track: HTMLElement | undefined; label: string } = $props();
  let start = $state(true);
  let end = $state(true);

  $effect(() => {
    const row = track;
    if (!row) return;
    function measure() {
      if (!row) return;
      start = row.scrollLeft <= 0;
      end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
    }
    const size = new ResizeObserver(measure);
    size.observe(row);
    const changes = new MutationObserver(measure);
    changes.observe(row, { childList: true });
    row.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      size.disconnect();
      changes.disconnect();
      row.removeEventListener('scroll', measure);
    };
  });

  function advance(direction: -1 | 1) {
    // A scroll event may arrive a frame after the next key press.
    // Always use the current geometry, even when aria-disabled is catching up.
    if (!track) return;
    const [first, second] = track.children;
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    if (step <= 0) return;
    const style = getComputedStyle(track);
    const width = track.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const visible = Math.max(1, Math.floor((width + parseFloat(style.columnGap) + 1) / step));
    const offset = Math.round(track.scrollLeft / step) + direction * visible;
    const left = Math.max(0, Math.min(offset * step, track.scrollWidth - track.clientWidth));
    if (left > 0) start = false;
    if (left < track.scrollWidth - track.clientWidth) end = false;
    track.scrollTo({
      left,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
</script>

{#if track && !(start && end)}
  <div role="group" aria-label={label}>
    <button type="button" aria-label={label + ' anteriores'} aria-disabled={start}
      aria-controls={track.id} onclick={() => advance(-1)}>
      <ArrowLeft size={20} aria-hidden="true" />
    </button>
    <button type="button" aria-label={label + ' seguintes'} aria-disabled={end}
      aria-controls={track.id} onclick={() => advance(1)}>
      <ArrowRight size={20} aria-hidden="true" />
    </button>
  </div>
{/if}

<style>
  div { display: flex; flex: none; gap: 6px; }
  button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 6px;
    background: transparent;
    border: 1px solid var(--line);
    color: var(--text);
    padding: 0;
    cursor: pointer;
  }
  button[aria-disabled='true'] { opacity: .38; cursor: default; }
  button:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }
  @media (hover: hover) {
    button[aria-disabled='false']:hover { background: var(--text); color: var(--bg); }
  }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 180ms ease, background-color 180ms ease, opacity 180ms ease; }
  }
  @media (max-width: 430px) {
    div { gap: 0; margin-right: -6px; }
    button { border: 0; }
  }
</style>
