/** The same directional reveal for editable and fixed vehicle choices. */
export function revealOptions(node: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
  const above = node.classList.contains('above');
  return {
    duration: 230,
    easing: (t: number) => 1 - (1 - t) ** 3,
    css: (t: number, u: number) =>
      'opacity:' + Math.min(t * 2, 1) + ';clip-path:inset(' +
      (above ? u * 100 + '% -20px -20px' : '0 -20px ' + u * 100 + '%') + ')',
  };
}

// Do not count the part of the viewport covered by the fixed bar.
export function menuRoom(trigger: HTMLElement, boundary?: DOMRect) {
  const bounds = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const header = trigger.closest('.catalog')
    ? trigger.closest('.design')?.querySelector('.stand-header')?.getBoundingClientRect()
    : undefined;
  const origin = viewport?.offsetTop ?? 0;
  const top = Math.max(origin, boundary?.top ?? origin, header?.bottom ?? origin);
  const bottom = Math.min(origin + (viewport?.height ?? innerHeight), boundary?.bottom ?? Infinity);
  return { below: bottom - bounds.bottom - 16, over: bounds.top - top - 16 };
}
