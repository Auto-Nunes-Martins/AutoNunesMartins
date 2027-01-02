/** Measure the real label. CSS transitions keep a reversal continuous without
 * changing the size or hit area of a single option. */
export function selectionTrack(node: HTMLElement) {
  const observer = new ResizeObserver(position);
  const watch = new MutationObserver(subscribe);
  let frame = 0;
  function position() {
    const target = node.querySelector<HTMLElement>(
      ':scope > :is([aria-current="page"],[aria-pressed="true"],[aria-selected="true"])',
    );
    const current = target && target.offsetWidth > 0;
    node.toggleAttribute('data-selected', !!current);
    if (!current) return;
    node.style.setProperty('--track-x', target.offsetLeft + 'px');
    node.style.setProperty('--track-y', target.offsetTop + 'px');
    node.style.setProperty('--track-width', target.offsetWidth + 'px');
    node.style.setProperty('--track-height', target.offsetHeight + 'px');
    if (!frame) frame = requestAnimationFrame(() => node.setAttribute('data-travel', ''));
  }
  function subscribe() {
    observer.disconnect();
    observer.observe(node);
    for (const item of node.children) observer.observe(item);
    position();
  }
  watch.observe(node, {
    subtree: true,
    attributes: true,
    childList: true,
    attributeFilter: ['aria-current', 'aria-pressed', 'aria-selected'],
  });
  subscribe();
  return {
    destroy() {
      observer.disconnect();
      watch.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
