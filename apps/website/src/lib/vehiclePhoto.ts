import { isHomePhotoSpacer } from './homePhotoPriority';
import { catalogPlaceholder } from './localAssets';

type Source = {
  src: string;
  srcset?: string;
  fade?: boolean;
  hideUntilLoaded?: boolean;
  onLoading?: (loading: boolean) => void;
};

// An img error can also occur after the server has started streaming.
// Space out the two attempts so a failed row doesn't restart as one burst.
const retryDelays = [900, 3500];

export function transientPhotoError(node: HTMLImageElement) {
  // Resource Timing may be unavailable, especially for a disconnected client.
  const entry = performance.getEntriesByName?.(node.currentSrc || node.src, 'resource').at(-1) as
    | PerformanceResourceTiming
    | undefined;
  const status = entry?.responseStatus;
  // A 200 on an *error* event means headers arrived, not that the WebP
  // was complete. A truncated stream and a failed revalidation can recover.
  return !status || status === 200 || status === 304 || status === 408 || status >= 500;
}

export function vehiclePhoto(node: HTMLImageElement, initial: Source) {
  let source = initial;
  let failed = false;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let recovery: IntersectionObserver | undefined;
  function stopRecovery() {
    recovery?.disconnect();
    recovery = undefined;
    if (typeof window !== 'undefined') window.removeEventListener('online', resumeCover);
  }
  function resumeCover() {
    if (!recovery || !source.srcset) return;
    stopRecovery();
    failed = false;
    decodeGeneration++;
    setPhotoReady(false);
    source.onLoading?.(true);
    node.setAttribute('srcset', source.srcset.replaceAll('?', `?retry=${++retries}&`));
    node.src = source.src;
  }
  function watchRecovery() {
    if (typeof IntersectionObserver === 'undefined') return;
    // One last attempt on a real return or reconnect, never a polling loop.
    let outside = false;
    recovery = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) outside = true;
        else if (outside) resumeCover();
      }
    });
    recovery.observe(node);
    window.addEventListener('online', resumeCover);
  }
  function cancelRetry() {
    stopRecovery();
    clearTimeout(retryTimer);
    retryTimer = undefined;
    retries = 0;
  }
  let generation = 0;
  let decodeGeneration = 0;
  let transition: Animation | undefined;
  let displayed = node.complete && node.naturalWidth > 0 ? node.currentSrc || node.src : '';
  let restoreSnapshot: (() => void) | undefined;
  function setPhotoReady(ready: boolean) {
    if (source.hideUntilLoaded)
      node.toggleAttribute('data-photo-ready', ready && !isHomePhotoSpacer(node));
  }
  function clearTransition() {
    transition?.cancel();
    transition = undefined;
    restoreSnapshot?.();
    restoreSnapshot = undefined;
  }
  function retainBackground() {
    const parent = node.parentElement;
    if (
      !source.fade ||
      !displayed ||
      !parent ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const properties = [
      'background-image',
      'background-size',
      'background-position',
      'background-repeat',
    ];
    const previous = properties.map((key): [string, string, string] => [
      key,
      parent.style.getPropertyValue(key),
      parent.style.getPropertyPriority(key),
    ]);
    const opacity = node.style.opacity;
    const fit = getComputedStyle(node);
    parent.style.setProperty('background-image', `url(${JSON.stringify(displayed)})`);
    parent.style.setProperty('background-size', fit.objectFit === 'contain' ? 'contain' : 'cover');
    parent.style.setProperty('background-position', fit.objectPosition);
    parent.style.setProperty('background-repeat', 'no-repeat');
    node.style.opacity = '0';
    restoreSnapshot = () => {
      for (const [key, value, priority] of previous) {
        if (value) parent.style.setProperty(key, value, priority);
        else parent.style.removeProperty(key);
      }
      node.style.opacity = opacity;
    };
  }
  async function loaded() {
    const version = generation;
    const decodeVersion = ++decodeGeneration;
    if (node.decode) {
      try {
        await node.decode();
      } catch {
        /* Error handler provides the fallback. */
      }
    }
    if (version !== generation || decodeVersion !== decodeGeneration) return;
    if (node.naturalWidth && !failed && !isHomePhotoSpacer(node)) cancelRetry();
    displayed = node.currentSrc || node.src;
    setPhotoReady(node.naturalWidth > 0);
    source.onLoading?.(false);
    // Fade over the last decoded photo, never the page's light background.
    // No cloned image, source observer or pointer-driven transition is retained.
    if (restoreSnapshot && !transition) {
      node.style.opacity = '1';
      const animation = node.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 220,
        easing: 'cubic-bezier(.22,.61,.36,1)',
      });
      transition = animation;
      void animation.finished
        .then(() => {
          if (transition === animation) clearTransition();
        })
        .catch(() => {});
    }
  }
  function fallback() {
    decodeGeneration++;
    displayed = '';
    setPhotoReady(false);
    clearTransition();
    if (retryTimer !== undefined) return;
    if (failed || source.src === catalogPlaceholder) {
      source.onLoading?.(false);
      return;
    }
    const baseDelay = retryDelays[retries];
    const temporary = source.hideUntilLoaded && source.srcset &&
      source.src.startsWith('/viaturas/') && transientPhotoError(node);
    if (temporary && retries === retryDelays.length) watchRecovery();
    if (baseDelay !== undefined && temporary && source.srcset) {
      const delay = baseDelay * (1 + Math.random());
      // WebKit can replay a failed resource without making a new request.
      // Only the browser sees this bounded attempt number. The photo gateway
      // still verifies and forwards exactly the original version and width.
      retries++;
      const candidates = source.srcset.replaceAll('?', `?retry=${retries}&`);
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        node.setAttribute('srcset', candidates);
      }, delay);
      return;
    }
    source.onLoading?.(false);
    failed = true;
    node.src = catalogPlaceholder;
    node.removeAttribute('srcset');
  }
  node.addEventListener('error', fallback);
  node.addEventListener('load', loaded);
  setPhotoReady(node.complete && node.naturalWidth > 0);
  source.onLoading?.(!node.complete);
  // Loading can finish before hydration installs the error listener.
  if (node.complete && node.naturalWidth === 0) fallback();
  return {
    update(next: Source) {
      if (next.src === source.src && next.srcset === source.srcset) return;
      cancelRetry();
      source = next;
      generation++;
      failed = false;
      clearTransition();
      retainBackground();
      setPhotoReady(false);
      source.onLoading?.(true);
      if (next.srcset) node.setAttribute('srcset', next.srcset);
      else node.removeAttribute('srcset');
      node.src = next.src;
      if (node.complete && node.naturalWidth > 0) void loaded();
    },
    destroy() {
      cancelRetry();
      node.removeEventListener('error', fallback);
      node.removeEventListener('load', loaded);
      generation++;
      clearTransition();
    },
  };
}
