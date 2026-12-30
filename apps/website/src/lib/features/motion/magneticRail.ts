import { prefersReducedMotion } from 'svelte/motion';

type Position = {
  progress: number;
  steps: number;
  previous: boolean;
  next: boolean;
};

/** Shared card stops for pointer, touch, wheel and keyboard interaction. */
export function magneticRail(
  track: HTMLElement,
  report: (position: Position) => void,
  resistance: 'normal' | 'firm' = 'normal',
) {
  let drag: { pointer: number; x: number; y: number; start: number; stops: number[] } | undefined;
  let settle: ReturnType<typeof setTimeout>;
  let requested: number | undefined;
  let steps = 0;
  const life = new AbortController();
  const options = { signal: life.signal };

  function stopsFor() {
    const limit = track.scrollWidth - track.clientWidth;
    const first = track.firstElementChild?.getBoundingClientRect().left ?? 0;
    return Array.from(track.children, card =>
      Math.min(limit, Math.round(card.getBoundingClientRect().left - first)));
  }

  function magneticPosition(position: number, distance: number, stops: number[]) {
    if (prefersReducedMotion.current) return position;
    for (let i = 1; i < stops.length; i++) {
      const start = stops[i - 1]!;
      const end = stops[i]!;
      if (position <= start || position >= end) continue;
      const span = end - start;
      const t = (position - start) / span;
      if (resistance === 'firm') {
        // A symmetric curve keeps the midpoint fixed and slows the rail near either stop.
        // Limit the pull to part of the actual drag when catching a moving card.
        const eased = t * t * t * (10 + t * (6 * t - 15));
        const pull = .8 * span * (eased - t);
        const limit = .64 * Math.abs(distance);
        return position + Math.max(-limit, Math.min(limit, pull));
      }
      // A soft pull towards both ends keeps the midpoint exact. Ease in the
      // pull so grabbing a moving rail doesn't jump under the pointer.
      const strength = .82 * Math.min(1, Math.abs(distance) / (.30 * span));
      return position + span * strength * t * (1 - t) * (2 * t - 1);
    }
    return position;
  }

  // Match each press to a full stop, even if a previous press is still
  // animating. Dragging, tabbing or using the wheel takes control back.
  function browse(direction: -1 | 1) {
    if (drag) return;
    const stops = stopsFor();
    if (direction === -1) stops.reverse();
    const from = requested ?? track.scrollLeft;
    const left = stops.find(stop => direction * (stop - from) > 1);
    if (left === undefined) return;
    requested = left;
    track.scrollTo({ left, behavior: prefersReducedMotion.current ? 'instant' : 'smooth' });
    measure();
  }

  function snap(focus?: Element) {
    if (drag || !track.clientWidth) return;
    const current = track.scrollLeft;
    const bounds = track.getBoundingClientRect();
    const focused = focus?.getBoundingClientRect();
    // The final stop can be less than a full card away. Compare real distances
    // to the clamped stops, even when reversing a transition halfway through.
    let target: number | undefined;
    for (const stop of stopsFor()) {
      const delta = stop - current;
      // Tab and Shift+Tab need the nearest stop that fully reveals the focused card.
      if (focused && (focused.left - delta < bounds.left - 1 || focused.right - delta > bounds.right + 1)) continue;
      if (target === undefined || Math.abs(delta) < Math.abs(target - current)) target = stop;
    }
    if (target === undefined || Math.abs(current - target) < 1) return;
    track.scrollTo({ left: target, behavior: focus || prefersReducedMotion.current ? 'instant' : 'smooth' });
  }

  function begin(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || track.scrollWidth <= track.clientWidth) return;
    requested = undefined;
    clearTimeout(settle);
    const start = track.scrollLeft;
    track.scrollTo({ left: start, behavior: 'instant' });
    const stops = stopsFor();
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, start, stops };
    measure();
  }

  function move(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!(event.buttons & 1)) return finish(event);
    const distance = drag.x - event.clientX;
    if (!track.classList.contains('dragging')) {
      if (Math.abs(distance) < 6) return;
      if (event.pointerType !== 'mouse' && Math.abs(event.clientY - drag.y) > Math.abs(distance)) {
        return finish(event);
      }
      // Only capture horizontal drags so taps still reach links and buttons.
      track.setPointerCapture(event.pointerId);
      track.classList.add('dragging');
    }
    track.scrollLeft = magneticPosition(drag.start + distance, distance, drag.stops);
  }

  function finish(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    track.classList.remove('dragging');
    snap();
  }

  function measure() {
    const range = track.scrollWidth - track.clientWidth;
    const progress = range ? Math.max(0, Math.min(1, track.scrollLeft / range)) : 0;
    const offset = requested ?? track.scrollLeft;
    report({
      progress,
      steps,
      previous: offset > 1,
      next: offset < range - 1,
    });
    clearTimeout(settle);
    if (!drag) settle = setTimeout(() => {
      requested = undefined;
      snap();
    }, 140);
  }

  const observer = new ResizeObserver(() => {
    steps = Math.max(0, new Set(stopsFor()).size - 1);
    requested = undefined;
    measure();
  });
  observer.observe(track);
  for (const card of track.children) observer.observe(card);
  track.addEventListener('scroll', measure, { ...options, passive: true });
  track.addEventListener('wheel', () => { requested = undefined; }, { ...options, passive: true });
  track.addEventListener('pointerdown', begin, options);
  track.addEventListener('pointermove', move, options);
  track.addEventListener('pointerup', finish, options);
  track.addEventListener('pointercancel', finish, options);
  track.addEventListener('pointerleave', event => {
    if (!track.classList.contains('dragging')) finish(event);
  }, options);
  track.addEventListener('lostpointercapture', event => {
    if (event.target === track) finish(event);
  }, options);
  track.addEventListener('focusin', event => {
    if (event.target instanceof Element && event.target.matches(':focus-visible')) {
      requested = undefined;
      snap(event.target.closest('article') ?? event.target);
    }
  }, options);
  // Prevent a native fling swallowing the next tap. Leave vertical scrolling
  // and pinch zoom alone, including when a second finger joins a drag.
  track.addEventListener('touchmove', event => {
    if (track.classList.contains('dragging') && event.touches.length === 1 && event.cancelable) {
      event.preventDefault();
    }
  }, { ...options, passive: false });
  return {
    browse,
    destroy() {
      life.abort();
      observer.disconnect();
      clearTimeout(settle);
    },
  };
}
