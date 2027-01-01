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

type PendingHandover = {
  id: string;
  customerId: string;
  deliveryDate: Date | null;
  deliveryStatus: 'PENDING' | 'SCHEDULED';
  brand: string;
  model: string;
  total: number;
};

// The last purchase might have been delivered before an earlier one. Within
// this page only, return the nearest open handover and the true number left.
export function handoversQuery(ids: string[]) {
  return Prisma.sql`WITH pending AS (
   SELECT id,"customerId","deliveryDate","deliveryStatus","vehicleId",
    (count(*) OVER (PARTITION BY "customerId"))::int AS total,
    row_number() OVER (PARTITION BY "customerId"
      ORDER BY CASE WHEN "deliveryStatus"='SCHEDULED' THEN "deliveryDate" END NULLS LAST,"saleDate",id) AS n
   FROM "Sale" WHERE "customerId" IN (${Prisma.join(ids)}) AND "cancelledAt" IS NULL
    AND "deliveryStatus" IN ('PENDING','SCHEDULED')
  ) SELECT p.id,p."customerId",p."deliveryDate",p."deliveryStatus",p.total,v.brand,v.model
  FROM pending p JOIN "Vehicle" v ON v.id=p."vehicleId" WHERE p.n=1`;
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
          _count: {
            select: {
              sales: { where: { cancelledAt: null } },
              ...(params.context === '1' && {
                opportunities: { where: { state: 'OPEN' as const } },
              }),
            },
          },
          ...(params.context === '1' && {
            opportunities: {
              where: { state: 'OPEN' },
              orderBy: [{ lastActivity: 'desc' }, { id: 'desc' }],
              take: 1,
              select: { id: true, vehicleLabel: true, needsReply: true },
            },
            sales: {
              where: { cancelledAt: null },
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
  const pending =
    params.context === '1' && ids.length
      ? await tx.$queryRaw<PendingHandover[]>(handoversQuery(ids))
      : [];
  const byCustomer = new Map(pending.map((r) => [r.customerId, r]));
  const items = ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const next = byCustomer.get(id);
    if (!next) return [row];
    return [
      {
        ...row,
        delivery: {
          id: next.id,
          deliveryDate: next.deliveryDate,
          deliveryStatus: next.deliveryStatus,
          vehicle: { brand: next.brand, model: next.model },
        },
        outstandingDeliveries: next.total,
      },
    ];
  });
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
