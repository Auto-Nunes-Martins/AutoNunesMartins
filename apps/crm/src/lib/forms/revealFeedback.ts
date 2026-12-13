import { tick } from 'svelte';
import { followDisclosure } from '$lib/photos/reorderMotion';

export function expandForFeedback(trigger: HTMLElement | null | undefined) {
  if (!trigger) return;
  trigger.dataset.feedbackExpansion = '';
  try {
    trigger.click();
  } finally {
    delete trigger.dataset.feedbackExpansion;
  }
}

/** Reserve the fixed header and the editor's dock, rather than a guessed offset. */
function feedbackInset(target: HTMLElement) {
  let inset = 0;
  const header = document.querySelector<HTMLElement>('.topbar');
  if (header && getComputedStyle(header).position === 'fixed') inset = header.offsetHeight;
  const toolbar = document.querySelector<HTMLElement>('.edit-save');
  if (target.closest('.sale-workflow .sale-fields') && matchMedia('(max-width: 1023px)').matches) {
    const docs = document.querySelector<HTMLElement>('.sale-documents .document-surface');
    if (docs && docs.getBoundingClientRect().top <= inset + 16)
      inset = Math.max(inset, docs.getBoundingClientRect().bottom);
  }
  if (toolbar && !toolbar.contains(target)) {
    const box = toolbar.getBoundingClientRect();
    if (box.top >= -1 && box.top <= inset + 24) inset = Math.max(inset, box.bottom);
  }
  return inset + 16;
}

/** One owner of focus and scroll for validation, summary links and successful steps. */
export async function revealFeedback(target: HTMLElement, end: HTMLElement = target, { focus = true } = {}) {
  if (!target.isConnected) return;
  for (let parent = target.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    if (parent.id && !parent.getClientRects().length) {
      const trigger = [...document.querySelectorAll<HTMLElement>('[aria-controls][aria-expanded="false"]')]
        .find((node) => node.getAttribute('aria-controls') === parent!.id);
      expandForFeedback(trigger);
    }
  }
  await tick();
  if (!target.isConnected || target.closest('[inert]') || !target.getClientRects().length) return;
  const richText = target.isContentEditable;
  const previousFocus = document.activeElement;
  if (focus && !richText) {
    if (!target.matches('input,select,textarea,button,a[href],[tabindex],[contenteditable="true"]'))
      target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (document.activeElement !== target) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!target.isConnected || target.closest('[inert]')) return;
      target.focus({ preventScroll: true });
    }
  }
  const described = (target.getAttribute('aria-describedby') ?? '').split(' ')
    .map((id) => document.getElementById(id))
    .find((node) => node?.classList.contains('crm-field-error'));
  const extent = described && described.getBoundingClientRect().bottom > end.getBoundingClientRect().bottom
    ? described : end;
  const timing = target.closest('.sale-workflow') ? 'sale-feedback' : 'feedback';
  const arrived = await followDisclosure(target, extent, () => feedbackInset(target), timing);
  if (focus && richText && arrived) {
    // Let the editor and its containing disclosure settle before giving it the caret.
    const deadline = performance.now() + 400;
    do {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!target.isConnected || target.closest('[inert]') ||
        (document.activeElement !== previousFocus && document.activeElement !== document.body)) return;
      if (getComputedStyle(target).visibility === 'visible') {
        target.focus({ preventScroll: true });
        return;
      }
    } while (performance.now() < deadline);
  }
}
