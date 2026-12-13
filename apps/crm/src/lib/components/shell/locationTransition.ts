import { tick } from 'svelte';

function labels(header: HTMLElement) {
  const box = header.getBoundingClientRect();
  return [...header.querySelectorAll<HTMLElement>('[data-location-label]')].flatMap(node => {
    const rect = node.getBoundingClientRect();
    if (!rect.width) return [];
    const style = getComputedStyle(node);
    return [{
      node, text: node.textContent?.trim(), x: rect.left - box.left, y: rect.top - box.top,
      width: rect.width, color: style.color, font: style.font, weight: style.fontWeight,
      spacing: style.letterSpacing,
    }];
  });
}

// Read the previous labels before Svelte patches them. Only the new links are interactive.
export function transitionLocation(header: HTMLElement, back: boolean) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || header.classList.contains('searching')) return;
  const previous = labels(header);
  if (!previous.length) return;
  const effects: Animation[] = [];
  let cancelled = false;

  void tick().then(() => {
    if (cancelled || !header.isConnected) return;
    const current = labels(header);
    if (!current.length || (current.length === previous.length &&
      current.every((item, index) => item.text === previous[index]?.text))) return;
    const direction = back ? 1 : -1;
    const easing = 'cubic-bezier(.22,.74,.22,1)';
    const moving = current.some(item => previous.some(old => old.text === item.text && Math.abs(old.x - item.x) > 1));

    for (const old of previous) {
      if (!old.text || current.some(item => item.text === old.text)) continue;
      const copy = document.createElement('span');
      copy.setAttribute('aria-hidden', 'true');
      copy.textContent = old.text;
      Object.assign(copy.style, {
        position: 'absolute', pointerEvents: 'none', whiteSpace: 'nowrap', overflow: 'hidden',
        textOverflow: 'ellipsis', left: old.x + 'px', top: old.y + 'px', width: old.width + 'px',
        color: old.color, font: old.font, letterSpacing: old.spacing,
      });
      header.append(copy);
      const exit = copy.animate([
        { opacity: 1 }, { opacity: 0, transform: `translateX(${direction * 9}px)` },
      ], { duration: 72, easing: 'ease-out', fill: 'forwards' });
      exit.onfinish = exit.oncancel = () => copy.remove();
      effects.push(exit);
    }

    for (const item of current) {
      const old = previous.find(candidate => candidate.text === item.text);
      if (old) {
        if (old.x === item.x && old.weight === item.weight) continue;
        // Ease into the space being vacated, with no delay before the first movement.
        effects.push(item.node.animate([
          { transform: `translateX(${old.x - item.x}px)`, color: old.color, fontWeight: old.weight },
          { transform: 'none', color: item.color, fontWeight: item.weight },
        ], { duration: 265, easing: 'cubic-bezier(.36,.08,.2,1)' }));
      } else {
        effects.push(item.node.animate([
          { opacity: 0, transform: `translateX(${-direction * 10}px)` },
          { opacity: 1, transform: 'none' },
        ], { duration: 160, delay: moving ? 110 : 64, fill: 'backwards', easing }));
      }
    }
    for (const divider of header.querySelectorAll('[data-location-divider]')) {
      effects.push(divider.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: 120, delay: moving ? 140 : 64, fill: 'backwards', easing }));
    }
  });

  return () => {
    cancelled = true;
    for (const effect of effects) effect.cancel();
  };
}
