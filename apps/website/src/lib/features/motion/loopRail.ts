/** Circular motion without cloning links, reviews or avatar requests. */
type Options = {
  kind: 'pages' | 'continuous';
};

export function loopRail(track: HTMLElement, { kind }: Options) {
  const life = new AbortController();
  const options = { signal: life.signal };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const paged = kind === 'pages';
  let items: HTMLElement[] = [];
  let step = 0;
  let gap = 0;
  let offset = 0;
  let last = 0;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout>;
  let wheelTimer: ReturnType<typeof setTimeout>;
  let animation = 0;
  let inView = false;
  let hovering = track.matches(':hover') && matchMedia('(hover: hover)').matches;
  let paused = false;
  let dragging = false;
  let pointer: { id: number; x: number; y: number; start: number } | undefined;

  function render(value: number) {
    if (!step) return;
    const lap = items.length * step;
    offset = ((value % lap) + lap) % lap;
    // At this point the outgoing item (including its border) has cleared the left edge.
    // Moving it an entire circumference leaves all visible neighbours untouched.
    const wrapped = Math.floor((offset + gap / 2) / step);
    for (let i = 0; i < items.length; i++) {
      items[i]!.style.transform = `translate3d(${(i < wrapped ? lap : 0) - offset}px,0,0)`;
    }
  }

  function cancel() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    last = 0;
  }

  function tick(now: number) {
    if (last) render(offset + Math.min(now - last, 50) * .028);
    last = now;
    frame = requestAnimationFrame(tick);
  }

  function play(delay = 0) {
    cancel();
    if (!step || !inView || motion.matches || hovering || pointer || paused || animation ||
        document.hidden || life.signal.aborted || track.matches(':focus-visible, :has(:focus-visible)')) return;
    if (paged) timer = setTimeout(() => glide((Math.round(offset / step) + 1) * step, 1500), 4000);
    else if (delay) timer = setTimeout(() => play(), delay);
    else frame = requestAnimationFrame(tick);
  }

  function interrupt() {
    cancel();
    cancelAnimationFrame(animation);
    animation = 0;
    clearTimeout(wheelTimer);
  }

  function glide(target: number, duration = 310) {
    interrupt();
    const start = offset;
    const distance = target - start;
    if (motion.matches || Math.abs(distance) < .5) {
      render(target);
      play(1400);
      return;
    }
    const begin = performance.now();
    function ease(now: number) {
      const t = Math.min(1, Math.max(0, (now - begin) / duration));
      render(start + distance * t * t * (3 - 2 * t));
      if (t < 1) animation = requestAnimationFrame(ease);
      else {
        animation = 0;
        play(1400);
      }
    }
    animation = requestAnimationFrame(ease);
  }

  function show(index: number, immediate = false) {
    if (!step || !items[index]) return;
    // Pick the closest occurrence when moving across the seam.
    const lap = items.length * step;
    const target = index * step + Math.round((offset - index * step) / lap) * lap;
    if (!immediate) return glide(target);
    interrupt();
    render(target);
    play(1400);
  }

  function reveal(target: Element) {
    const index = items.findIndex(el => el.contains(target));
    if (!step || index < 0) return;
    const box = items[index]!.getBoundingClientRect();
    const bounds = track.getBoundingClientRect();
    if (box.left < bounds.left - 1 || box.right > bounds.right + 1) show(index, true);
  }

  function measure() {
    const children = Array.from(track.children) as HTMLElement[];
    const first = children[0];
    const css = getComputedStyle(track);
    const space = parseFloat(css.columnGap) || 0;
    const width = first?.getBoundingClientRect().width || 0;
    const inner = track.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const stride = children.length > 1 && (width + space) * children.length - space > inner + 1
      ? width + space : 0;
    if (stride === step && children.length === items.length && gap === space && children.every((child, i) => child === items[i])) return;
    interrupt();
    const previous = step ? offset / step : 0;
    items = children;
    step = stride;
    gap = space;
    track.classList.toggle('running', !!step);
    if (!paged) {
      if (step) track.tabIndex = 0;
      else track.removeAttribute('tabindex');
    }
    if (step) {
      render((paged ? Math.round(previous) : previous) * step);
      if (document.activeElement && track.contains(document.activeElement)) reveal(document.activeElement);
    } else {
      offset = 0;
      for (const item of items) item.style.transform = '';
    }
    play();
  }

  function finish(event?: PointerEvent) {
    if (event && event.pointerId !== pointer?.id) return;
    if (!pointer) return;
    const start = pointer.start;
    pointer = undefined;
    const moved = dragging;
    dragging = false;
    track.classList.remove('dragging');
    if (!step) return;
    if (moved && paged) {
      const lap = step * items.length;
      let delta = offset - start;
      delta -= Math.round(delta / lap) * lap;
      const direction = Math.abs(delta) > Math.min(44, step * .08) ? Math.sign(delta) : 0;
      show((Math.round(start / step) + direction + items.length) % items.length);
    } else if (moved || paged) glide(Math.round(offset / step) * step);
    else play(1400);
  }

  track.addEventListener('dragstart', event => { if (step) event.preventDefault(); }, options);
  track.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') { hovering = true; play(); }
  }, options);
  track.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') { hovering = false; if (!dragging) finish(); play(); }
  }, options);
  track.addEventListener('pointerdown', event => {
    if (!step || !event.isPrimary || event.button !== 0) return;
    interrupt();
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, start: offset };
  }, options);
  track.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    if (!(event.buttons & 1)) return finish();
    const dx = pointer.x - event.clientX;
    if (!dragging) {
      if (Math.abs(dx) < 6) return;
      if (event.pointerType !== 'mouse' && Math.abs(event.clientY - pointer.y) > Math.abs(dx)) return finish();
      track.setPointerCapture(event.pointerId);
      track.classList.add('dragging');
      dragging = true;
    }
    render(pointer.start + dx);
  }, options);
  track.addEventListener('pointerup', finish, options);
  track.addEventListener('pointercancel', finish, options);
  track.addEventListener('lostpointercapture', event => { if (event.target === track) finish(); }, options);
  track.addEventListener('wheel', event => {
    if (pointer || !step || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || event.ctrlKey) return;
    event.preventDefault();
    interrupt();
    render(offset + event.deltaX);
    wheelTimer = setTimeout(() => glide(Math.round(offset / step) * step), 140);
  }, { ...options, passive: false });
  if (!paged) track.addEventListener('keydown', event => {
    if (!step || event.target !== track || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const current = Math.round(offset / step);
    switch (event.key) {
      case 'ArrowRight': glide((current + 1) * step); break;
      case 'ArrowLeft': glide((current - 1) * step); break;
      case 'Home': show(0); break;
      case 'End': show(items.length - 1); break;
      default: return;
    }
    event.preventDefault();
  }, options);
  track.addEventListener('focusin', event => {
    play();
    if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) reveal(event.target);
  }, options);
  track.addEventListener('focusout', () => queueMicrotask(() => play()), options);
  document.addEventListener('visibilitychange', () => play(), options);
  motion.addEventListener('change', () => {
    interrupt();
    if (motion.matches && step) render(Math.round(offset / step) * step);
    play();
  }, options);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = !!entry?.isIntersecting;
    play();
  });
  const sizes = new ResizeObserver(measure);
  const changes = new MutationObserver(measure);
  visibility.observe(track);
  sizes.observe(track);
  changes.observe(track, { childList: true });
  measure();

  return {
    reveal,
    pause(value: boolean) { paused = value; play(); },
    destroy() {
      life.abort();
      visibility.disconnect();
      sizes.disconnect();
      changes.disconnect();
      interrupt();
    },
  };
}
