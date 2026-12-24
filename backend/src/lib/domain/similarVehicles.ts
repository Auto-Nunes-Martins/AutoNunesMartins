import { publicSpecificationsSchema } from '@anm/types';

// Keep price, internal notes and commercial data out of the ranking inputs.
type Candidate = {
  publicSlug: string | null;
  brand: string;
  model: string;
  year: number;
  fuel: string;
  publicSpecifications: unknown;
};

const normalize = (text?: string) => text?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
const attributes = (row: Candidate) => {
  const specs = publicSpecificationsSchema.safeParse(row.publicSpecifications).data;
  return {
    brand: normalize(row.brand),
    model: normalize(row.model),
    category: normalize(specs?.category),
    seats: specs?.seats,
    power: specs?.powerHp,
  };
};

export function similarVehicleSlugs(source: Candidate, candidates: Candidate[]) {
  const current = attributes(source);
  const ranked = candidates.flatMap((row) => {
    if (!row.publicSlug || row.publicSlug === source.publicSlug) return [];
    const other = attributes(row);
    const brand = !!current.brand && current.brand === other.brand;
    return [
      {
        slug: row.publicSlug,
        model: brand && !!current.model && current.model === other.model,
        category: !!current.category && current.category === other.category,
        seats: !!current.seats && current.seats === other.seats,
        brand,
        hasBodyAndSeats: !!other.category && !!other.seats,
        powerGap: current.power && other.power ? Math.abs(current.power - other.power) : Infinity,
        yearGap: Math.abs(source.year - row.year),
        fuel: source.fuel === row.fuel,
      },
    ];
  });
  // Only fall back when the data is incomplete. A known mismatch is not missing data.
  const fallback =
    !current.category || !current.seats || !ranked.some((v) => !v.model && v.hasBodyAndSeats);
  ranked.sort(
    (a, b) =>
      Number(b.model) - Number(a.model) ||
      Number(b.category) - Number(a.category) ||
      Number(b.seats) - Number(a.seats) ||
      (fallback && !a.model ? Number(b.brand) - Number(a.brand) || a.powerGap - b.powerGap : 0) ||
      a.yearGap - b.yearGap ||
      Number(b.fuel) - Number(a.fuel) ||
      a.slug.localeCompare(b.slug),
  );
  return [...new Set(ranked.map((row) => row.slug))].slice(0, 5);
}
