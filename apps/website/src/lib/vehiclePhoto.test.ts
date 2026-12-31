import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogPlaceholder } from './localAssets';
import { vehiclePhoto } from './vehiclePhoto';

// Exercise real event dispatch without requiring a browser for the action's state.
class ImageNode extends EventTarget {
  src = '/viaturas/car-abcdef123456/photos/0';
  currentSrc = '';
  complete = false;
  naturalWidth = 0;
  attributes = new Map<string, string>();
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  toggleAttribute(name: string, enabled: boolean) {
    if (enabled) this.setAttribute(name, '');
    else this.removeAttribute(name);
  }
  asImage() {
    return this as unknown as HTMLImageElement;
  }
}

describe('vehicle photo fallback', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function cover(status: number) {
    vi.useFakeTimers();
    vi.stubGlobal('performance', { getEntriesByName: () => [{ responseStatus: status }] });
    const node = new ImageNode();
    const src = node.src + '?v=' + 'a'.repeat(64) + '&w=800';
    const srcset = src + ' 800w';
    node.src = src;
    node.setAttribute('srcset', srcset);
    return {
      node,
      src,
      srcset,
      action: vehiclePhoto(node.asImage(), { src, srcset, hideUntilLoaded: true }),
    };
  }

  it('waits for the real mobile cover after its transparent layout spacer loads', () => {
    const node = new ImageNode();
    Object.assign(node, { parentElement: { querySelector: () => ({}) } });
    node.complete = true;
    node.naturalWidth = 3;
    node.currentSrc = 'data:image/svg+xml,%3Csvg%2F%3E';
    const action = vehiclePhoto(node.asImage(), { src: node.src, hideUntilLoaded: true });
    expect(node.attributes.has('data-photo-ready')).toBe(false);
    node.dispatchEvent(new Event('load'));
    expect(node.attributes.has('data-photo-ready')).toBe(false);
    node.currentSrc = node.src;
    node.naturalWidth = 800;
    node.dispatchEvent(new Event('load'));
    expect(node.attributes.has('data-photo-ready')).toBe(true);
    action.destroy();
  });

  it.each([200, 304, 408, 503])('recovers after a failed transfer with HTTP %i', (status) => {
    const { node, src, srcset, action } = cover(status);
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(src);
    expect(node.attributes.get('srcset')).toBe(srcset);
    expect(node.attributes.has('data-photo-ready')).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    node.naturalWidth = 800;
    node.dispatchEvent(new Event('load'));
    expect(node.attributes.has('data-photo-ready')).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    action.destroy();
  });

  it('stops after two spaced cover retries on persistent network failure', () => {
    const { node, src, action } = cover(0);
    for (const [attempt, delay] of [900, 3500].entries()) {
      node.dispatchEvent(new Event('error'));
      vi.advanceTimersByTime(delay - 1);
      expect(vi.getTimerCount()).toBe(1);
      vi.advanceTimersByTime(delay + 1);
      expect(vi.getTimerCount()).toBe(0);
      expect(node.src).toBe(src);
      expect(node.attributes.get('srcset')).toBe(
        src.replace('?', `?retry=${attempt + 1}&`) + ' 800w',
      );
    }
    node.dispatchEvent(new Event('error'));
    expect(vi.getTimerCount()).toBe(0);
    expect(node.src).toBe(catalogPlaceholder);
    action.destroy();
  });

  it('only makes one more recovery attempt after leaving and returning to a failed cover', () => {
    let visible!: (inside: boolean) => void;
    const disconnect = vi.fn();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('IntersectionObserver', class {
      constructor(update: (entries: { isIntersecting: boolean }[]) => void) {
        visible = (inside) => update([{ isIntersecting: inside }]);
      }
      observe() {}
      disconnect = disconnect;
    });
    const { node, src, action } = cover(503);
    for (let i = 0; i < 3; i++) {
      node.dispatchEvent(new Event('error'));
      vi.runAllTimers();
    }
    node.naturalWidth = 720;
    node.dispatchEvent(new Event('load')); // The placeholder is not a successful retry.
    visible(true);
    expect(node.src).toBe(catalogPlaceholder);
    visible(false);
    visible(true);
    expect(node.src).toBe(src);
    expect(node.attributes.get('srcset')).toContain('retry=3&');
    expect(disconnect).toHaveBeenCalledOnce();
    node.naturalWidth = 0;
    node.dispatchEvent(new Event('error'));
    visible(false);
    visible(true);
    window.dispatchEvent(new Event('online'));
    expect(node.src).toBe(catalogPlaceholder);
    expect(vi.getTimerCount()).toBe(0);
    action.destroy();
  });

  it.each([403, 404, 429])('does not retry a known %i', (status) => {
    const { node, action } = cover(status);
    node.dispatchEvent(new Event('error'));
    expect(vi.getTimerCount()).toBe(0);
    expect(node.src).toBe(catalogPlaceholder);
    action.destroy();
  });

  it('abandons pending retries on source change or removal', () => {
    const { node, action, srcset } = cover(503);
    node.dispatchEvent(new Event('error'));
    action.update({ src: '/viaturas/other/photos/0', srcset, hideUntilLoaded: true });
    expect(vi.getTimerCount()).toBe(0);
    node.dispatchEvent(new Event('error'));
    expect(vi.getTimerCount()).toBe(1);
    action.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  function fadingImage() {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('getComputedStyle', () => ({ objectFit: 'cover', objectPosition: '50% 50%' }));
    const background = new Map<string, string>();
    const parentElement = {
      style: {
        getPropertyValue: (key: string) => background.get(key) ?? '',
        getPropertyPriority: () => '',
        setProperty: (key: string, value: string) => background.set(key, value),
        removeProperty: (key: string) => background.delete(key),
      },
    };
    const cancel = vi.fn();
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const animate = vi.fn(() => ({ cancel, finished }));
    const node = Object.assign(new ImageNode(), {
      animate,
      parentElement,
      style: { opacity: '' },
      complete: true,
      naturalWidth: 800,
    });
    return { node, background, cancel, animate, finish, finished };
  }

  it('dissolves over the previous decoded photo without exposing the page background', async () => {
    const { node, background, animate, finish, finished } = fadingImage();
    const action = vehiclePhoto(node.asImage(), { src: node.src, fade: true });
    const previous = node.src;
    node.complete = false;
    action.update({ src: '/next.webp', fade: true });
    expect(background.get('background-image')).toContain(previous);
    expect(node.style.opacity).toBe('0');
    node.dispatchEvent(new Event('load'));
    expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], expect.any(Object));
    expect(node.style.opacity).toBe('1');
    finish();
    await finished;
    expect(background.size).toBe(0);
    expect(node.style.opacity).toBe('');
    action.destroy();
  });

  it('never starts a stale fade after rapid selection and teardown', async () => {
    const { node, animate, background } = fadingImage();
    let finish!: () => void;
    const decoding = new Promise<void>((resolve) => {
      finish = resolve;
    });
    Object.assign(node, { decode: () => decoding });
    const action = vehiclePhoto(node.asImage(), { src: node.src, fade: true });
    node.complete = false;
    node.dispatchEvent(new Event('load'));
    action.update({ src: '/next.webp', fade: true });
    node.dispatchEvent(new Event('load'));
    action.destroy();
    finish();
    await decoding;
    expect(animate).not.toHaveBeenCalled();
    expect(background.size).toBe(0);
    expect(node.style.opacity).toBe('');
  });
  it('reports pending downloads and clears loading on completion or failure', () => {
    const node = new ImageNode();
    const states: boolean[] = [];
    const onLoading = (loading: boolean) => states.push(loading);
    const action = vehiclePhoto(node.asImage(), { src: node.src, onLoading });
    expect(states).toEqual([true]);
    node.dispatchEvent(new Event('load'));
    expect(states.at(-1)).toBe(false);
    action.update({ src: '/next.webp', onLoading });
    expect(states.at(-1)).toBe(true);
    node.dispatchEvent(new Event('error'));
    expect(states.at(-1)).toBe(false);
    action.destroy();
  });

  it('does not let an older decode hide the next photo loading state', async () => {
    let finishDecode!: () => void;
    const decoding = new Promise<void>((resolve) => {
      finishDecode = resolve;
    });
    const node = Object.assign(new ImageNode(), { decode: () => decoding });
    const states: boolean[] = [];
    const onLoading = (loading: boolean) => states.push(loading);
    const action = vehiclePhoto(node.asImage(), { src: node.src, onLoading });
    node.dispatchEvent(new Event('load'));
    action.update({ src: '/next.webp', onLoading });
    finishDecode();
    await decoding;
    expect(states).toEqual([true, true]);
    node.dispatchEvent(new Event('load'));
    await decoding;
    expect(states.at(-1)).toBe(false);
    action.destroy();
  });

  it('keeps the normal placeholder for a vehicle without photos', () => {
    const node = new ImageNode();
    node.src = catalogPlaceholder;
    const action = vehiclePhoto(node.asImage(), { src: node.src });
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(catalogPlaceholder);
    action.destroy();
  });

  it('replaces a failed photo, clears competing srcset and avoids retry loops', () => {
    const node = new ImageNode();
    node.setAttribute('srcset', '/unavailable.webp 640w');
    vehiclePhoto(node.asImage(), { src: node.src, srcset: '/unavailable.webp 640w' });
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(catalogPlaceholder);
    expect(node.attributes.has('srcset')).toBe(false);
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(catalogPlaceholder);
  });

  it('handles a failure that happened before hydration', () => {
    const node = new ImageNode();
    node.complete = true;
    vehiclePhoto(node.asImage(), { src: node.src });
    expect(node.src).toBe(catalogPlaceholder);
  });

  it('hides a pending or broken card photo and reveals the decoded replacement', () => {
    const node = Object.assign(new ImageNode(), { complete: true, naturalWidth: 800 });
    const action = vehiclePhoto(node.asImage(), { src: node.src, hideUntilLoaded: true });
    expect(node.attributes.has('data-photo-ready')).toBe(true);

    node.complete = false;
    action.update({ src: '/next.webp', hideUntilLoaded: true });
    expect(node.attributes.has('data-photo-ready')).toBe(false);
    node.naturalWidth = 0;
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(catalogPlaceholder);
    expect(node.attributes.has('data-photo-ready')).toBe(false);

    node.naturalWidth = 320;
    node.dispatchEvent(new Event('load'));
    expect(node.attributes.has('data-photo-ready')).toBe(true);
    action.destroy();
  });

  it('keeps successfully loaded photos', () => {
    const node = new ImageNode();
    node.complete = true;
    node.naturalWidth = 1200;
    const src = node.src;
    vehiclePhoto(node.asImage(), { src });
    expect(node.src).toBe(src);
  });

  it('recovers on a new vehicle/gallery source and restores responsive candidates', () => {
    const node = new ImageNode();
    const initial = { src: node.src };
    const action = vehiclePhoto(node.asImage(), initial);
    node.dispatchEvent(new Event('error'));
    action.update({ ...initial });
    expect(node.src).toBe(catalogPlaceholder);
    action.update({ src: '/next.webp', srcset: '/next-large.webp 1280w' });
    expect(node.src).toBe('/next.webp');
    expect(node.attributes.get('srcset')).toBe('/next-large.webp 1280w');
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe(catalogPlaceholder);
    action.update({ src: '/third.jpg' });
    expect(node.src).toBe('/third.jpg');
    action.destroy();
    node.dispatchEvent(new Event('error'));
    expect(node.src).toBe('/third.jpg');
  });
});
