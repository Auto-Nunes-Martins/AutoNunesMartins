import { cubicInOut, cubicOut } from 'svelte/easing';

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
  inset: number,
  duration = disclosureMotion().duration,
) {
  activeScroll?.abort();
  const controller = new AbortController();
  activeScroll = controller;
  const cancel = () => controller.abort();
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
    window.addEventListener(event, cancel, {
      once: true,
      passive: true,
      signal: controller.signal,
    });
  const from = window.scrollY;
  let beginning: number | undefined;
  function frame(now: number) {
    if (controller.signal.aborted) return;
    if (!start.isConnected || !end.isConnected || start.closest('[inert]')) return cancel();
    beginning ??= now;
    const t = duration ? Math.min(1, (now - beginning) / duration) : 1;
    const row = start.getBoundingClientRect();
    const extent = Math.max(row.height, end.getBoundingClientRect().bottom - row.top);
    const desiredTop = inset + Math.max(0, (innerHeight - inset - 16 - extent) / 2);
    const target = window.scrollY + row.top - desiredTop;
    window.scrollTo({ top: from + (target - from) * cubicInOut(t), behavior: 'instant' });
    if (t < 1) requestAnimationFrame(frame);
    else cancel();
  }
  requestAnimationFrame(frame);
}

export function revealFraming(button: HTMLElement) {
  const row = button.closest<HTMLElement>('[data-highlight-vehicle], [data-campaign-vehicle]');
  if (row) followDisclosure(row, row, 88);
}
