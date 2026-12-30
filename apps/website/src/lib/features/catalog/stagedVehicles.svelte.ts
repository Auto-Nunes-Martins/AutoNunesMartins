import { tick, untrack } from 'svelte';

// Capture the space the old results occupied, never hold back the new data.
// Svelte commits the keyed list in the same update as the selected filters.
export function stagedVehicles(
  read: () => readonly { id: string | number }[],
  element: () => HTMLElement | undefined,
) {
  let previous: (string | number)[] = [];
  let fade: Animation | undefined;
  let resize: Animation | undefined;
  let version = 0;

  $effect.pre(() => {
    const ids = read().map(car => car.id);
    const same = ids.length === previous.length && ids.every((id, i) => previous[i] === id);
    previous = ids;
    const grid = untrack(element);
    const frame = grid?.parentElement;
    if (!grid || !frame || same) return;

    const run = ++version;
    const before = frame.getBoundingClientRect();
    const motion = before.width > 0 && before.bottom > 0 && before.top < innerHeight &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    fade?.cancel();
    resize?.cancel();
    void tick().then(() => {
      if (run !== version || !grid.isConnected) return;
      if (grid.id === 'news-cards') grid.scrollLeft = 0;
      if (!motion) return;
      const after = frame.getBoundingClientRect();
      if (Math.abs(after.height - before.height) > 1) {
        resize = frame.animate(
          [{ height: before.height + 'px', overflow: 'clip' }, { height: after.height + 'px', overflow: 'clip' }],
          { duration: 360, easing: 'cubic-bezier(.24,.68,.28,1)' },
        );
      }
      fade = grid.animate([{ opacity: .46 }, { opacity: 1 }], {
        duration: 310, easing: 'cubic-bezier(.2,.55,.3,1)',
      });
    });
  });
}
