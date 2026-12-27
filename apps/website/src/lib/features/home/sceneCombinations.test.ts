import { describe, expect, it } from 'vitest';
import { roadScenes } from './roadScenes';
import { backgroundCycle, concepts, sections, same } from './sceneCombinations';

describe('homepage background preview', () => {
  const themes = ['Serra', 'Ponte', 'Luz e sombra'];
  it('uses four distinct photographs in each synchronized theme, in the chosen order', () => {
    expect(concepts.map(item => item.name)).toEqual(themes);
    expect(backgroundCycle).toHaveLength(themes.length);
    backgroundCycle.forEach((selection, i) => {
      const photos = sections.map(key => roadScenes[key][selection[key]]!);
      expect(photos.map(item => item.name)).toEqual(sections.map(() => themes[i]));
      expect(new Set(photos.map(item => item.src)).size).toBe(4);
    });
  });

  it('only offers the three complete themes and keeps the contact treatment', () => {
    for (const section of sections) {
      expect(roadScenes[section].map(item => item.name)).toEqual(themes);
    }
    const original = roadScenes.visit[0]!.theme;
    expect(original).toBeDefined();
    for (const option of roadScenes.visit) expect(option.theme).toBe(original);
  });

  it('supplies a lighter hero with a WebP fallback and crops for each section', () => {
    for (const option of roadScenes.hero) {
      expect(option.avifDesktop).toBeTruthy();
      expect(option.avifPortrait).toBe(option.avifDesktop);
      expect(option.avifDesktop).not.toBe(option.src);
    }
    for (const option of roadScenes.visit) {
      expect(option.portraitAspectRatio).toBe(option.width / option.height);
    }
    expect(roadScenes.catalog.every(photo => photo.width < photo.height)).toBe(true);
    for (const strip of roadScenes.pause) expect(strip.width).toBe(3 * strip.height);
  });

  it('identifies each full theme and distinguishes a partial change', () => {
    for (const selection of backgroundCycle) {
      expect(same(selection, { ...selection })).toBe(true);
      for (const key of sections) {
        expect(same(selection, { ...selection, [key]: (selection[key] + 1) % themes.length })).toBe(false);
      }
    }
  });
});
