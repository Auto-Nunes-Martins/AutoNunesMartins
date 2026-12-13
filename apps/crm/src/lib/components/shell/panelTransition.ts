import { cubicOut } from 'svelte/easing';

const panelDuration = 195;
// CSS equivalent of cubicOut(t) = 1 - (1 - t)^3.
export const panelTiming = panelDuration + 'ms cubic-bezier(0.333333, 1, 0.666667, 1)';

export function panelTransition(_node: Element, { fromBottom = false } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offset = fromBottom ? 8 : -8;
  return {
    duration: reduced ? 0 : panelDuration,
    easing: cubicOut,
    css: (t: number, u: number) => `opacity: ${t}; transform: translateY(${offset * u}px);`,
  };
}

// Both topbar panels settle into the same gap. Keep type at its native size.
export function topbarTransition(_node: Element, { reveal = false } = {}) {
  return {
    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220,
    easing: cubicOut,
    // Reveal from the input down. Extend the mask past the shadow as it settles.
    css: (t: number, u: number) =>
      `opacity: ${t}; transform: translateY(${-6 * u}px);` +
      (reveal ? `clip-path: inset(-80px -80px calc(${75 * u}% - ${80 * t ** 5}px) round 10px);` : ''),
  };
}
