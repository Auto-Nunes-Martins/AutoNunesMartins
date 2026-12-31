import { tick } from 'svelte';

// Capture the two palettes, not a transition on every element. This also
// covers gradients, borders and pseudo-elements without retiming hovers.
let current: ViewTransition | undefined;

export function switchTheme(toggle: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    toggle();
    return;
  }
  const root = document.documentElement;
  const listeners = new AbortController();
  root.setAttribute('data-theme-switch', '');
  const transition = document.startViewTransition(() => {
    toggle();
    return tick();
  });
  current = transition;
  const stop = () => transition.skipTransition();
  // Never cover a new gesture or a page scroll with the previous frame.
  for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown', 'scroll']) {
    window.addEventListener(event, stop, { passive: true, signal: listeners.signal });
  }
  const finish = () => {
    listeners.abort();
    if (current !== transition) return;
    current = undefined;
    root.removeAttribute('data-theme-switch');
  };
  void transition.finished.then(finish, finish);
}
