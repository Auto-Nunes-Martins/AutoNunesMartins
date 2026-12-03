import { describe, expect, it } from 'vitest';
import { compactNavProgress } from './hybridNav';

describe('compact navbar scroll arrival', () => {
  it('starts on the top edge of the statistics section with the original entrance distance', () => {
    const statsTop = 1036;
    expect(compactNavProgress(1035, 1000, 1000, statsTop)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(1036, 1000, 1000, statsTop)).toEqual({ pinned: true, progress: 0 });
    expect(compactNavProgress(1037, 1000, 1000, statsTop).progress).toBeGreaterThan(0);
    expect(compactNavProgress(1126, 1000, 1000, statsTop).progress).toBe(0.5);
    expect(compactNavProgress(1215, 1000, 1000, statsTop).progress).toBeLessThan(1);
    expect(compactNavProgress(1216, 1000, 1000, statsTop).progress).toBe(1);
  });
  it('uses the original start and end on mobile', () => {
    expect(compactNavProgress(819, 1000, 1000)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(820, 1000, 1000)).toEqual({ pinned: true, progress: 0 });
    expect(compactNavProgress(910, 1000, 1000).progress).toBe(0.5);
    expect(compactNavProgress(999, 1000, 1000).progress).toBeLessThan(1);
    expect(compactNavProgress(1000, 1000, 1000).progress).toBe(1);
  });
  it('is reversible and independent of direction and initialization', () => {
    const positions = [1035, 1060, 1126, 1150, 1216];
    const forward = positions.map((y) => compactNavProgress(y, 1000, 1000, 1036));
    expect([...positions].reverse().map((y) => compactNavProgress(y, 1000, 1000, 1036))).toEqual(
      [...forward].reverse(),
    );
  });
  it('bounds the range on short and tall screens', () => {
    expect(compactNavProgress(1050, 1000, 400, 1000).progress).toBe(0.5);
    expect(compactNavProgress(1090, 1000, 1800, 1000).progress).toBe(0.5);
  });
  it('keeps the normal navbar at the document top', () => {
    expect(compactNavProgress(0, 80, 900)).toEqual({ pinned: false, progress: 0 });
    expect(compactNavProgress(99, 80, 900).pinned).toBe(false);
    expect(compactNavProgress(100, 80, 900).pinned).toBe(true);
  });
});
