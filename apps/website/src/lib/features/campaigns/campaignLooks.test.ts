import { describe, expect, it } from 'vitest';
import { adjacentLook, campaignLook, campaignLooks } from './campaignLooks';

describe('campaign card preview', () => {
  it('only accepts the five available card styles, with a safe default for old links', () => {
    const ids = campaignLooks.map(({ id }) => id);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(campaignLook(id)).toBe(id);
    for (const unknown of [null, undefined, 'prazo', 'serra', 'edicao', 'jante', 'original', '']) {
      expect(campaignLook(unknown)).toBe('bilhete');
    }
  });

  it('cycles in either direction without changing the order', () => {
    let current: ReturnType<typeof campaignLook> = campaignLooks[0].id;
    for (const look of campaignLooks) {
      expect(current).toBe(look.id);
      const next = adjacentLook(current, 1);
      expect(adjacentLook(next, -1)).toBe(current);
      current = next;
    }
    expect(current).toBe(campaignLooks[0].id);
  });
});
