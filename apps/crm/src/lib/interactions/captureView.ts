// WebKit can lose the page if a tall list collapses while the document is
// being captured. Keep its outgoing scroll extent through the two snapshots.
// Never pin the destination during the animation or on reduced-motion paths.
const captures = new WeakMap<HTMLElement, { original: string }>();

export function captureView(surface: HTMLElement, update: () => Promise<void>): ViewTransition {
  const owner = { original: captures.get(surface)?.original ?? surface.style.minHeight };
  const extent = Math.ceil(surface.getBoundingClientRect().height);
  captures.set(surface, owner);
  surface.style.minHeight = extent + 'px';

  const release = () => {
    // When the user reverses, only the newest transition owns this height.
    if (captures.get(surface) !== owner) return;
    surface.style.minHeight = owner.original;
    captures.delete(surface);
  };
  try {
    const view = document.startViewTransition(update);
    void view.ready.then(release, release);
    return view;
  } catch (error) {
    release();
    throw error;
  }
}
