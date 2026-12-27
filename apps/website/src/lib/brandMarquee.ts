/** Slow, seamless passage with native touch scrolling and explicit interaction pauses. */
export function brandMarquee(node: HTMLElement, initial = { paused: false }, media = '(max-width: 700px)', byCard?: string) {
  const primary = node.querySelector<HTMLElement>('[data-brand-primary]');
  if (!primary) return;
  const enabled = matchMedia(media);
  const paged = byCard ? matchMedia(byCard) : null;
  let advanceTimer: ReturnType<typeof setTimeout> | undefined;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false,
    hovered = false,
    touching = false,
    resting = false,
    alive = true;
  let paused = initial.paused;
  let viewportWidth = 0;
  let period = 0,
    frame = 0,
    previousTime = 0,
    position = 0;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  const canRun = () =>
    alive &&
    !paused &&
    visible &&
    !document.hidden &&
    enabled.matches &&
    !reduced.matches &&
    period > viewportWidth + 1 &&
    !hovered &&
    !touching &&
    !resting &&
    !node.contains(document.activeElement);
  function stop() {
    clearTimeout(advanceTimer);
    advanceTimer = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  }
  function step(time: number) {
    frame = 0;
    if (!canRun()) {
      previousTime = 0;
      return;
    }
    const elapsed = previousTime ? Math.min(64, time - previousTime) : 0;
    previousTime = time;
    position = (position + elapsed * 0.022) % period;
    node.scrollLeft = position;
    frame = requestAnimationFrame(step);
  }
  // Give each complete row time to read. Native smooth scrolling can settle
  // on a whole card even if the pointer arrives halfway through a move.
  function advance() {
    advanceTimer = undefined;
    if (!canRun() || !paged?.matches || !primary?.childElementCount) return;
    const stride = period / primary.childElementCount;
    const current = Math.round(node.scrollLeft / stride) % primary.childElementCount;
    const start = current * stride;
    if (node.scrollLeft >= period - 1) node.scrollLeft = start;
    node.scrollTo({ left: start + stride, behavior: 'smooth' });
    advanceTimer = setTimeout(advance, 5200);
  }
  function refresh() {
    if (!alive) return;
    node.dataset.brandLoop = String(
      enabled.matches && !reduced.matches && period > viewportWidth + 1,
    );
    if (!canRun()) {
      stop();
      return;
    }
    if (paged?.matches) {
      if (frame) stop();
      if (!advanceTimer) advanceTimer = setTimeout(advance, 5200);
      return;
    }
    if (advanceTimer) stop();
    if (!frame) {
      position = node.scrollLeft % period;
      node.scrollLeft = position;
      frame = requestAnimationFrame(step);
    }
  }
  function measure() {
    const oldPeriod = period;
    period = primary!.getBoundingClientRect().width;
    if (paged?.matches && oldPeriod && period !== oldPeriod && primary!.childElementCount) {
      const count = primary!.childElementCount;
      node.scrollLeft = Math.round(node.scrollLeft * count / oldPeriod) * period / count;
    }
    // ResizeObserver owns geometry; the animation only advances scrollLeft.
    viewportWidth = node.clientWidth;
    node.dataset.brandLoop = String(
      enabled.matches && !reduced.matches && period > viewportWidth + 1,
    );
    refresh();
  }
  function rest() {
    resting = true;
    stop();
    clearTimeout(restTimer);
    restTimer = setTimeout(() => {
      resting = false;
      refresh();
    }, 3200);
  }
  const down = () => {
    touching = true;
    stop();
  };
  const up = () => {
    if (touching) {
      touching = false;
      rest();
    }
  };
  const enter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
      hovered = true;
      stop();
    }
  };
  const leave = () => {
    hovered = false;
    refresh();
  };
  const focusOut = () => queueMicrotask(refresh);
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    refresh();
  });
  const resize = new ResizeObserver(measure);
  observer.observe(node);
  resize.observe(node);
  resize.observe(primary);
  paged?.addEventListener('change', measure);
  enabled.addEventListener('change', measure);
  reduced.addEventListener('change', measure);
  document.addEventListener('visibilitychange', refresh);
  node.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  node.addEventListener('pointerenter', enter);
  node.addEventListener('pointerleave', leave);
  node.addEventListener('wheel', rest, { passive: true });
  node.addEventListener('focusin', refresh);
  node.addEventListener('focusout', focusOut);
  measure();
  return {
    update(next: { paused: boolean }) {
      paused = next.paused;
      refresh();
    },
    destroy() {
      alive = false;
      stop();
      clearTimeout(restTimer);
      observer.disconnect();
      resize.disconnect();
      paged?.removeEventListener('change', measure);
      enabled.removeEventListener('change', measure);
      reduced.removeEventListener('change', measure);
      document.removeEventListener('visibilitychange', refresh);
      node.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      node.removeEventListener('pointerenter', enter);
      node.removeEventListener('pointerleave', leave);
      node.removeEventListener('wheel', rest);
      node.removeEventListener('focusin', refresh);
      node.removeEventListener('focusout', focusOut);
      delete node.dataset.brandLoop;
    },
  };
}
