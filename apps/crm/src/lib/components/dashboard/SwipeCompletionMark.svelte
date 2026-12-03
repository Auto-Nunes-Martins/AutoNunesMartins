<script lang="ts">
  import { quadOut } from 'svelte/easing';

  type Point = readonly [number, number];
  type Strokes = readonly [Point[], Point[]];

  let { status, reducedMotion }: {
    status: 'pending' | 'confirmed' | 'failed';
    reducedMotion: boolean;
  } = $props();

  const segments = 12;

  function line(from: Point, to: Point): Point[] {
    return Array.from({ length: segments + 1 }, (_, index) => {
      const progress = index / segments;
      return [
        from[0] + (to[0] - from[0]) * progress,
        from[1] + (to[1] - from[1]) * progress,
      ];
    });
  }

  function arc(start: number, sweep: number): Point[] {
    return Array.from({ length: segments + 1 }, (_, index) => {
      const angle = start + sweep * index / segments;
      return [12 + 8.5 * Math.cos(angle), 12 + 8.5 * Math.sin(angle)];
    });
  }

  function loadingStrokes(angle: number): Strokes {
    const join = angle + Math.PI * 0.47;
    return [arc(angle, join - angle), arc(join, Math.PI * 0.86)];
  }

  const check: Strokes = [line([5, 12], [9, 16]), line([9, 16], [19, 6])];
  const cross: Strokes = [line([6, 6], [18, 18]), line([18, 6], [6, 18])];
  let current = loadingStrokes(-Math.PI / 2);
  let strokes = $state.raw(current);

  function display(next: Strokes) {
    current = next;
    strokes = next;
  }

  $effect(() => {
    const target = status === 'confirmed' ? check : status === 'failed' ? cross : null;
    if (reducedMotion) {
      display(target ?? loadingStrokes(-Math.PI / 2));
      return;
    }

    // Both outcomes start from the arc exactly where it was when the save finished.
    const start = current;
    const startedAt = performance.now();
    let frame = requestAnimationFrame(update);

    function update(time: number) {
      const elapsed = Math.max(0, time - startedAt);
      if (!target) {
        display(loadingStrokes(elapsed / 960 * 2 * Math.PI - Math.PI / 2));
      } else {
        const progress = quadOut(Math.min(1, elapsed / 280));
        const morphStroke = (points: Point[], destination: Point[]): Point[] =>
          points.map(([x, y], index) => {
            const [nextX, nextY] = destination[index]!;
            return [x + (nextX - x) * progress, y + (nextY - y) * progress];
          });
        display([morphStroke(start[0], target[0]), morphStroke(start[1], target[1])]);
        if (progress === 1) return;
      }
      frame = requestAnimationFrame(update);
    }

    return () => cancelAnimationFrame(frame);
  });
</script>

<svg
  class="swipe-completion-mark"
  width="22"
  height="22"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2.1"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <polyline points={strokes[0].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')} />
  <polyline points={strokes[1].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')} />
</svg>
