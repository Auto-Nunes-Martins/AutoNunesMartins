// Feedback belongs to the control under the finger. Only a native click can
// activate it; a scroll, a cancelled gesture or leaving the target releases it.
const targets = [
  '.nav-phone', '.theme-command', '.mobile-menu', '.anm-contact-action', '.conversation-pill',
  '.compact-cta', '.cover-actions > :is(button,a)', '.apply-filters', '.filter-toggle',
  '.pill', '.stock-notice :is(.request,.continue,.fast)',
  '.selection-action', '.pagination a', '.call-action', '.purchase-call', '.nav-favorites',
  '.hd-root form[role="search"] .actions > :is(button,a)', '.hd-explore', '.news-filters',
  '.paths a', '.next-choice a', '.visit-options button', '.empty-reset', '.all-stock',
].join(',');

// Only action links and controls participate. Text in descriptions, ordinary
// links, the map canvas and the gallery's own drag surfaces keep native behaviour.
const actions = [
  'nav a', '.stand-header a', '.compact-footer a', '.mobile-catalog a',
  '.hd-caption a', '.card-image', '.card-detail-link', '.campaign-link',
  '.discover', '.address-link', '.vehicle-photo a', '.summary-row h2 a', '.paths a',
  'a:has(svg, img)', 'button:has(img)', '.sheet-heading button',
  '.hd-photo-prev', '.hd-photo-next', '.portal',
].join(',');

export function pressFeedback(root: HTMLElement) {
  let clear: (() => void) | undefined;
  function down(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return;
    clear?.();
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('a[href],button');
    if (!target || target.matches(':disabled,[aria-disabled=true]')) return;
    const feedback = target.matches(targets);
    if (!feedback && (target.closest('.gallery-dialog,.vehicle-gallery') || !target.matches(actions))) return;

    const { pointerId, clientX, clientY, pointerType } = event;
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const inside = (value: boolean) => {
      target.dataset.pressOrigin = value ? 'inside' : 'outside';
      if (feedback) target.toggleAttribute('data-held', value);
    };
    const end = () => {
      listeners.abort();
      delete target.dataset.pressOrigin;
      target.removeAttribute('data-held');
      clear = undefined;
    };
    const release = (next: PointerEvent) => {
      if (next.pointerId === pointerId) end();
    };
    inside(true);
    clear = end;
    // Keep drag suppression on the original control through exit and re-entry.
    // Never capture the pointer or synthesize a click. Native hit testing
    // determines whether releasing the mouse actually activates the control.
    target.addEventListener('dragstart', e => e.preventDefault(), options);
    target.addEventListener('pointerleave', e => {
      if (e.pointerId === pointerId) inside(false);
    }, { signal: listeners.signal });
    target.addEventListener('pointerenter', e => {
      if (e.pointerId === pointerId && pointerType === 'mouse') {
        if (e.buttons & 1) inside(true);
        else end();
      }
    }, { signal: listeners.signal });
    window.addEventListener('pointermove', next => {
      if (next.pointerId !== pointerId) return;
      if (!(next.buttons & 1)) end();
      else if (pointerType !== 'mouse' && Math.hypot(next.clientX - clientX, next.clientY - clientY) > 10)
        end();
    }, { ...options, passive: true });
    window.addEventListener('pointerup', release, options);
    window.addEventListener('pointercancel', release, options);
    window.addEventListener('blur', end, { signal: listeners.signal });
  }
  root.addEventListener('pointerdown', down, { passive: true, capture: true });
  return { destroy() { clear?.(); root.removeEventListener('pointerdown', down, true); } };
}

export function selectionFeedback(button: HTMLButtonElement, selected: boolean) {
  const icon = button.querySelector('svg');
  if (!icon || !button.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const effect of icon.getAnimations()) {
    if (effect.id === 'selection-feedback') effect.cancel();
  }
  icon.animate(
    [{ scale: '.89' }, { scale: selected ? '1.16' : '1.03', offset: .46 }, { scale: '1' }],
    { id: 'selection-feedback', duration: selected ? 230 : 160, easing: 'ease-out' },
  );
}
