/** Mobile cards share the tallest natural height, including expanded reviews. */
export function reviewExpansion(node: HTMLElement, expanded: string | null = null) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 700px)');
  const cards = Array.from(node.querySelectorAll<HTMLElement>('[data-review-card]')).map(
    (card) => ({
      card,
      content: card.querySelector<HTMLElement>('.review-content')!,
      copy: card.querySelector<HTMLElement>('.review-copy')!,
      baseline: card.querySelector<HTMLElement>('.review-baseline')!,
      footer: card.querySelector<HTMLElement>('.review-footer')!,
      height: 0,
      width: 0,
      animation: undefined as Animation | undefined,
    }),
  );
  const cancel = (item: (typeof cards)[number]) => {
    item.animation?.cancel();
    item.animation = undefined;
    item.card.style.removeProperty('overflow');
  };
  const measure = () => {
    const measured = cards.flatMap((item) => {
      const width = item.content.offsetWidth;
      if (!width) return [];
      const style = getComputedStyle(item.card);
      const frame = [
        style.paddingTop,
        style.paddingBottom,
        style.borderTopWidth,
        style.borderBottomWidth,
      ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
      const natural = item.content.offsetHeight + item.footer.offsetHeight + frame;
      return [
        {
          item,
          natural,
          width,
          from: item.animation ? parseFloat(style.height) : item.height,
          collapsed: natural - item.copy.offsetHeight + item.baseline.offsetHeight,
        },
      ];
    });
    const preview = Math.ceil(Math.max(0, ...measured.map(value => value.collapsed)));
    const common = mobile.matches
      ? Math.ceil(Math.max(preview, ...measured.map(value => value.natural)))
      : preview;
    // The other reviews share the row height on mobile. Center their text
    // inside the original excerpt, not halfway down the open review.
    if (common > preview) node.style.setProperty('--review-inset', (common - preview) / 2 + 'px');
    else node.style.removeProperty('--review-inset');
    for (const { item, natural, width, from } of measured) {
      const height = Math.ceil(Math.max(common, natural));
      if (height === item.height && width === item.width) continue;
      const resized = width !== item.width;
      const initial = !item.height;
      item.height = height;
      item.width = width;
      cancel(item);
      item.card.style.height = `${height}px`;
      // Settle the whole mobile row together; never clip newly revealed text.
      if (initial || resized || mobile.matches || media.matches || Math.abs(from - height) < 0.5)
        continue;
      item.card.style.overflow = 'clip';
      const animation = item.card.animate([{ height: `${from}px` }, { height: `${height}px` }], {
        duration: 320,
        easing: 'cubic-bezier(.215, .61, .355, 1)',
      });
      item.animation = animation;
      animation.onfinish = () => {
        if (item.animation === animation) cancel(item);
      };
    }
  };
  // A change to a card's height resizes the track and the page. Never
  // invalidate those ancestor observers during a ResizeObserver delivery.
  let frame: number | undefined;
  const observer = new ResizeObserver(() => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      measure();
    });
  });
  for (const item of cards) {
    observer.observe(item.content);
    observer.observe(item.baseline);
    observer.observe(item.footer);
  }
  measure();
  const preference = () => {
    if (media.matches) cards.forEach(cancel);
    measure();
  };
  media.addEventListener('change', preference);
  mobile.addEventListener('change', measure);
  return {
    // Svelte has already applied the text. Measure this deliberate change
    // before painting, without waiting for the resize fallback.
    update(next: string | null) {
      if (expanded === next) return;
      expanded = next;
      measure();
    },
    destroy() {
      observer.disconnect();
      node.style.removeProperty('--review-inset');
      if (frame !== undefined) cancelAnimationFrame(frame);
      media.removeEventListener('change', preference);
      mobile.removeEventListener('change', measure);
      for (const item of cards) {
        cancel(item);
        item.card.style.removeProperty('height');
      }
    },
  };
}
