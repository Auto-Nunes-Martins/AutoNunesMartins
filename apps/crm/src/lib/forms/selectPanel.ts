/** Keep an open list in the top layer aligned with the field, including in scrolling dialogs. */
export function anchorSelectPanel(anchor: HTMLElement, list: HTMLElement, count: number, close: () => void) {
  const listeners = new AbortController();
  const { signal } = listeners;
  const viewport = window.visualViewport;
  const bottom = () => (viewport ? viewport.offsetTop + viewport.height : innerHeight);
  const room = () => bottom() - anchor.getBoundingClientRect().bottom - 14;
  const wanted = Math.min(184, bottom() / 3, count * 44 + 14);
  let spacer: HTMLElement | undefined;
  if (room() < wanted) {
    const previousMargin = anchor.style.scrollMarginBottom;
    anchor.style.scrollMarginBottom = wanted + 14 + 'px';
    anchor.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    if (room() < wanted) {
      // A field at the end of a short page or modal can exhaust the scroll range.
      spacer = document.createElement('div');
      spacer.setAttribute('aria-hidden', 'true');
      spacer.style.cssText = `height:${Math.ceil(wanted - room())}px;flex:none;grid-column:1/-1;pointer-events:none`;
      let scroller = anchor.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement;
      (scroller ?? document.body).append(spacer);
      anchor.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    anchor.style.scrollMarginBottom = previousMargin;
  }

  function place() {
    if (!anchor.isConnected || anchor.matches(':disabled')) {
      close();
      return;
    }
    const rect = anchor.getBoundingClientRect();
    list.style.top = rect.bottom + 6 + 'px';
    list.style.left = rect.left + 'px';
    list.style.width = rect.width + 'px';
    list.style.maxHeight = Math.max(0, Math.min(322, room())) + 'px';
  }
  const observer = new ResizeObserver(place);
  observer.observe(anchor);
  window.addEventListener('scroll', place, {capture:true, passive:true, signal});
  window.addEventListener('resize', place, {signal});
  viewport?.addEventListener('resize', place, {signal});
  viewport?.addEventListener('scroll', place, {signal});
  place();
  return () => {
    listeners.abort();
    observer.disconnect();
    spacer?.remove();
  };
}
