import { cubicOut } from 'svelte/easing';

export const panelDuration = 220;
// CSS equivalent of cubicOut(t) = 1 - (1 - t)^3.
export const panelTiming = panelDuration + 'ms cubic-bezier(0.333333, 1, 0.666667, 1)';

export function panelTransition(_node: Element, { fromBottom = false } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(max-width: 767px)').matches;
  const offset = (mobile ? 10 : 6) * (fromBottom ? 1 : -1);
  const scale = mobile ? 0.012 : 0.025;
  return {
    duration: reduced ? 0 : panelDuration,
    easing: cubicOut,
    css: (t: number, u: number) =>
      `opacity: ${t}; transform: translateY(${offset * u}px) scale(${1 - scale * u});`,
  };
}
