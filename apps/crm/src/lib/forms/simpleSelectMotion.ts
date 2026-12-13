/** Keep the options together and readable, including when a dismissal is reversed. */
export function simpleSelectMotion(list: HTMLElement, initial = 0) {
  let progress = initial;
  let frame = 0;
  function paint() {
    list.style.opacity = progress === 1 ? '' : String(progress);
    list.style.transform = progress === 1 ? '' : 'translateY(' + (-6 * (1 - progress)) + 'px)';
  }
  function run(target: 0 | 1, done?: () => void) {
    cancelAnimationFrame(frame);
    const start = performance.now(), from = progress;
    const duration = Math.abs(target - from) * (target ? 190 : 135);
    function advance(now: number) {
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      const eased = target ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      progress = from + (target - from) * eased;
      paint();
      if (t < 1) frame = requestAnimationFrame(advance);
      else done?.();
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      progress = target;
      paint();
      done?.();
    } else advance(start);
  }
  function settle() {
    cancelAnimationFrame(frame);
    if (progress === 1) return;
    progress = 1;
    paint();
  }
  return { run, settle, stop: () => cancelAnimationFrame(frame), get progress() { return progress; } };
}
