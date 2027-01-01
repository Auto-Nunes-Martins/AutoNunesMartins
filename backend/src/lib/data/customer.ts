import { Prisma, type PrismaClient } from '@prisma/client';

type TxClient = PrismaClient | Prisma.TransactionClient;

export interface ListCustomersParams {
  q?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'name' | 'createdAt' | 'lastContactDate';
  sortDir?: 'asc' | 'desc';
  scope?: 'requests' | 'delivery';
  context?: '1';
}

// Page IDs before loading relationships. Search, counts and exports use the
// same whole-directory filter. Only the explicit customerId links are valid.
export function customerDirectoryQuery(params: ListCustomersParams, offset: number, limit: number) {
  const q = params.q?.trim() || '';
  const terms: Prisma.Sql[] = [];
  if (q) {
    const cleaned = q
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ');
    const marks = '[\u0300-\u036f]';
    const name = Prisma.sql`regexp_replace(lower(regexp_replace(normalize(trim(c.name), NFD), ${marks}, '', 'g')), '[[:space:]]+', ' ', 'g')`;
    const fields = [
      Prisma.sql`strpos(lower(c.email),lower(${q}))>0`,
      Prisma.sql`strpos(c.nif,${q})>0`,
      Prisma.sql`strpos(c.phone,${q})>0`,
    ];
    if (cleaned) fields.push(Prisma.sql`strpos(${name},${cleaned})>0`);
    const digits = q.replace(/[+()\s.-]/g, '');
    if (/^\d+$/.test(digits)) {
      fields.push(Prisma.sql`strpos(regexp_replace(c.phone,'[^0-9]','','g'),${digits})>0`);
      if (digits !== q) fields.push(Prisma.sql`strpos(c.nif,${digits})>0`);
    }
    terms.push(Prisma.sql`(${Prisma.join(fields, ' OR ')})`);
  }
  if (params.scope === 'delivery')
    terms.push(
      Prisma.sql`EXISTS(SELECT FROM "Sale" s WHERE s."customerId"=c.id AND s."cancelledAt" IS NULL AND s."deliveryStatus" IN ('PENDING','SCHEDULED'))`,
    );
  if (params.scope === 'requests')
    terms.push(
      Prisma.sql`EXISTS(SELECT FROM "Opportunity" o WHERE o."customerId"=c.id AND o.state='OPEN')`,
    );
  const sort =
    params.sortBy === 'name'
      ? Prisma.sql`lower(c.name)`
      : params.sortBy === 'lastContactDate'
        ? Prisma.sql`c."lastContactDate"`
        : Prisma.sql`c."createdAt"`;
  const order = params.sortDir === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  return Prisma.sql`
    WITH matches AS (
      SELECT c.id, ${sort} AS sort_key FROM "Customer" c
      ${terms.length ? Prisma.sql`WHERE ${Prisma.join(terms, ' AND ')}` : Prisma.empty}
    )
    SELECT count(*)::int AS total,
      ARRAY(SELECT id FROM matches ORDER BY sort_key ${order} NULLS LAST, id LIMIT ${limit} OFFSET ${offset}) AS ids
    FROM matches`;
}

export async function listCustomers(tx: TxClient, params: ListCustomersParams) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(500, Math.max(1, params.pageSize ?? 25));
  const [result] = await tx.$queryRaw<{ total: number; ids: string[] }[]>(
    customerDirectoryQuery(params, (page - 1) * pageSize, pageSize),
  );
  const { ids, total } = result!;
  const rows = ids.length
    ? await tx.customer.findMany({
        where: { id: { in: ids } },
        include: {
          _count: { select: { sales: { where: { cancelledAt: null } } } },
          ...(params.context === '1' && {
            opportunities: {
              where: { state: 'OPEN' },
              orderBy: [{ lastActivity: 'desc' }, { id: 'desc' }],
              take: 1,
              select: { id: true, vehicleLabel: true, needsReply: true },
            },
            sales: {
              where: {
                cancelledAt: null,
                ...(params.scope === 'delivery' && {
                  deliveryStatus: { in: ['PENDING', 'SCHEDULED'] },
                }),
              },
              orderBy: [{ saleDate: 'desc' }, { id: 'desc' }],
              take: 1,
              select: {
                id: true,
                deliveryStatus: true,
                deliveryDate: true,
                vehicle: { select: { brand: true, model: true } },
              },
            },
          }),
        },
      })
    : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const items = ids.flatMap((id) => byId.get(id) ?? []);
  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function getCustomerById(tx: TxClient, id: string) {
  return tx.customer.findUnique({
    where: { id },
    include: {
      sales: {
        orderBy: { saleDate: 'desc' },
        include: {
          vehicle: {
            select: {
              id: true,
              brand: true,
              model: true,
              year: true,
              vin: true,
              licensePlate: true,
              photos: true,
            },
          },
        },
      },
    },
  });
}
