/** Only a page change, never a new search, sort or filter. */
export function pageChange(from: URL, to: URL) {
  if (from.pathname !== to.pathname || to.hash) return;
  const filters = (url: URL) => {
    const params = new URLSearchParams(url.search);
    params.delete('page');
    return params.toString();
  };
  const current = Number(from.searchParams.get('page') || 1);
  const next = Number(to.searchParams.get('page') || 1);
  if (current === next || filters(from) !== filters(to)) return;
  return { next };
}

/** Land the document and its new rows together, then animate a short visual
 * ascent on a single layer. No scroll listeners or layout reads per frame. */
export function inventoryArrival(
  frame: HTMLElement,
  targets = { rows: '.inventory-list', focus: '.inventory .row-link, .list-load-error button' },
) {
  const events = new AbortController();
  const keyboard = !!document.activeElement?.matches('.pagination :focus-visible');
  let interrupted = false;
  let motion: Animation | undefined;
  let list: HTMLElement | null = null;
  const enableHover = () => list?.removeAttribute('data-pointer-still');
  function cancel() {
    interrupted = true;
    events.abort();
    enableHover();
    motion?.cancel();
  }
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(type, cancel, { signal: events.signal, passive: true, capture: true });
  }
  async function arrive(commit: () => Promise<boolean>) {
    const distance = Math.min(window.scrollY, Math.round(innerHeight * 0.15), 132);
    if (!(await commit()) || interrupted) {
      events.abort();
      return;
    }
    list = frame.querySelector(targets.rows);
    if (list && matchMedia('(hover: hover)').matches) {
      // Rows can cross a stationary cursor when the footer leaves the viewport.
      list.setAttribute('data-pointer-still', '');
      window.addEventListener('pointermove', enableHover, { once: true, signal: events.signal });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (distance && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Move the scrolling content and its heading together, leaving fixed
      // navigation alone. The same motion works even when the last page fits.
      const content = frame.closest('main')?.parentElement ?? frame;
      motion = content.animate(
        [{ transform: 'translateY(-' + distance + 'px)' }, { transform: 'translateY(0)' }],
        { duration: 245, easing: 'cubic-bezier(.2,.7,.24,1)' },
      );
    }
    if (
      keyboard &&
      (document.activeElement === document.body || document.activeElement?.closest('.pagination'))
    ) {
      frame.querySelector<HTMLElement>(targets.focus)?.focus({ preventScroll: true });
    }
  }
  return { arrive, cancel };
}
