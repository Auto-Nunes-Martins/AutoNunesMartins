import type { StandContact } from './standContact';

type Location = { id: string; address: string | null | undefined; map: string | null };

const regularDays = new Map([
  ['Segunda a sexta', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']],
  ['Sábado', ['Saturday']],
]);

/** Use only the published, unconditional opening periods. Preserve the lunch break. */
export function standStructuredData(stand: StandContact, places: Location[], canonical: string) {
  if (stand.isDemo) return null;
  const openingHoursSpecification = stand.hours.flatMap(({ days, time }) => {
    const dayOfWeek = regularDays.get(days);
    if (!dayOfWeek) return [];
    return time.split(' e ').flatMap((slot) => {
      const match = /^([01]\d|2[0-3]):[0-5]\d–([01]\d|2[0-3]):[0-5]\d$/.test(slot);
      if (!match) return [];
      const [opens, closes] = slot.split('–');
      return [{ '@type': 'OpeningHoursSpecification', dayOfWeek, opens, closes }];
    });
  });
  const graph = places.flatMap(({ id, address, map }) => {
    if (!address || !map) return [];
    const [streetAddress, city] = address.split('\n');
    const location = city?.match(/^(\d{4}-\d{3}) (.+)$/);
    if (!location || !streetAddress) return [];
    const url = canonical + '#' + id;
    return [{
      '@type': 'AutoDealer',
      '@id': url,
      name: stand.name,
      url,
      hasMap: map,
      address: {
        '@type': 'PostalAddress',
        streetAddress,
        postalCode: location[1],
        addressLocality: location[2],
        addressCountry: 'PT',
      },
      ...(stand.phone ? { telephone: stand.phone.international } : {}),
      ...(stand.email ? { email: stand.email } : {}),
      ...(openingHoursSpecification.length ? { openingHoursSpecification } : {}),
    }];
  });
  return graph.length ? { '@context': 'https://schema.org', '@graph': graph } : null;
}
