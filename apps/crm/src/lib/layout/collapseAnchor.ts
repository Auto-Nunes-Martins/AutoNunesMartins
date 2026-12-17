import { onDestroy } from 'svelte';

/** Keep a disclosure below a long section in reach as the section shrinks. */
export function createCollapseAnchor() {
  let stop: (() => void) | undefined;
  onDestroy(() => stop?.());

  return (button: HTMLButtonElement, region: HTMLElement, closing: boolean) => {
    stop?.();
    if (!closing) return;

    // WebKit does not focus a button tapped on a touch screen. ResizeObserver
    // also runs when motion is reduced and no transition events are fired.
    button.focus({ preventScroll: true });
    const limit = Math.min(button.getBoundingClientRect().top, window.innerHeight * 0.4, 288);
    const observer = new ResizeObserver(() => {
      if (!button.isConnected || document.activeElement !== button) return;
      const delta = button.getBoundingClientRect().top - limit;
      if (delta < -0.5) window.scrollBy({ top: delta, behavior: 'instant' });
    });
    function release() {
      observer.disconnect();
      button.removeEventListener('blur', release);
      stop = undefined;
    }
    stop = release;
    button.addEventListener('blur', release, { once: true });
    observer.observe(region);
  };
}
