import { cubicInOut, cubicOut, sineInOut } from 'svelte/easing';

/** Read the preference at interaction time so a system change takes effect immediately. */
export function reorderMotion() {
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { duration: reduced ? 0 : 320, easing: cubicOut };
}

export function disclosureMotion(duration = 400) {
  const motion = reorderMotion();
  return { easing: cubicInOut, duration: motion.duration ? duration : 0 };
}

let activeScroll: AbortController | undefined;

/** Track the changing panel bounds in the same frames as its disclosure transition. */
export function followDisclosure(
  start: HTMLElement,
  end: HTMLElement,
  inset: number | (() => number),
  timing: number | 'feedback' | 'sale-feedback' = disclosureMotion().duration,
) {
  activeScroll?.abort();
  const from = window.scrollY;
  const position = () => {
    const row = start.getBoundingClientRect();
    const extent = Math.max(row.height, end.getBoundingClientRect().bottom - row.top);
    const padding = typeof inset === 'function' ? inset() : inset;
    const viewport = timing === 'sale-feedback' ? window.visualViewport : null;
    const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
    const desiredTop = padding + Math.max(0, (bottom - padding - 16 - extent) / 2);
    const max = Math.max(0, (document.scrollingElement?.scrollHeight ?? innerHeight) - innerHeight);
    return Math.max(0, Math.min(max, window.scrollY + row.top - desiredTop));
  };
  const feedback = typeof timing !== 'number';
  const distance = feedback ? Math.abs(position() - from) : 0;
  // Give an uphill trip through a form more time than a nearby correction.
  const duration = feedback
    ? disclosureMotion(timing === 'sale-feedback'
        ? Math.min(1080, 440 + distance * .36)
        : Math.min(850, 390 + distance * .28)).duration
    : timing;
  const easing = feedback ? sineInOut : cubicInOut;
  if (feedback) window.dispatchEvent(new CustomEvent('crm:reveal', { detail: duration + 150 }));

  const controller = new AbortController();
  activeScroll = controller;
  const cancel = () => controller.abort();
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'popstate'])
    window.addEventListener(event, cancel, {
      once: true,
      passive: true,
      signal: controller.signal,
    });
  let beginning: number | undefined;
  let arrived = false;
  function frame(now: number) {
    if (controller.signal.aborted) return;
    if (!start.isConnected || !end.isConnected || start.closest('[inert]')) return cancel();
    beginning ??= now;
    const t = duration ? Math.min(1, (now - beginning) / duration) : 1;
    window.scrollTo({ top: from + (position() - from) * easing(t), behavior: 'instant' });
    if (t < 1) requestAnimationFrame(frame);
    else {
      arrived = true;
      cancel();
    }
  }
  return new Promise<boolean>((resolve) => {
    controller.signal.addEventListener('abort', () => resolve(arrived), { once: true });
    requestAnimationFrame(frame);
  });
}

export function revealFraming(button: HTMLElement) {
  const row = button.closest<HTMLElement>('[data-highlight-vehicle], [data-campaign-vehicle]');
  if (row) followDisclosure(row, row, 88);
}
