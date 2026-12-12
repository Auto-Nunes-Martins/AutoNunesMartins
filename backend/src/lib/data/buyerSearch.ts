import { parseBuyerQuery } from '@anm/types';
import { Prisma } from '@prisma/client';

// Rank the complete directory before limiting results to the first 50 buyers.
export function buyerSearchSql(input: string) {
  const { kind, value } = parseBuyerQuery(input);
  const combiningMarks = '[\u0300-\u036f]';
  const name = Prisma.sql`regexp_replace(lower(regexp_replace(normalize(trim(c.name), NFD), ${combiningMarks}, '', 'g')), '[[:space:]]+', ' ', 'g')`;
  const phone = Prisma.sql`regexp_replace(regexp_replace(c.phone, '[^0-9]', '', 'g'), '^00', '')`;
  const national = Prisma.sql`regexp_replace(${phone}, '^351([0-9]{9})$', '\\1')`;
  const fields =
    kind === 'name'
      ? [name]
      : kind === 'email'
        ? [Prisma.sql`lower(c.email)`]
        : kind === 'nif'
          ? [Prisma.sql`c.nif`]
          : kind === 'phone'
            ? [phone]
            : [Prisma.sql`c.nif`, phone, national];
  const surname =
    kind === 'name' && value.length > 1
      ? Prisma.sql`WHEN strpos(${name}, ${' ' + value}) > 0 THEN 2`
      : Prisma.empty;
  return Prisma.sql`
    WITH ranked AS (
      SELECT c.id, c.name, c.phone, c.email, c.nif, CASE
        WHEN ${Prisma.join(
          fields.map((field) => Prisma.sql`${field} = ${value}`),
          ' OR ',
        )} THEN 0
        WHEN ${Prisma.join(
          fields.map((field) => Prisma.sql`starts_with(${field}, ${value})`),
          ' OR ',
        )} THEN 1
        ${surname} END AS priority
      FROM "Customer" c
      WHERE ${value}::text <> ''
    ), matches AS (
      SELECT *, (COUNT(*) OVER ())::int AS total FROM ranked WHERE priority IS NOT NULL
      ORDER BY priority, name, id LIMIT 50
    )
    SELECT m.id, m.name, m.phone, m.email, m.nif, m.total,
      json_build_object('sales', (SELECT COUNT(*) FROM "Sale" s WHERE s."customerId" = m.id AND s."cancelledAt" IS NULL)) AS "_count"
    FROM matches m ORDER BY m.priority, m.name, m.id`;
}
