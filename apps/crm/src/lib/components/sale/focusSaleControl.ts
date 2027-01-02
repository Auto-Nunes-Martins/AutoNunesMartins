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
  const record = target.closest('.sale-record');
  const ribbon = record?.querySelector<HTMLElement>('[data-sale-ribbon]');
  const clearance = ribbon ? ribbon.offsetHeight + (mobile ? 76 : 14) : mobile ? 80 : 106;
  const top = (viewport?.offsetTop ?? 0) + clearance;
  const bottom =
    (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - (mobile ? 88 : 22);
  // A retry button is meaningful only together with the reason above it.
  const bounds = (target.closest('.recovery') ?? target).getBoundingClientRect();
  const end = form ? form.getBoundingClientRect().top + form.scrollHeight : bounds.bottom;
  // The account and handover editors share a compact identity when the
  // photograph leaves the screen. Keep the two lines out of the crop zone.
  const align =
    mobile &&
    form?.matches('.ledger form,.delivery form') &&
    form.getBoundingClientRect().top > top &&
    end > bottom;
  const delta =
    align && form
      ? form.getBoundingClientRect().top - top
      : Math.min(bounds.top - top, Math.max(0, end - bottom));
  if (Math.abs(delta) > 1) {
    window.scrollBy({ top: delta, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
  }
}

// At the start of the transition the wrapper can still have zero height.
// Respect a different field or another section selected in the meantime.
export function settleSaleEditor(container: EventTarget | null) {
  if (!(container instanceof HTMLElement)) return;
  const form = container.querySelector('form');
  const first = form?.querySelector<HTMLElement>('input:not([type=hidden]),select');
  if (!form || !first || first !== document.activeElement || form.closest('[hidden],[inert]'))
    return;
  const viewport = window.visualViewport;
  if (viewport && innerHeight - viewport.height > 125) return;
  const rect = form.getBoundingClientRect();
  const top =
    (innerWidth < 768 ? 76 : 12) +
    (form.closest('.sale-record')?.querySelector<HTMLElement>('[data-sale-ribbon]')?.offsetHeight ??
      0);
  const bottom = innerHeight - (innerWidth < 768 ? 90 : 18);
  if (rect.bottom > bottom + 2 && rect.top > top + 2) {
    window.scrollBy({
      top: Math.min(rect.top - top, rect.bottom - bottom),
      behavior: prefersReducedMotion.current ? 'instant' : 'smooth',
    });
  }
}
