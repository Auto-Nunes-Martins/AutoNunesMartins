import { describe, expect, it } from 'vitest';
import { standContact } from './standContact';
import { standStructuredData } from './standStructuredData';

const url = 'https://stand.example/contactos';
const places = [
  { id: 'principal', address: standContact.address, map: standContact.directionsUrl },
  { id: 'outro', address: standContact.additionalAddress, map: 'https://example.com/stand' },
];

describe('Public stand details', () => {
  it('associates the right map and split opening periods with each physical address', () => {
    const graph = standStructuredData(standContact, places, url)!['@graph'];
    expect(graph).toHaveLength(2);
    for (const [index, place] of places.entries()) {
      const item = graph[index]!;
      expect(item['@type']).toBe('AutoDealer');
      expect(item['@id']).toBe(url + '#' + place.id);
      expect(item.hasMap).toBe(place.map);
      const { streetAddress, postalCode, addressLocality } = item.address;
      expect([streetAddress, postalCode + ' ' + addressLocality].join('\n')).toBe(place.address);
      expect(item.openingHoursSpecification?.map(({ opens, closes }) => [opens, closes])).toEqual([
        ['09:00', '13:00'], ['14:00', '19:00'], ['09:00', '16:00'],
      ]);
      expect(JSON.stringify(item)).not.toMatch(/Sunday|aggregateRating|review/);
    }
  });
  it('omits demonstration data, missing locations and ambiguous opening times', () => {
    expect(standStructuredData({ ...standContact, isDemo: true }, places, url)).toBeNull();
    expect(standStructuredData(standContact, [{ ...places[0]!, address: null }], url)).toBeNull();
    const hours = [{ days: 'Sábado', time: 'Por marcação' }];
    expect(standStructuredData({ ...standContact, hours }, places, url)!['@graph'][0])
      .not.toHaveProperty('openingHoursSpecification');
  });
});
