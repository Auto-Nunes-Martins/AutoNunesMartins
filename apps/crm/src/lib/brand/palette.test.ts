import { describe, expect, it } from 'vitest';
import { contrast, palette, themeSheet, type Dealership } from './palette';

const sample: Dealership = {
  name: 'Via Alta',
  primary: '#ffb620',
  secondary: '#444a80',
  light: { logo: '/light.svg' },
  dark: { logo: '/night.svg' },
};

describe('CRM brand palette', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`keeps actions, text, statuses and focus legible in ${mode} mode`, () => {
      for (const colors of [
        sample,
        { primary: '#e30613', secondary: '#596885' },
        { primary: '#000000' },
        { primary: '#ffffff' },
        { primary: '#777777' },
        { primary: '#30ddc2', secondary: '#ffff00' },
      ]) {
        const p = palette(colors, mode);
        for (const key of ['--action', '--action-hover', '--action-pressed'] as const) {
          expect(contrast(p[key], p['--action-ink']), key).toBeGreaterThanOrEqual(4.5);
        }
        for (const plane of [
          p['--color-bg-0'],
          p['--color-bg-1'],
          p['--color-bg-2'],
          p['--color-bg-3'],
        ]) {
          for (const key of [
            '--color-text',
            '--color-text-muted',
            '--color-text-faint',
            '--brand-text',
            '--color-success',
            '--color-warning',
            '--color-danger',
            '--color-info',
          ] as const) {
            expect(contrast(p[key], plane), key).toBeGreaterThanOrEqual(4.5);
          }
          for (const key of [
            '--brand-focus',
            '--action-edge',
            '--graphic-a',
            '--graphic-b',
            '--graphic-c',
          ] as const) {
            expect(contrast(p[key], plane), key).toBeGreaterThanOrEqual(3);
          }
        }
        expect(contrast(p['--island-ink'], p['--island'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p['--brand-bright'], p['--night-plate'])).toBeGreaterThanOrEqual(4.5);
        expect(
          new Set([p['--color-danger'], p['--color-warning'], p['--color-success']]).size,
        ).toBe(3);
      }
    });
  }

  it('scopes both schemes to the active theme and separates brand and destructive actions', () => {
    const css = themeSheet(sample);
    expect(css.match(/:root\[data-theme=/g)).toHaveLength(2);
    expect(css).toContain(':root[data-theme="light"]{color-scheme:light;');
    expect(css).toContain(':root[data-theme="dark"]{color-scheme:dark;');
    expect(css).not.toContain('#e30613');
    const day = palette(sample, 'light');
    expect(day['--color-danger']).not.toBe(day['--brand-text']);
    expect(day['--action-ink']).not.toBe('#ffffff');
    expect(day['--graphic-a']).not.toBe(day['--graphic-b']);
  });

  it('rejects invalid colour values before constructing a stylesheet', () => {
    expect(() => themeSheet({ ...sample, primary: 'red' })).toThrow(/RRGGBB/);
    expect(() => themeSheet({ ...sample, secondary: '#567b00;' })).toThrow(/RRGGBB/);
  });
});
