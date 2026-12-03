interface NavHintOptions {
  enabled: boolean;
  label: string;
}

let dismissActive: (() => void) | undefined;

/** A visual label for an already named navigation link, outside its clipped rail. */
export function navHint(node: HTMLElement, initial: NavHintOptions) {
  let options = initial;
  let hint: HTMLDivElement | undefined;
  let opening: ReturnType<typeof setTimeout> | undefined;
  let closing: ReturnType<typeof setTimeout> | undefined;
  let hovered = false;
  let focused = false;
  let hintHovered = false;
  let dismissed = false;

  function position() {
    if (!hint) return;
    const target = node.getBoundingClientRect();
    const boundary = node.closest('[data-nav-hint-boundary]')?.getBoundingClientRect();
    const box = hint.getBoundingClientRect();
    hint.style.left = `${Math.max(8, Math.min((boundary?.right ?? target.right) + 10, innerWidth - box.width - 8))}px`;
    hint.style.top = `${Math.max(8, Math.min(target.top + (target.height - box.height) / 2, innerHeight - box.height - 8))}px`;
  }
  function hide() {
    clearTimeout(opening);
    clearTimeout(closing);
    hint?.remove();
    hint = undefined;
    hintHovered = false;
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('scroll', position, true);
    window.removeEventListener('resize', position);
    if (dismissActive === hide) dismissActive = undefined;
  }
  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      dismissed = true;
      hide();
    }
  }
  function scheduleClose() {
    clearTimeout(opening);
    clearTimeout(closing);
    closing = setTimeout(() => {
      if (!hovered && !focused && !hintHovered) hide();
    }, 100);
  }
  function show() {
    if (!options.enabled || dismissed || (!hovered && !focused)) return;
    clearTimeout(closing);
    if (hint) return;
    dismissActive?.();
    dismissActive = hide;
    hint = document.createElement('div');
    hint.className = 'crm-nav-hint';
    // The link already carries this name; avoid a duplicate screen-reader description.
    hint.setAttribute('aria-hidden', 'true');
    hint.textContent = options.label;
    hint.addEventListener('pointerenter', () => { hintHovered = true; clearTimeout(closing); });
    hint.addEventListener('pointerleave', () => { hintHovered = false; scheduleClose(); });
    document.body.append(hint);
    position();
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
  }
  function enter(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    hovered = true;
    dismissed = false;
    clearTimeout(closing);
    opening = setTimeout(show, 180);
  }
  function leave() { hovered = false; scheduleClose(); }
  function focus() { focused = true; dismissed = false; clearTimeout(opening); show(); }
  function blur() { focused = false; scheduleClose(); }
  node.addEventListener('pointerenter', enter);
  node.addEventListener('pointerleave', leave);
  node.addEventListener('focus', focus);
  node.addEventListener('blur', blur);

  return {
    update(next: NavHintOptions) {
      options = next;
      if (!next.enabled) hide();
      else if (hint) { hint.textContent = next.label; position(); }
    },
    destroy() {
      hide();
      node.removeEventListener('pointerenter', enter);
      node.removeEventListener('pointerleave', leave);
      node.removeEventListener('focus', focus);
      node.removeEventListener('blur', blur);
    },
  };
}
