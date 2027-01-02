/** The two columns follow the panel as it folds. Measure from the start
 * of the document row, independently of its current animated height. */
export function trackSaleDocuments(
  root: HTMLElement,
  expanded: HTMLElement,
  column: HTMLElement,
  reduced: boolean,
  setCompact: (value: boolean) => void,
) {
  const form = column.closest('form')!;
  const heading = root.querySelector<HTMLElement>('.sale-heading');
  const sticky = root.parentElement!;
  const fields = form.querySelector<HTMLElement>('.sale-fields')!;
  const toolbar = root.querySelector<HTMLElement>('.toolbar')!;
  const identities = [
    [
      expanded.querySelector<HTMLElement>('.attachments-head h2')!,
      toolbar.querySelector<HTMLElement>('.files-trigger')!,
    ],
    [
      expanded.querySelector<HTMLElement>('.print-options h3')!,
      toolbar.querySelector<HTMLElement>('.print-trigger')!,
    ],
  ] as const;
  let compactHeight = 0;
  let height = 0;
  let velocity = 0;
  let gap = 0;
  let progress = 0;
  let target = 0;
  let frame = 0;
  let lastTime = 0;
  let settle = 0;
  let lastTravel = -Infinity;

  function paint(value: number) {
    progress = value;
    const visible = height + (compactHeight - height) * value;
    root.style.setProperty('--fold', String(value));
    root.style.setProperty('--surface-height', visible + 'px');
    column.style.setProperty('--sale-documents-height', visible + 'px');
    setCompact(value >= 0.6);
  }

  function animate(now: number) {
    frame = 0;
    const dt = Math.min(48, Math.max(1, now - lastTime));
    lastTime = now;
    // Critically damped motion keeps the velocity continuous on reversal.
    const tau = 72;
    const decay = Math.exp(-dt / tau);
    const offset = progress - target;
    const speed = velocity + offset / tau;
    const next = target + (offset + dt * speed) * decay;
    velocity = (velocity - (dt * speed) / tau) * decay;
    if (Math.abs(next - target) < 0.003 && Math.abs(velocity) < 0.0001) {
      velocity = 0;
      paint(target);
    } else paint(next);
    if (progress !== target) frame = requestAnimationFrame(animate);
  }

  function move(to: number) {
    target = to;
    if (!frame && progress !== target) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function follow() {
    // One column always uses the same tray. Keep the buyer search above the fold.
    if (stacked.matches) {
      sticky.toggleAttribute(
        'data-pinned',
        sticky.getBoundingClientRect().top <= parseFloat(getComputedStyle(sticky).top) + 1,
      );
      clearTimeout(settle);
      cancelAnimationFrame(frame);
      frame = 0;
      velocity = 0;
      lastTravel = -Infinity;
      target = 1;
      if (progress !== 1) paint(1);
      return;
    }
    // Subtract the current row height so the threshold doesn't move with it.
    const inset = parseFloat(getComputedStyle(sticky).top);
    const travel =
      inset + gap + sticky.getBoundingClientRect().height - fields.getBoundingClientRect().top;
    if (Math.abs(travel - lastTravel) < 0.1) return;
    lastTravel = travel;
    const pinned = travel > 0;
    sticky.toggleAttribute('data-pinned', pinned);
    clearTimeout(settle);
    if (reduced) {
      target = Number(pinned);
      if (progress !== Number(pinned)) paint(Number(pinned));
      return;
    }
    // A trackpad can scrub the change. Finish even if a single wheel tick
    // stops halfway through, so neither set of controls is left clipped.
    const fraction = Math.max(0, Math.min(1, travel / 108));
    if (pinned && target === 1) return;
    move(fraction);
    if (fraction > 0 && fraction < 1) settle = window.setTimeout(() => move(1), 80);
  }

  // Layout offsets are independent of any in-flight transforms. This also
  // handles the print heading being on a second row on narrow screens.
  function offset(node: HTMLElement, parent: HTMLElement) {
    let x = 0;
    let y = 0;
    for (
      let item: HTMLElement | null = node;
      item && item !== parent;
      item = item.offsetParent as HTMLElement | null
    ) {
      x += item.offsetLeft;
      y += item.offsetTop;
    }
    return { x, y };
  }
  function measureHeadings() {
    for (const [heading, button] of identities) {
      const start = offset(heading, expanded);
      const end = offset(button.querySelector<HTMLElement>('.tool-icon')!, toolbar);
      const dx = start.x - (expanded.offsetWidth - toolbar.offsetWidth) - end.x;
      const dy = start.y + (heading.offsetHeight - 15) / 2 - expanded.scrollTop - end.y;
      button.style.setProperty('--from-x', dx + 'px');
      button.style.setProperty('--from-y', dy + 'px');
    }
  }

  function measure() {
    gap = parseFloat(getComputedStyle(form).rowGap);
    const fullWidth = expanded.offsetWidth || root.getBoundingClientRect().width;
    const width = column.getBoundingClientRect().width;
    height = Math.max(
      expanded.offsetHeight + 2,
      stacked.matches ? 0 : (heading?.offsetHeight ?? 0),
    );
    root.style.setProperty('--column-width', width + 'px');
    root.style.setProperty(
      '--shrink',
      String(1 - (toolbar.offsetWidth || width) / (fullWidth || width || 1)),
    );
    compactHeight = toolbar.offsetHeight + 2;
    measureHeadings();
    paint(stacked.matches ? 1 : progress);
    follow();
  }

  const resize = new ResizeObserver(measure);
  // On a single column the title may already sit behind the sticky toolbar.
  // Make room for that overlap as the tray opens, without moving the form.
  const stacked = window.matchMedia('(max-width: 1023px)');
  const menuResize = new ResizeObserver(([entry]) => {
    if (!entry) return;
    const height = entry.contentRect.height;
    let space = height;
    if (height && stacked.matches) {
      const overlap =
        entry.target.getBoundingClientRect().top + 12 - column.getBoundingClientRect().top;
      space = Math.max(0, height + overlap * Math.min(1, height / compactHeight));
    }
    column.style.setProperty('--sale-menu-height', space + 'px');
  });
  menuResize.observe(root.querySelector('.dock-reveal')!);
  resize.observe(expanded);
  if (heading) resize.observe(heading);
  for (const [heading] of identities) resize.observe(heading);
  expanded.addEventListener('scroll', measureHeadings, { passive: true });
  // Changes before the document row can move its threshold without scrolling.
  const notices = new ResizeObserver(follow);
  notices.observe(form);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', follow, { passive: true });
  measure();
  return () => {
    clearTimeout(settle);
    cancelAnimationFrame(frame);
    resize.disconnect();
    menuResize.disconnect();
    notices.disconnect();
    expanded.removeEventListener('scroll', measureHeadings);
    window.removeEventListener('resize', measure);
    window.removeEventListener('scroll', follow);
    column.style.removeProperty('--sale-documents-height');
    column.style.removeProperty('--sale-menu-height');
  };
}
