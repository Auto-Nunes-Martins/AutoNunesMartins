/**
 * The on-screen keyboard may resize only the visual viewport. Keep a focused
 * challenge and its feedback in view without intercepting the provider's input
 * events, moving focus, or trapping a user who chooses to scroll elsewhere.
 */
export function credentialViewport(host: HTMLElement) {
  const view = window.visualViewport;
  const dialog = host instanceof HTMLDialogElement ? host : null;
  let frame = 0;
  function reveal() {
    frame = 0;
    if ((dialog && !dialog.open) || (view && view.scale !== 1)) return;
    const height = view?.height ?? window.innerHeight;
    const y = view?.offsetTop ?? 0;
    if (dialog) {
      const covered = Math.max(0, window.innerHeight - y - height);
      dialog.style.setProperty('--challenge-top', y + 'px');
      dialog.style.setProperty('--challenge-bottom', covered + 'px');
      dialog.style.setProperty('--challenge-height', height + 'px');
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !dialog.contains(field)) return;
      const bounds = dialog.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      const top = rect.top - bounds.top;
      if (top < 10 || rect.bottom > bounds.bottom - 10) {
        const labelSpace = Math.max(10, Math.min(36, (bounds.height - rect.height) / 2));
        dialog.scrollTop += top - labelSpace;
      }
      return;
    }

    const field = document.activeElement;
    if (!(field instanceof HTMLInputElement) || !host.contains(field)) return;
    if (height >= 540 || field.type === 'checkbox') return;

    const area = field.closest('.cl-otpCodeFieldInputContainer') ?? field;
    const box = area.getBoundingClientRect();
    const label = field.labels?.[0]?.getBoundingClientRect();
    const top = label && label.bottom <= box.top ? label.top : box.top - 36;
    const start = y;
    const error = host.querySelector('.cl-formFieldErrorText')?.getBoundingClientRect();
    const submit = host.querySelector('.login-primary-button')?.getBoundingClientRect();
    const bottom =
      [submit, error, box].find((r) => r && r.bottom >= box.bottom && r.bottom - top + 24 <= height)
        ?.bottom ?? box.bottom;
    if (top >= start + 8 && bottom <= start + height - 10) return;

    const room = height - (bottom - top);
    const shift = room < 20 ? box.top - start - 12 : top - start - Math.min(32, room / 2);
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: 'instant' });
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(reveal);
  }
  const size = new ResizeObserver(schedule);
  size.observe(host);
  host.addEventListener('focusin', schedule);
  if (dialog) view?.addEventListener('scroll', schedule);
  view?.addEventListener('resize', schedule);
  window.addEventListener('resize', schedule);
  return {
    destroy() {
      size.disconnect();
      cancelAnimationFrame(frame);
      host.removeEventListener('focusin', schedule);
      if (dialog) view?.removeEventListener('scroll', schedule);
      view?.removeEventListener('resize', schedule);
      window.removeEventListener('resize', schedule);
    },
  };
}
