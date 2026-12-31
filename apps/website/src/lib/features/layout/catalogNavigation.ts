// Pages without a hero pin the shared header as the contact strip leaves.
// Mobile has no strip, so its slot is pinned from the first paint.
export function innerNavProgress(scrollY: number, stripHeight: number) {
  return { pinned: scrollY >= stripHeight, progress: 1 };
}
