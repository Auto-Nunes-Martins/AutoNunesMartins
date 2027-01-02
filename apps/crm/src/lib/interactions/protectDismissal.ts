// A double tap on a dismissal must not activate a control just uncovered
// at the same point. Keep keyboard activation and other targets immediate.
export function protectDismissal(event: MouseEvent) {
  if (!event.detail || event.button !== 0) return;
  const { clientX, clientY } = event;
  const dialog = event.target instanceof Element ? event.target.closest('dialog') : null;
  const guard = new AbortController();
  const options = { signal: guard.signal, capture: true };
  const release = () => guard.abort();
  const inside = (next: MouseEvent) =>
    Math.hypot(next.clientX - clientX, next.clientY - clientY) <= 19;
  let repeat = false;
  function block(next: MouseEvent) {
    if (!repeat) return;
    next.preventDefault();
    next.stopImmediatePropagation();
  }
  window.addEventListener(
    'pointerdown',
    (next) => {
      // A failed action can leave the same dialog open for an immediate retry.
      if (dialog?.open && next.composedPath().includes(dialog)) return release();
      if (!next.isPrimary || next.button !== 0 || !inside(next)) return release();
      repeat = true;
      block(next);
    },
    options,
  );
  window.addEventListener('pointerup', block, options);
  window.addEventListener(
    'click',
    (next) => {
      if (!next.detail) return;
      block(next);
      release();
    },
    options,
  );
  window.addEventListener('keydown', release, options);
  window.addEventListener('wheel', release, options);
  const timeout = window.setTimeout(release, 360);
  guard.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
}
