// Installed before the generated stylesheet links, including on a cold visit.
(() => {
  const root = document.documentElement;
  const retryParameter = 'anm-style-retry';
  const retryStamp = Date.now().toString(36);
  const originalMedia = new Map();
  const failed = new Set();
  let links;
  let deadline;
  let expired = false;
  let initialize;

  root.dataset.siteStyles = 'loading';

  function stylesheetUrl(link) {
    if (!(link instanceof HTMLLinkElement) || link.rel !== 'stylesheet' || link.disabled ||
        !document.head.contains(link)) return null;
    const url = new URL(link.href);
    const media = originalMedia.get(link) ?? link.media;
    if (url.origin !== location.origin || !/^\/_app\/immutable\/assets\/[^/]+\.css$/.test(url.pathname) ||
        (media && !matchMedia(media).matches)) return null;
    return url;
  }

  function hasStyles(link) {
    // WebKit can expose a CSSStyleSheet with no rules after a failed request.
    try {
      return Boolean(link.sheet?.cssRules.length);
    } catch {
      return false;
    }
  }

  function refresh() {
    if (!links || root.dataset.siteStyles === 'ready') return;
    if (links.every(hasStyles)) {
      for (const [link, media] of originalMedia) link.media = media;
      root.dataset.siteStyles = 'ready';
      clearTimeout(deadline);
      document.removeEventListener('load', onLoad, true);
      document.removeEventListener('error', onError, true);
      initialize?.();
    } else if (expired || links.some(link => failed.has(link))) {
      root.dataset.siteStyles = 'unavailable';
    }
  }

  function retry(link, url) {
    if (url.searchParams.has(retryParameter)) return;
    originalMedia.set(link, link.media);
    // The fallback can paint while this non-render-blocking request is in flight.
    link.media = 'not all';
    // A cached failure may survive a normal reload in WebKit. Each document
    // requests one fresh URL per file; the hashed pathname stays the same.
    url.searchParams.set(retryParameter, retryStamp);
    link.href = url.href;
  }

  function onLoad(event) {
    if (stylesheetUrl(event.target)) refresh();
  }

  function onError(event) {
    const link = event.target;
    const url = stylesheetUrl(link);
    if (!url || (links && !links.includes(link))) return;
    if (url.searchParams.has(retryParameter)) failed.add(link);
    else retry(link, url);
    refresh();
  }

  function finishHead() {
    if (links) return;
    links = [...document.head.querySelectorAll('link[rel="stylesheet"]')].filter(stylesheetUrl);
    deadline = setTimeout(() => {
      expired = true;
      for (const link of links) {
        if (!hasStyles(link)) retry(link, new URL(link.href));
      }
      refresh();
    }, 6000);
    refresh();
  }

  document.addEventListener('load', onLoad, true);
  document.addEventListener('error', onError, true);
  const head = new MutationObserver(() => {
    if (!document.getElementById('site-styles-end')) return;
    head.disconnect();
    finishHead();
  });
  head.observe(document.head, { childList: true });

  window.initializeStyledSite = (callback) => {
    finishHead();
    if (root.dataset.siteStyles === 'ready') callback();
    else initialize = callback;
  };
})();
