<script lang="ts">
  import { CarFront } from 'lucide-svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { DashboardHighlight } from '$lib/server/dashboard';

  let {
    highlights,
    active,
    images,
    failures,
    onPick,
  }: {
    highlights: DashboardHighlight[];
    active: number;
    images: Record<string, string>;
    failures: Record<string, boolean>;
    onPick: (i: number) => void;
  } = $props();
  let list = $state<HTMLDivElement>()!;
  const price = (v: string | null) =>
    v == null ? 'Sob consulta' : formatEUR(v).replace(/,00(?=\s)/, '');
  const behavior = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  function reveal(index: number) {
    const b = list.children[index] as HTMLElement | undefined;
    if (!b) return;
    const left = b.offsetLeft,
      right = left + b.offsetWidth,
      top = b.offsetTop,
      bottom = top + b.offsetHeight;
    list.scrollTo({
      left: left < list.scrollLeft ? left : Math.max(list.scrollLeft, right - list.clientWidth),
      top: top < list.scrollTop ? top : Math.max(list.scrollTop, bottom - list.clientHeight),
      behavior: behavior(),
    });
  }
  $effect(() => {
    const index = active;
    const observer = new ResizeObserver(() => reveal(index));
    observer.observe(list);
    return () => observer.disconnect();
  });
  function browse(e: KeyboardEvent, i: number) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const target = (
      {
        ArrowRight: i + 1,
        ArrowDown: i + 1,
        ArrowLeft: i - 1,
        ArrowUp: i - 1,
        Home: 0,
        End: highlights.length - 1,
      } as Record<string, number>
    )[e.key];
    if (target == null) return;
    e.preventDefault();
    const next = (target + highlights.length) % highlights.length;
    onPick(next);
    list.querySelectorAll('button')[next]?.focus({ preventScroll: true });
  }
</script>

<section class="lineup" aria-label="Destaques do site">
  <div
    class="rail"
    class:pair={highlights.length === 2}
    role="group"
    aria-label="Escolher viatura"
    bind:this={list}
  >
    {#each highlights as entry, i (entry.id)}
      {@const car = entry.vehicle}
      <button
        aria-pressed={i === active}
        aria-label={'Mostrar ' + car.brand + ' ' + car.model}
        title={car.brand + ' ' + car.model}
        tabindex={i === active ? 0 : -1}
        onclick={() => onPick(i)}
        onkeydown={(e) => browse(e, i)}
      >
        <span class="rank">{String(i + 1).padStart(2, '0')}</span>
        <span class="thumbnail" style:--asset={failures[entry.id] ? undefined : images[entry.id]}>
          {#if failures[entry.id] || !images[entry.id]}<CarFront
              size={20}
              aria-hidden="true"
            />{/if}
        </span>
        <span class="info"
          ><strong>{car.brand} <em>{car.model}</em></strong>
          <small>{car.year} · {price(car.price)}</small>
        </span>
      </button>
    {/each}
  </div>
</section>

<style>
  .lineup {
    min-width: 0;
    border-radius: 0 0 19px 19px;
    overflow: clip;
    background: var(--color-bg-1);
    display: flex;
    flex-direction: column;
    container: lineup / inline-size;
  }
  .rail button,
  .thumbnail {
    display: flex;
    align-items: center;
  }
  button {
    box-shadow: none;
    background: none;
    border: 0;
    border-radius: 0;
    text-align: left;
  }
  button:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: -3px;
  }
  .rail {
    position: relative;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(min(240px, 82%), 1fr);
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: thin;
  }
  .rail button {
    gap: clamp(12px, 1.3cqi, 26px);
    padding: clamp(14px, 1.5cqi, 24px) clamp(12px, 1.65cqi, 28px);
    position: relative;
    scroll-snap-align: start;
    min-width: 0;
    color: var(--color-text-muted);
  }
  .lineup .rail button + button {
    border-left: 1px solid var(--dash-line);
  }
  .rank {
    font: 500 13px/1 var(--font-numeric);
  }
  .thumbnail {
    width: clamp(74px, 7cqi, 112px);
    aspect-ratio: 1.55;
    border-radius: 10px;
    flex-shrink: 0;
    justify-content: center;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    background: var(--color-bg-2);
  }
  .thumbnail::before {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--asset) center/cover;
    z-index: -1;
    opacity: 0.72;
  }
  .info {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .info strong,
  .info small {
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
  }
  .info strong {
    font: 600 clamp(14px, 1.12cqi, 19px)/1.25 var(--font-sans);
    letter-spacing: -0.01em;
  }
  em {
    font-style: normal;
  }
  .info small {
    color: var(--color-text-muted);
    font: 440 clamp(12px, 0.9cqi, 14px)/1.35 var(--font-sans);
  }
  .rail button::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    background: var(--color-red-soft);
    height: 2px;
    scale: 0 1;
    transform-origin: left;
  }
  .rail button:is(:hover, :focus-visible, [aria-pressed='true']) {
    color: var(--color-text);
    background: color-mix(in srgb, var(--color-text) 4%, transparent);
  }
  .rail button[aria-pressed='true']::after {
    scale: 1;
  }
  .rail button:is(:hover, :focus-visible, [aria-pressed='true']) .thumbnail::before {
    opacity: 1;
  }
  .rail button[aria-pressed='true'] .rank {
    color: var(--color-red-soft);
  }
  @container lineup (width < 440px) {
    .rank {
      display: none;
    }
    .rail {
      grid-auto-columns: minmax(min(218px, 74%), 1fr);
    }
    .info strong {
      font-size: 14px;
    }
    .thumbnail {
      width: 64px;
    }
  }
  @container lineup (width < 340px) {
    .rank {
      display: none;
    }
    .rail button {
      padding: 11px 6px;
      gap: 9px;
    }
    .thumbnail {
      width: 53px;
    }
  }
  @container lineup (width < 490px) {
    .rail.pair {
      grid-auto-columns: minmax(0, 1fr);
    }
    .rail.pair button {
      padding: 10px;
      gap: 9px;
    }
    .rail.pair .rank,
    .rail.pair small {
      display: none;
    }
    .rail.pair .info strong {
      display: block;
      font: 690 13px/1.35 var(--font-sans);
    }
    .rail.pair em {
      display: block;
      font: 520 12px/1.4 var(--font-sans);
      text-overflow: ellipsis;
      overflow: hidden;
    }
    .rail.pair .thumbnail {
      width: 37%;
      aspect-ratio: 1.35;
    }
  }
  @container lineup (width < 333px) {
    .rail.pair button {
      padding-inline: 7px;
      gap: 7px;
    }
    .rail.pair .thumbnail {
      width: 36%;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .rail button,
    .thumbnail::before {
      transition:
        background-color 0.3s,
        color 0.3s,
        opacity 0.38s;
    }
    .rail button::after {
      transition: scale 440ms var(--ease-brand);
    }
  }
</style>
