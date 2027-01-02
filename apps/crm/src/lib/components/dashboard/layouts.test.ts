import { describe, expect, it } from 'vitest';
import { layouts, layoutsFor, layoutCookie, resolveLayout } from './layouts';
import { upcomingWeek } from './week';
import { salesScenario } from './salesScenario';

describe('Dashboard layouts', () => {
  it('only accepts the six known presentation ids from a saved preference', () => {
    expect(layouts).toHaveLength(6);
    expect(new Set(layouts.map((d) => d.id)).size).toBe(6);
    for (const layout of layouts) {
      expect(resolveLayout(layout.id)).toBe(layout);
      expect([...layout.blocks].sort()).toEqual(['business', 'day', 'operations']);
    }
    for (const key of [undefined, '', '__proto__', 'Panorama', 'agenda; Path=/', 'future'])
      expect(resolveLayout(key).id).toBe('original');
    expect(layoutCookie('user/a')).not.toBe(layoutCookie('user/b'));
    expect(layoutCookie('user/a')).not.toMatch(/[ /;]/);
  });
  it('keeps the personal choices distinct and recognises preferences saved with a different scope', () => {
    expect(layoutsFor(true).map(({ id }) => id)).toEqual([
      'original',
      'panorama',
      'agenda',
      'galeria',
    ]);
    for (const { id } of layouts) {
      expect(resolveLayout(id, true).id).toBe(['cockpit', 'pulso'].includes(id) ? 'original' : id);
      expect(resolveLayout(id, false).id).toBe(id);
    }
  });
  it('starts on the Lisbon calendar day even across clock changes and New Year', () => {
    const days = (iso: string) => upcomingWeek(new Date(iso)).map((d) => d.day);
    expect(days('2026-03-28T23:40:00Z')).toEqual([
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
      '2026-03-31',
      '2026-04-01',
      '2026-04-02',
      '2026-04-03',
    ]);
    expect(days('2026-03-29T23:40:00Z')[0]).toBe('2026-03-30');
    expect(days('2026-10-24T23:40:00Z')[0]).toBe('2026-10-25');
    expect(days('2026-10-25T23:40:00Z')[0]).toBe('2026-10-25');
    expect(days('2026-12-30T23:40:00Z').at(-1)).toBe('2027-01-05');
  });
});
describe('Cockpit sales simulator', () => {
  it('matches the actual result even when a cent cannot be divided evenly', () => {
    const real = { count: 3, profit: 100, expenses: 100 };
    expect(salesScenario(real, 3)).toMatchObject({ net: 0, quantity: 3, target: 3 });
    expect(salesScenario(real, 2)?.net).toBe(-33.33);
    expect(salesScenario(real, 4)?.net).toBe(33.33);
    expect(salesScenario({ ...real, expenses: 100.01 }, 3)?.target).toBe(4);
  });
  it('does not imply a recovery from selling more vehicles at a loss or with unknown unit profit', () => {
    const loss = { count: 1, profit: -440, expenses: 123 };
    expect(salesScenario({ ...loss, count: 0 }, 2)).toBeNull();
    expect(salesScenario(loss, 2)).toMatchObject({ target: null, net: -1003 });
    expect(salesScenario({ ...loss, profit: 0 }, 1)?.target).toBeNull();
    expect(salesScenario(loss, -3)).toMatchObject({ quantity: 0, net: -123 });
    expect(salesScenario(loss, 99)).toMatchObject({ quantity: 10, limit: 10 });
  });
});
