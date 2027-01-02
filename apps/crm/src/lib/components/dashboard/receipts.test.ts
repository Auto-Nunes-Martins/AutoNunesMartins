import { describe, it, expect } from 'vitest';
import { receiptsFor } from './receipts';

describe('receipts for sales made in the report period', () => {
  const keys = ['2025-12', '2026-01', '2026-02'];
  const chart = {
    monthKeys: keys,
    received: [500.5, 0.1, 0.2],
    due: [0, 0.3, 0],
    unreviewed: [1, 0, 0],
  };
  it('sums cents and follows the selected sale months', () => {
    expect(receiptsFor(chart, keys.slice(1))).toEqual({
      received: 0.3,
      due: 0.3,
      share: 0.5,
      unreviewed: 0,
    });
    expect(receiptsFor(chart, keys.slice(-1))?.share).toBe(1);
  });
  it('keeps credits, trade-ins and sale prices separate from cash still due', () => {
    const complete = {
      ...chart,
      tradeIns: [0, 20.02, 30.05],
      credits: [0, 0, 1.27],
      unreviewedValue: [17250, 0, 0],
    };
    const ledger = receiptsFor(complete, keys.slice(1));
    expect(ledger).toMatchObject({
      share: null,
      tradeIns: 50.07,
      credits: 1.27,
      unreviewedValue: 0,
    });
    expect(ledger?.due).toBe(receiptsFor(chart, keys.slice(1))?.due);
    expect(receiptsFor(complete, keys)?.unreviewedValue).toBe(17250);
    expect(receiptsFor({ ...complete, credits: [0] }, keys.slice(1))?.credits).toBeUndefined();
  });
  it('does not imply a fully paid balance for unreviewed sales or an empty book', () => {
    expect(receiptsFor(chart, keys)).toEqual({
      received: 500.8,
      due: 0.3,
      share: null,
      unreviewed: 1,
    });
    expect(
      receiptsFor({ ...chart, received: [0], unreviewed: [0] }, ['2025-12'])?.share,
    ).toBeNull();
  });
  it('does not report missing information as zero', () => {
    expect(receiptsFor({ monthKeys: keys }, keys)).toBeNull();
    expect(receiptsFor(chart, ['2026-03'])).toBeNull();
    expect(receiptsFor({ ...chart, due: [0] }, keys)).toBeNull();
  });
});
