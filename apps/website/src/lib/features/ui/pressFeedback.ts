// Feedback belongs to the control under the finger. Only a native click can
// activate it; a scroll, a cancelled gesture or leaving the target releases it.
const targets = [
  '.nav-phone', '.theme-command', '.mobile-menu', '.anm-contact-action', '.conversation-pill',
  '.compact-cta', '.cover-actions > :is(button,a)', '.apply-filters', '.filter-toggle',
  '.contact-dialog .pill', '.error-actions .pill', '.stock-notice :is(.request,.continue,.fast)',
  '.selection-action', '.pagination a', '.call-action',
].join(',');

export function pressFeedback(root: HTMLElement) {
  let clear: (() => void) | undefined;
  function down(event: PointerEvent) {
    clear?.();
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>(targets);
    if (!target || target.matches(':disabled,[aria-disabled=true]')) return;
    const { pointerId, clientX, clientY, pointerType } = event;
    const end = () => {
      target.removeAttribute('data-held');
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      window.removeEventListener('blur', end);
      target.removeEventListener('pointerleave', end);
      clear = undefined;
    };
    function move(next: PointerEvent) {
      if (next.pointerId !== pointerId ||
        (pointerType !== 'mouse' && Math.hypot(next.clientX - clientX, next.clientY - clientY) > 10)) end();
    }
    target.setAttribute('data-held', '');
    clear = end;
    window.addEventListener('pointermove', move, { capture: true, passive: true });
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    window.addEventListener('blur', end);
    target.addEventListener('pointerleave', end);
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
