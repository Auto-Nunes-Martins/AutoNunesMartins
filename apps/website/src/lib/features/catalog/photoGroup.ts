import { isHomePhotoSpacer } from '../../homePhotoPriority';
import './photoGroup.css';

// Only covers participate. Promotional badges and other decorative images
// have no photo-ready signal and must never gate the actual vehicle photos.
const covers = '.public-card .card-image picture > img, .vehicle-photo img';

export function photoGroup(root: HTMLElement) {
  const waiting = new Map<HTMLImageElement, HTMLElement>();
  let order: HTMLImageElement[] = [];
  let initial = true;

  function ready(img: HTMLImageElement) {
    if (!img.complete || !img.naturalWidth || !img.currentSrc) return false;
    if (img.closest('.vehicle-photo')) return true;
    return !isHomePhotoSpacer(img) && img.hasAttribute('data-photo-ready');
  }

  // Commit every ready cover in the same paint. A slow, lazy or failed
  // request must never keep another card in its loading state.
  function reveal() {
    for (const [img, tile] of waiting) {
      if (!ready(img)) continue;
      tile.dataset.photoBatch = 'shown';
      waiting.delete(img);
    }
  }

  function collect() {
    const next = Array.from(root.querySelectorAll<HTMLImageElement>(covers))
      .filter(img => !img.closest('.ghost'));
    const update = !initial;
    initial = false;
    if (next.length === order.length && next.every((img, i) => order[i] === img)) return;
    const previous = new Set(order);
    order = next;
    for (const img of waiting.keys()) {
      if (!root.contains(img)) waiting.delete(img);
    }
    const fadeSlots = update && !root.closest('.result-frame') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const img of order) {
      if (previous.has(img)) continue;
      const tile = img.closest<HTMLElement>('.public-card, .vehicle-photo')!;
      // A settled missing cover should not pulse like a newly arrived photo.
      if (fadeSlots && !tile.hasAttribute('data-unavailable') && !img.src.includes('catalog-placeholder')) {
        tile.animate([{ opacity: .46 }, { opacity: 1 }], {
          duration: 310, easing: 'cubic-bezier(.2,.55,.3,1)',
        });
      }
      if (ready(img)) {
        tile.dataset.photoBatch = 'shown';
      } else {
        tile.dataset.photoBatch = 'waiting';
        waiting.set(img, tile);
      }
    }
  }

  const updates = new MutationObserver(records => {
    if (records.some(record => record.type === 'childList')) collect();
    reveal();
  });
  updates.observe(root, { subtree: true, childList: true, attributeFilter: ['data-photo-ready'] });
  root.addEventListener('load', reveal, true);
  collect();
  return {
    destroy() {
      updates.disconnect();
      root.removeEventListener('load', reveal, true);
      for (const tile of waiting.values()) tile.removeAttribute('data-photo-batch');
      waiting.clear();
    },
  };
}
