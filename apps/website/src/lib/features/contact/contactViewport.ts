/** Lock the document while the contact panel follows the visible viewport. */
export function lockContactViewport(dialog: HTMLDialogElement, panel: HTMLElement) {
  const root = document.documentElement;
  const viewport = window.visualViewport;
  const { scrollX: x, scrollY: y } = window;
  // Keep the document in flow so sticky content and scroll-driven effects stay in place.
  function preservePosition() {
    if (window.scrollX !== x || window.scrollY !== y) {
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
  }
  window.addEventListener('scroll', preservePosition);
  root.classList.add('contact-scroll-locked');
  let frame = 0;

  function update() {
    frame = 0;
    const top = viewport?.offsetTop ?? 0;
    const left = viewport?.offsetLeft ?? 0;
    const height = viewport?.height ?? window.innerHeight;
    const width = viewport?.width ?? root.clientWidth;
    dialog.style.setProperty('--contact-top', `${top}px`);
    dialog.style.setProperty('--contact-left', `${left}px`);
    dialog.style.setProperty('--contact-height', `${height}px`);
    dialog.style.setProperty('--contact-width', `${width}px`);

    const focused = document.activeElement;
    if (
      !(focused instanceof HTMLElement) ||
      !panel.contains(focused) ||
      !focused.matches('input, select, textarea')
    )
      return;
    // Include the label and reserved validation line when the keyboard leaves enough room.
    const label = focused.closest('label')?.getBoundingClientRect();
    const box = focused.getBoundingClientRect();
    const field = label && label.height + 38 <= panel.clientHeight
      ? { top: label.top, bottom: label.bottom + 18 }
      : box;
    const bounds = panel.getBoundingClientRect();
    if (field.bottom > bounds.bottom - 12) panel.scrollTop += field.bottom - bounds.bottom + 12;
    else if (field.top < bounds.top + 12) panel.scrollTop -= bounds.top + 12 - field.top;
    if (focused.hasAttribute('aria-invalid') && field.bottom - bounds.top + panel.scrollTop < panel.clientHeight - 12) {
      panel.scrollTop = 0;
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  panel.addEventListener('focusin', schedule);
  update();

  return () => {
    cancelAnimationFrame(frame);
    viewport?.removeEventListener('resize', schedule);
    viewport?.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    panel.removeEventListener('focusin', schedule);
    window.removeEventListener('scroll', preservePosition);
    root.classList.remove('contact-scroll-locked');
    preservePosition();
  };
}
