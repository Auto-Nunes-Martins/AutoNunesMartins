import { describe, expect, it } from 'vitest';
import { compactNavProgress } from './hybridNav';

describe('compact navbar scroll arrival', () => {
  it('tracks the lower edge of the hero independently of the company figures', () => {
    expect(compactNavProgress(1035, 1216, 1000)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(1036, 1216, 1000)).toEqual({ pinned: true, progress: 0 });
    expect(compactNavProgress(1037, 1216, 1000).progress).toBeGreaterThan(0);
    expect(compactNavProgress(1126, 1216, 1000).progress).toBe(0.5);
    expect(compactNavProgress(1215, 1216, 1000).progress).toBeLessThan(1);
    expect(compactNavProgress(1216, 1216, 1000).progress).toBe(1);
  });
  it('preserves the original start and end for a shorter hero', () => {
    expect(compactNavProgress(819, 1000, 1000)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(820, 1000, 1000)).toEqual({ pinned: true, progress: 0 });
    expect(compactNavProgress(910, 1000, 1000).progress).toBe(0.5);
    expect(compactNavProgress(999, 1000, 1000).progress).toBeLessThan(1);
    expect(compactNavProgress(1000, 1000, 1000).progress).toBe(1);
  });
  it('is reversible and independent of direction and initialization', () => {
    const positions = [1035, 1060, 1126, 1150, 1216];
    const forward = positions.map((y) => compactNavProgress(y, 1216, 1000));
    expect([...positions].reverse().map((y) => compactNavProgress(y, 1216, 1000))).toEqual(
      [...forward].reverse(),
    );
  });
  it('bounds the range on short and tall screens', () => {
    expect(compactNavProgress(950, 1000, 400).progress).toBe(0.5);
    expect(compactNavProgress(910, 1000, 1800).progress).toBe(0.5);
  });
  it('keeps the normal navbar at the document top', () => {
    expect(compactNavProgress(0, 80, 900)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(99, 80, 900).pinned).toBe(false);
    expect(compactNavProgress(100, 80, 900).pinned).toBe(true);
  });
});
