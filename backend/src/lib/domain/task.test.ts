import { describe, expect, it } from 'vitest';
import { periodsUntilNextOccurrence, shiftRecurrence } from './task.js';

describe('shiftRecurrence', () => {
  it('NONE returns same date (cloned)', () => {
    const d = new Date('2026-05-20T10:00:00Z');
    const r = shiftRecurrence(d, 'NONE');
    expect(r.toISOString()).toBe(d.toISOString());
    expect(r).not.toBe(d);
  });

  it('WEEKLY shifts by seven days', () => {
    const r = shiftRecurrence(new Date('2026-05-20T10:00:00Z'), 'WEEKLY');
    expect(r.toISOString().slice(0, 10)).toBe('2026-05-27');
  });

  it('WEEKLY crosses month boundary correctly', () => {
    const r = shiftRecurrence(new Date('2026-05-28T10:00:00Z'), 'WEEKLY');
    expect(r.toISOString().slice(0, 10)).toBe('2026-06-04');
  });

  it('MONTHLY shifts by one month', () => {
    const r = shiftRecurrence(new Date('2026-05-20T10:00:00Z'), 'MONTHLY');
    expect(r.toISOString().slice(0, 10)).toBe('2026-06-20');
  });

  it('MONTHLY on Jan 31 clamps to Feb 28 in non-leap year', () => {
    const r = shiftRecurrence(new Date('2026-01-31T10:00:00Z'), 'MONTHLY');
    expect(r.toISOString().slice(0, 10)).toBe('2026-02-28');
  });

  it('MONTHLY on Jan 31 clamps to Feb 29 in leap year', () => {
    const r = shiftRecurrence(new Date('2028-01-31T10:00:00Z'), 'MONTHLY');
    expect(r.toISOString().slice(0, 10)).toBe('2028-02-29');
  });

  it('ANNUAL shifts by one year', () => {
    const r = shiftRecurrence(new Date('2026-05-20T10:00:00Z'), 'ANNUAL');
    expect(r.toISOString().slice(0, 10)).toBe('2027-05-20');
  });

  it('ANNUAL on Feb 29 leap year clamps to Feb 28 next year', () => {
    const r = shiftRecurrence(new Date('2028-02-29T10:00:00Z'), 'ANNUAL');
    expect(r.toISOString().slice(0, 10)).toBe('2029-02-28');
  });
});

describe('periodsUntilNextOccurrence', () => {
  it('keeps the original month-end anchor when skipping expired cycles', () => {
    const due = new Date(2026, 0, 31);
    const periods = periodsUntilNextOccurrence(due, 'MONTHLY', new Date(2026, 3, 30, 12));
    expect(shiftRecurrence(due, 'MONTHLY', periods)).toEqual(new Date(2026, 4, 31));
  });

  it('uses the next annual cycle when finishing ahead of the scheduled day', () => {
    const due = new Date(2028, 1, 29);
    const periods = periodsUntilNextOccurrence(due, 'ANNUAL', new Date(2028, 1, 12));
    expect(shiftRecurrence(due, 'ANNUAL', periods)).toEqual(new Date(2029, 1, 28));
  });
});
