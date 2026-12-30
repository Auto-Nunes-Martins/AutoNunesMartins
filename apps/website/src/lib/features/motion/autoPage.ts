/** Advance a visible rail by one position, giving the reader a full interval after each interaction. */
export function autoPage(track: HTMLElement, delay: number, move: () => void) {
  const life = new AbortController();
  const options = { signal: life.signal };
  let timer: ReturnType<typeof setTimeout>;
  let visible = false;
  let touching = false;
  let hovering = track.matches(':hover') && matchMedia('(hover: hover)').matches;

  function schedule() {
    clearTimeout(timer);
    if (!visible || document.hidden || touching || hovering || track.querySelector(':focus-visible')) return;
    timer = setTimeout(() => {
      if (track.scrollWidth > track.clientWidth + 1) move();
    }, delay);
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    schedule();
  });
  observer.observe(track);
  document.addEventListener('visibilitychange', schedule, options);
  track.addEventListener('scroll', schedule, options);
  track.addEventListener('pointerenter', event => {
    hovering = event.pointerType === 'mouse';
    schedule();
  }, options);
  track.addEventListener('pointerleave', () => { hovering = false; schedule(); }, options);
  track.addEventListener('pointerdown', () => { touching = true; schedule(); }, options);
  const release = () => {
    if (!touching) return;
    touching = false;
    schedule();
  };
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  track.addEventListener('focusin', schedule, options);
  track.addEventListener('focusout', () => queueMicrotask(() => {
    if (!life.signal.aborted) schedule();
  }), options);

  return () => {
    clearTimeout(timer);
    life.abort();
    observer.disconnect();
  };
}
