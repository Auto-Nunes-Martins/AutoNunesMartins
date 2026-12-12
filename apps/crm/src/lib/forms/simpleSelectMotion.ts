/** Reveal the surface from its top edge. A row is painted only once its text fits. */
export function simpleSelectMotion(list: HTMLElement, initial = 0) {
  let progress = initial;
  let frame = 0;
  let rows: {row: HTMLElement; bottom: number}[] = [];
  function paint() {
    const height = list.offsetHeight;
    const reveal = progress * height;
    const scroll = list.scrollTop;
    list.style.clipPath = progress === 1 ? '' : 'inset(0 0 ' + (height - reveal) + 'px 0 round 9px)';
    list.style.transform = progress === 1 ? '' : 'translateY(' + (-6 * (1 - progress)) + 'px)';
    rows.forEach(({row, bottom}) => {
      const end = Math.min(height - 2, bottom - scroll);
      const opacity = Math.max(0, Math.min(1, (reveal - end) / Math.max(1, Math.min(16, height - end))));
      const style = progress === 1 ? '' : String(opacity);
      if (row.style.opacity !== style) row.style.opacity = style;
    });
  }
  function run(target: 0 | 1, done?: () => void) {
    cancelAnimationFrame(frame);
    rows = Array.from(list.children, child => {
      const row = child as HTMLElement;
      return {row, bottom: row.offsetTop + row.offsetHeight - 5};
    });
    const start = performance.now(), from = progress;
    const duration = Math.abs(target - from) * (target ? 255 : 170);
    function advance(now: number) {
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      const eased = target ? 1 - (1 - t) ** 2.6 : t * t * (3 - 2 * t);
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
