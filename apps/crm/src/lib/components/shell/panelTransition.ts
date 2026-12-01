import { cubicOut } from 'svelte/easing';

const panelDuration = 195;
// CSS equivalent of cubicOut(t) = 1 - (1 - t)^3.
export const panelTiming = panelDuration + 'ms cubic-bezier(0.333333, 1, 0.666667, 1)';

export function panelTransition(_node: Element, { fromBottom = false, compact = false } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offset = (compact ? 4 : 8) * (fromBottom ? 1 : -1);
  return {
    duration: reduced ? 0 : compact ? 145 : panelDuration,
    easing: cubicOut,
    css: (t: number, u: number) => `opacity: ${t}; transform: translateY(${offset * u}px);`,
  };
}
