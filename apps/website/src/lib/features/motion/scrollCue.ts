/** Visibility events only; CSS owns the indicator's movement. */
export function scrollCue(node: HTMLElement) {
  let visible = false;
  const sync = () => {
    node.dataset.cuePaused = String(!visible || document.hidden);
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    node.toggleAttribute('data-under-header', !!entry && entry.boundingClientRect.top < 80);
    sync();
  }, { rootMargin: '-80px 0px 0px', threshold: [0, 1] });
  observer.observe(node);
  document.addEventListener('visibilitychange', sync);
  sync();
  return {
    destroy() {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    },
  };
}
