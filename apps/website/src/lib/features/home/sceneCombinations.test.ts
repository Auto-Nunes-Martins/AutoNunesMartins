import { describe, expect, it } from 'vitest';
import { facade2 } from '$lib/localPhotos';
import { heroBackdrop } from './hero/heroBackdrops';
import { roadScenes } from './roadScenes';
import { cornerFacade } from './sceneCombinations';

describe('shared facade backgrounds', () => {
  it('uses the glazed corner on both sections with independent phone and desktop framing', () => {
    expect(cornerFacade).toMatchObject({ ...facade2, slug: 'esquina', width: 1024, height: 768 });
    expect(heroBackdrop).toEqual({ ...cornerFacade, focus: '50% 59%', mobileFocus: '22% 50%' });
  });

  it('retains the independent AVIF and WebP responsive sources', () => {
    for (const width of [480, 640, 1024]) {
      expect(cornerFacade.avifSrcset).toContain(`facade-2-${width}.avif`);
      expect(cornerFacade.srcset).toContain(`facade-2-${width}.webp`);
    }
  });

  it('retains the independent service and catalogue photos', () => {
    for (const option of roadScenes.hero) {
      expect(option.avifDesktop).toBeTruthy();
      expect(option.avifPortrait).toBe(option.avifDesktop);
      expect(option.avifDesktop).not.toBe(option.src);
    }
    expect(roadScenes.catalog.width).toBeLessThan(roadScenes.catalog.height);
    for (const strip of roadScenes.pause) expect(strip.width).toBe(3 * strip.height);
  });
});
