// Feedback uses the existing hit area. Keep native activation and scrolling,
// guarding only the synthetic click following a captured release outside.
const interactive = [
  'button',
  'a[href]',
  'summary',
  '[role="button"]',
  '[role="menuitem"]',
  '[role="tab"]',
  'input[type="submit"]',
  'input[type="button"]',
  'label:has(input:is([type="radio"],[type="checkbox"],[type="file"]))',
].join(',');
const excluded = [
  ':disabled',
  '[aria-disabled="true"]',
  '[aria-busy="true"]',
  '[inert]',
  '[data-press-feedback="off"]',
  '[draggable="true"]',
  '[contenteditable="true"]',
  '.drawer-backdrop',
  '.crm-panel-close',
  '.cl-rootBox',
].join(',');

function targetFor(event: Event) {
  const button =
    event.target instanceof Element ? event.target.closest<HTMLElement>(interactive) : null;
  if (!button || button.closest(excluded) || button.matches('label:has(input:disabled)'))
    return null;
  return button;
}

export function installPressFeedback(scope?: HTMLElement) {
  const controller = new AbortController();
  const host = scope ?? document.documentElement;
  host.setAttribute('data-crm-feedback', '');
  const target = (event: Event) => {
    const control = targetFor(event);
    return control && host.contains(control) ? control : null;
  };
  const options = { capture: true, passive: true, signal: controller.signal };
  let active: { control: HTMLElement; id: number | string } | undefined;

  function clear() {
    active?.control.removeAttribute('data-crm-press');
    active = undefined;
  }
  function show(control: HTMLElement, id: number | string) {
    clear();
    active = { control, id };
    control.setAttribute('data-crm-press', '');
  }
  let outside: { control: HTMLElement; until: number } | undefined;
  function release(event: PointerEvent) {
    if (active && active.id === event.pointerId && event.type === 'pointerup') {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!hit || !active.control.contains(hit))
        outside = { control: active.control, until: performance.now() + 650 };
    }
    if (active?.id === event.pointerId) clear();
  }
  document.addEventListener(
    'click',
    (event) => {
      const released = outside;
      outside = undefined;
      // Keyboard and programmatic activation have detail=0.
      if (
        !released ||
        !event.detail ||
        performance.now() > released.until ||
        !(event.target instanceof Node)
      )
        return;
      if (released.control.contains(event.target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { capture: true, signal: controller.signal },
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      outside = undefined;
      clear();
      const control = target(event);
      if (control) show(control, event.pointerId);
    },
    options,
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      if (active?.id !== event.pointerId) return;
      const { control } = active;
      if (!control.isConnected || control.closest(excluded) || !event.buttons) return clear();
      // Touch and some editors capture the pointer, so event.target can stay
      // inside even after the contact moves outside the actual hit area.
      const underPointer = document.elementFromPoint(event.clientX, event.clientY);
      control.toggleAttribute('data-crm-press', !!underPointer && control.contains(underPointer));
    },
    options,
  );
  document.addEventListener(
    'pointerout',
    (event) => {
      if (event.relatedTarget === null) release(event);
    },
    options,
  );
  document.addEventListener('pointerup', release, options);
  document.addEventListener('pointercancel', release, options);
  document.addEventListener('lostpointercapture', release, options);
  document.addEventListener('dragstart', clear, options);
  document.addEventListener('contextmenu', clear, options);
  document.addEventListener('visibilitychange', clear, options);
  document.addEventListener(
    'scroll',
    () => {
      if (typeof active?.id === 'number') clear();
    },
    options,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') return clear();
      if (
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        ![' ', 'Enter'].includes(event.key)
      )
        return;
      const control = target(event);
      if (!control || (event.key === ' ' && control.matches('a:not([role="button"])'))) return;
      show(control, event.key);
    },
    options,
  );
  document.addEventListener(
    'keyup',
    (event) => {
      if (active?.id === event.key) clear();
    },
    options,
  );
  document.addEventListener(
    'focusout',
    (event) => {
      if (
        typeof active?.id === 'string' &&
        event.target instanceof Node &&
        active.control.contains(event.target)
      )
        clear();
    },
    options,
  );
  // Capture would also see blur on the previously focused form field before
  // the new button gets focus, immediately cancelling the press on that button.
  window.addEventListener('blur', clear, { signal: controller.signal });

  return () => {
    clear();
    controller.abort();
    host.removeAttribute('data-crm-feedback');
  };
}
