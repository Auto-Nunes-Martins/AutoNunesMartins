import { captureView } from './captureView';
import { tick } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';

let current: ViewTransition | undefined;

// Keep the picture and (on a narrow screen) its price visible. Price moves
// below the same photo in both layouts, leaving the rows free to change.
export function changeStockView(root: HTMLElement, change: () => void) {
  if (prefersReducedMotion.current || !document.startViewTransition) {
    change();
    return;
  }
  current?.skipTransition();
  const marked: HTMLElement[] = [];
  const names = new Map<string, string>();
  const mobile = matchMedia('(max-width: 677px)').matches;
  function mark(entering = false) {
    let count = 0;
    for (const node of root.querySelectorAll<HTMLElement>(
      '[data-stock-photo],[data-stock-price]',
    )) {
      const id = node.dataset.stockPhoto || node.dataset.stockPrice;
      const price = node.hasAttribute('data-stock-price');
      if (!id || (price && !mobile)) continue;
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (!entering && (rect.bottom < 0 || rect.top > window.innerHeight)) continue;
      const key = (price ? 'amount' : 'picture') + id;
      if (!entering) names.set(key, (price ? 'stock-amount-' : 'stock-view-') + count++);
      const name = names.get(key);
      if (!name) continue;
      node.style.viewTransitionName = name;
      node.style.setProperty('view-transition-class', price ? 'stock-value' : 'stock-visual');
      marked.push(node);
    }
  }
  mark();
  document.documentElement.dataset.switchingStock = root.querySelector('.catalogue')
    ? 'compact'
    : 'gallery';
  const transition = captureView(root, async () => {
    if (current !== transition) return;
    change();
    await tick();
    if (current !== transition) return;
    mark(true);
    const images = marked
      .filter((n) => n.isConnected)
      .map((n) => n.querySelector('img'))
      .filter((n): n is HTMLImageElement => !!n);
    await Promise.race([
      Promise.allSettled(images.map((img) => img.decode())),
      new Promise((resolve) => requestAnimationFrame(resolve)),
    ]);
  });
  current = transition;
  void transition.finished.finally(() => {
    if (current !== transition) return;
    current = undefined;
    for (const node of marked) {
      node.style.removeProperty('view-transition-name');
      node.style.removeProperty('view-transition-class');
    }
    delete document.documentElement.dataset.switchingStock;
  });
}
