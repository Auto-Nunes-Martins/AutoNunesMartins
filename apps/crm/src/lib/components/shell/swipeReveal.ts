import { tick } from 'svelte';
import './swipeReveal.css';

type Options = {
  open: boolean;
  disabled?: boolean;
  toggle: (open: boolean) => void;
};

type Drag = {
  id: number;
  x: number;
  y: number;
  width: number;
  start: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  locked: boolean;
};

// A gesture only exposes controls. Committing an action always takes a separate click.
export function swipeReveal(row: HTMLElement, options: Options) {
  let drag: Drag | undefined;
  let suppressClick = false;

  function begin(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppressClick = false;
    if (options.disabled) return;
    const width = row.querySelector<HTMLElement>('.swipe-tray')?.offsetWidth;
    if (!width) return;
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, width, start: options.open ? 1 : 0,
      lastX: e.clientX, lastTime: e.timeStamp, velocity: 0, locked: false,
    };
    // Leave links, buttons and vertical scrolling alone until horizontal intent is clear.
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', reset);
  }

  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = drag.x - e.clientX;
    if (!drag.locked) {
      const dy = Math.abs(e.clientY - drag.y);
      if (Math.max(Math.abs(dx), dy) < 6) return;
      if (Math.abs(dx) < dy * 1.2) {
        suppressClick = true;
        return reset();
      }
      // A quick reversal can land halfway through the previous settling transition.
      const front = row.querySelector<HTMLElement>('.swipe-front');
      if (front) drag.start = -new DOMMatrix(getComputedStyle(front).transform).m41 / drag.width;
      row.setPointerCapture(e.pointerId);
      drag.locked = true;
      suppressClick = true;
      row.dataset.dragging = '';
    }
    const dt = e.timeStamp - drag.lastTime;
    if (dt > 0) {
      const speed = (drag.lastX - e.clientX) / dt;
      drag.velocity = dt > 80 ? speed : .4 * drag.velocity + .6 * speed;
      drag.lastX = e.clientX;
      drag.lastTime = e.timeStamp;
    }
    // Follow 1:1, then ease into the stop instead of hitting a hard limit.
    const distance = dx / drag.width;
    const remaining = distance > 0 ? 1 - drag.start : drag.start;
    const brake = remaining * .78;
    const tail = remaining - brake;
    const travel = Math.abs(distance);
    const eased = travel <= brake || !tail ? Math.min(travel, remaining)
      : brake + tail * (1 - Math.exp(-(travel - brake) / tail));
    row.style.setProperty('--reveal', String(drag.start + Math.sign(dx) * eased));
  }

  function end(e: PointerEvent) {
    if (drag?.id !== e.pointerId || (e.type === 'lostpointercapture' && e.target !== row)) return;
    if (drag.locked && e.type === 'pointerup') {
      const distance = drag.x - e.clientX;
      const flick = Math.abs(distance) >= 20 && e.timeStamp - drag.lastTime < 85
        && Math.abs(drag.velocity) > .48 && drag.velocity * distance > 0;
      const open = flick ? distance > 0 : drag.start + distance / drag.width >= .5;
      if (open !== options.open) options.toggle(open);
    }
    reset();
  }

  function reset() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('blur', reset);
    if (row.hasPointerCapture(id)) row.releasePointerCapture(id);
    delete row.dataset.dragging;
    row.style.removeProperty('--reveal');
  }

  function click(e: MouseEvent) {
    if (!suppressClick || !e.detail) return;
    suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  function outside(e: Event) {
    if (!e.composedPath().includes(row)) options.toggle(false);
  }

  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    options.toggle(false);
    void tick().then(() => row.querySelector<HTMLElement>('[data-swipe-return]')?.focus({ preventScroll: true }));
  }

  function listen(open: boolean) {
    if (open) {
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('focusin', outside, true);
      document.addEventListener('keydown', escape, true);
    } else {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('keydown', escape, true);
    }
  }

  row.addEventListener('pointerdown', begin);
  row.addEventListener('lostpointercapture', end);
  row.addEventListener('click', click, true);
  listen(options.open);
  return {
    update(next: Options) {
      if (next.open !== options.open) listen(next.open);
      if (next.disabled || next.open !== options.open) reset();
      options = next;
    },
    destroy() {
      reset();
      listen(false);
      row.removeEventListener('pointerdown', begin);
      row.removeEventListener('lostpointercapture', end);
      row.removeEventListener('click', click, true);
    },
  };
}
