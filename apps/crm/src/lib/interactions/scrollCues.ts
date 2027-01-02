/** Only fade an edge when there is more content beyond that edge. The
 * scrollport and its children can change size independently on filters,
 * font loading, validation and tab changes. */
export function scrollCues(view: HTMLElement) {
  function refresh() {
    view.toggleAttribute('data-scroll-before', view.scrollTop > 1);
    view.toggleAttribute(
      'data-scroll-after',
      view.scrollHeight - view.clientHeight - view.scrollTop > 2,
    );
  }
  const size = new ResizeObserver(refresh);
  function subscribe() {
    size.disconnect();
    size.observe(view);
    for (const child of view.children) size.observe(child);
    refresh();
  }
  const children = new MutationObserver(subscribe);
  children.observe(view, { childList: true });
  view.addEventListener('scroll', refresh, { passive: true });
  subscribe();
  return {
    destroy() {
      size.disconnect();
      children.disconnect();
      view.removeEventListener('scroll', refresh);
    },
  };
}
