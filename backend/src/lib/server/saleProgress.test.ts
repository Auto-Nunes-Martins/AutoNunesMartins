import { describe, expect, it } from 'vitest';
import { balanceGroup, collectionsFor } from './saleProgress.js';

describe('balances for the active sales list', () => {
  it('separates credit and unreviewed cases from sums still due', () => {
    const rows = [1221, -4900, 0, null, 4].map((remaining) => ({ progress: { remaining } }));
    expect(collectionsFor(rows)).toEqual({
      amountDue: '12.25',
      count: { DUE: 2, CREDIT: 1, SETTLED: 1, UNVERIFIED: 1 },
    });
    expect(balanceGroup(undefined)).toBe('UNVERIFIED');
    expect(collectionsFor([{}, {}]).amountDue).toBeNull();
    expect(collectionsFor([]).amountDue).toBeNull();
    expect(collectionsFor([{ progress: { remaining: 0 } }]).amountDue).toBe('0.00');
  });
});
