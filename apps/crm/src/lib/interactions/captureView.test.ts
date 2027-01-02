import { afterEach, expect, it, vi } from 'vitest';
import { captureView } from './captureView';

function region() {
  return {
    style: { minHeight: '12rem' },
    getBoundingClientRect: () => ({ height: 2412.25 }),
  } as HTMLElement;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('holds the previous extent through both snapshots and releases it before the motion ends', async () => {
  const panel = region();
  const update = vi.fn(async () => {
    expect(panel.style.minHeight).toBe('2413px');
  });
  vi.stubGlobal('document', {
    startViewTransition: (change: typeof update) => ({ ready: change() }),
  });
  const motion = captureView(panel, update);
  expect(panel.style.minHeight).toBe('2413px');
  await motion.ready;
  expect(panel.style.minHeight).toBe('12rem');
  expect(update).toHaveBeenCalledOnce();
});

it('a skipped capture cannot release a newer one on the same panel', async () => {
  const panel = region();
  const update = async () => {};
  let skip!: () => void;
  let finish!: () => void;
  const initial = new Promise<void>((_, reject) => {
    skip = () => reject(new Error('Skipped'));
  });
  const next = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const startViewTransition = vi
    .fn()
    .mockReturnValueOnce({ ready: initial })
    .mockReturnValueOnce({ ready: next });
  vi.stubGlobal('document', { startViewTransition });
  captureView(panel, update);
  skip();
  captureView(panel, update);
  await initial.catch(() => {});
  expect(panel.style.minHeight).toBe('2413px');
  finish();
  await next;
  expect(panel.style.minHeight).toBe('12rem');
});

it('restores the original style if a capture is skipped or cannot start', async () => {
  const panel = region();
  const update = async () => {};
  const startViewTransition = vi
    .fn()
    .mockReturnValueOnce({ ready: Promise.reject(new Error('Skip')) })
    .mockImplementationOnce(() => {
      throw new Error('Unavailable');
    });
  vi.stubGlobal('document', { startViewTransition });
  await expect(captureView(panel, update).ready).rejects.toThrow('Skip');
  expect(panel.style.minHeight).toBe('12rem');
  expect(() => captureView(panel, update)).toThrow('Unavailable');
  expect(panel.style.minHeight).toBe('12rem');
});
