import { prefersReducedMotion } from 'svelte/motion';

/**
 * The editor can open next to the bottom bar. Its children have their final
 * size even while the wrapper slides in. Scroll just enough to expose the
 * form, keeping the first control in view if it is taller than the viewport.
 */
export function focusSaleControl(target?: HTMLElement | null, form?: HTMLElement | null) {
  // A save can finish after the operator has moved to another sale section.
  if (!target?.isConnected || target.closest('[hidden], [inert]')) return;
  target.focus({ preventScroll: true });
  const viewport = window.visualViewport;
  const mobile = window.innerWidth < 768;
  // Scrolling back to the trigger reveals the fixed mobile header again.
  const top = (viewport?.offsetTop ?? 0) + (mobile ? 80 : 106);
  const bottom =
    (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - (mobile ? 88 : 22);
  const bounds = target.getBoundingClientRect();
  const end = form ? form.getBoundingClientRect().top + form.scrollHeight : bounds.bottom;
  const delta = Math.min(bounds.top - top, Math.max(0, end - bottom));
  if (Math.abs(delta) > 1) {
    window.scrollBy({ top: delta, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
  }
}
