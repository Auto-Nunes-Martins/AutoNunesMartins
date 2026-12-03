import { randomUUID } from 'node:crypto';
import {
  facebookCaption,
  facebookKinds,
  publicSpecificationsSchema,
  type FacebookHistory,
  type FacebookKind,
  type FacebookSelection,
} from '@anm/types';
import { approvedPaths } from '../data/publicVehicle.js';

export interface FacebookConnection {
  query<T>(sql: string, values?: unknown[]): Promise<T[]>;
}
export interface FacebookDatabase extends FacebookConnection {
  transaction<T>(work: (tx: FacebookConnection) => Promise<T>): Promise<T>;
}
type Kind = FacebookKind | 'link';
type Job = {
  vehicleId: string;
  pageId: string;
  kind: Kind;
  token: string;
  caption: string | null;
  galleryPaths: string[] | null;
};
type Snapshot = { paths: string[]; message: string };
export class FacebookConflict extends Error {}
function gallerySelection(approved: string[], requested?: string[] | null, allowRemoved = false) {
  if (requested == null) return approved;
  if (!requested.length || new Set(requested).size !== requested.length)
    throw new FacebookConflict('Escolha pelo menos uma fotografia, sem repetições.');
  const remaining = requested.filter((path) => approved.includes(path));
  if (!allowRemoved && remaining.length !== requested.length)
    throw new FacebookConflict(
      'Uma fotografia selecionada já não está disponível na ficha. A galeria não foi enviada.',
    );
  if (!remaining.length)
    throw new FacebookConflict('Nenhuma das fotos selecionadas continua na ficha.');
  return remaining;
}
export interface FacebookPublisher {
  upload(path: string): Promise<string>;
  publish(media: string[], message: string): Promise<string>;
  link(arrival: string, gallery: string): Promise<void>;
  confirmedPost(media: string[]): Promise<string | null>;
}
// Only an explicit Graph rejection is safe to retry after crossing the public write boundary.
export class FacebookRejected extends Error {
  constructor(readonly code?: number) {
    super('Pedido recusado pelo Facebook.');
  }
}

const projection = 'kind,state,"dueAt","publishedAt","remoteId",detail';
const eligible = `v.status IN ('AVAILABLE','RESERVED') AND v."soldDate" IS NULL
  AND NOT EXISTS (SELECT FROM "Sale" s WHERE s."vehicleId"=v.id)`;
async function snapshot(
  sql: FacebookConnection,
  id: string,
  kind: FacebookKind,
  caption: string | null,
  lock = false,
  galleryPaths?: string[] | null,
): Promise<Snapshot | null> {
  const [vehicle] = await sql.query<{
    id: string;
    photos: string[];
    brand: string;
    model: string;
    year: number;
    mileage: number | null;
    fuel: string;
    publicSpecifications: unknown;
  }>(
    `SELECT v.id,v.photos,v.brand,v.model,v.year,v.mileage,
    v.fuel,v."publicSpecifications" FROM "Vehicle" v WHERE v.id=$1 AND ${eligible} ${lock ? 'FOR UPDATE OF v' : ''}`,
    [id],
  );
  if (!vehicle) return null;
  const photos = approvedPaths(vehicle);
  const specs = publicSpecificationsSchema.safeParse(vehicle.publicSpecifications).data;
  return {
    paths: kind === 'arrival' ? photos.slice(0, 1) : gallerySelection(photos, galleryPaths, true),
    message: caption ?? facebookCaption(kind, { ...vehicle, ...specs }),
  };
}
const owned = `"vehicleId"=$1 AND "pageId"=$2 AND kind=$3 AND token=$4::uuid`;
const key = (job: Job) => [job.vehicleId, job.pageId, job.kind, job.token];

export function facebookQueue(db: FacebookDatabase) {
  async function history(id: string, page: { id: string; name: string }): Promise<FacebookHistory> {
    type Post = FacebookHistory['posts'][number];
    const rows = await db.query<
      Omit<Post, 'dueAt' | 'publishedAt'> & { dueAt: Date | null; publishedAt: Date | null }
    >(
      `SELECT ${projection} FROM "FacebookPublication" WHERE "vehicleId"=$1 AND "pageId"=$2 ORDER BY kind`,
      [id, page.id],
    );
    return {
      page,
      posts: rows.map((row) => ({
        ...row,
        dueAt: row.dueAt?.toISOString() ?? null,
        publishedAt: row.publishedAt?.toISOString() ?? null,
      })),
    };
  }
  async function enqueue(id: string, input: FacebookSelection) {
    await db.transaction(async (tx) => {
      const current = await snapshot(tx, id, 'gallery', null, true);
      const existing = await tx.query<{
        kind: Kind;
        requestId: string;
        caption: string | null;
        galleryPaths: string[] | null;
      }>(
        `SELECT kind,"requestId",caption,"galleryPaths"
        FROM "FacebookPublication" WHERE "vehicleId"=$1 AND "pageId"=$2`,
        [id, input.pageId],
      );
      const kinds = facebookKinds.filter((kind) => input[kind] !== undefined);
      const same = existing.filter(
        (row) => row.requestId === input.requestId && row.kind !== 'link',
      );
      if (
        same.length &&
        same.length === kinds.length &&
        kinds.every((kind) =>
          same.some(
            (row) =>
              row.kind === kind &&
              row.caption === input[kind] &&
              (kind !== 'gallery' ||
                JSON.stringify(row.galleryPaths) === JSON.stringify(input.galleryPaths ?? null)),
          ),
        )
      )
        return;
      if (same.length || kinds.some((kind) => existing.some((row) => row.kind === kind)))
        throw new FacebookConflict(
          'Já existe um pedido para este post. Consulte o estado da publicação.',
        );
      if (!current)
        throw new FacebookConflict('A viatura tem de estar disponível ou reservada para publicar no Facebook.');
      if (!current.paths.length)
        throw new FacebookConflict('Adicione pelo menos uma fotografia à ficha para publicar no Facebook.');
      gallerySelection(current.paths, input.galleryPaths);
      for (const kind of kinds) {
        const waiting = kind === 'gallery' && kinds.length === 2;
        await tx.query(
          `INSERT INTO "FacebookPublication" ("vehicleId","pageId",kind,"requestId",caption,state,"dueAt","galleryPaths")
          VALUES ($1,$2,$3,$4::uuid,$5,$6,CASE WHEN $6='queued' THEN now() END,$7::jsonb) RETURNING kind`,
          [
            id,
            input.pageId,
            kind,
            input.requestId,
            input[kind],
            waiting ? 'waiting' : 'queued',
            kind === 'gallery' && input.galleryPaths ? JSON.stringify(input.galleryPaths) : null,
          ],
        );
      }
      if (
        facebookKinds.every(
          (kind) => kinds.includes(kind) || existing.some((row) => row.kind === kind),
        )
      ) {
        await tx.query(
          `INSERT INTO "FacebookPublication" ("vehicleId","pageId",kind,"requestId",state)
          VALUES ($1,$2,'link',$3::uuid,'waiting') ON CONFLICT DO NOTHING RETURNING kind`,
          [id, input.pageId, input.requestId],
        );
      }
    });
  }
  async function cancel(id: string, page: string) {
    const rows = await db.query(
      `UPDATE "FacebookPublication" SET state='cancelled',token=NULL,"leaseUntil"=NULL,
      detail='Cancelada no CRM.' WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind='gallery'
      AND state IN ('waiting','queued','preparing','failed','cancelled') RETURNING kind`,
      [id, page],
    );
    if (!rows.length)
      throw new FacebookConflict('O envio já começou ou a galeria não está pendente.');
  }
  async function retry(id: string, page: string, kind: Kind) {
    const rows = await db.query(
      `UPDATE "FacebookPublication" SET state='queued',"dueAt"=now(),detail=NULL
      WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind=$3 AND state='failed' RETURNING kind`,
      [id, page, kind],
    );
    if (!rows.length) throw new FacebookConflict('Atualize o estado antes de voltar a tentar.');
  }
  async function claim(page: string) {
    // An abandoned preparation only staged private media. An abandoned feed write may have published.
    await db.query(
      `UPDATE "FacebookPublication" SET state=CASE WHEN kind='link' THEN 'failed' ELSE 'review' END,
      detail='Envio interrompido. Confirme o resultado na Página.'
      WHERE "pageId"=$1 AND state='sending' AND "leaseUntil"<now() RETURNING kind`,
      [page],
    );
    const [job] = await db.query<Job>(
      `WITH next AS (SELECT "vehicleId","pageId",kind FROM "FacebookPublication"
      WHERE "pageId"=$1 AND ((state='queued' AND "dueAt"<=now()) OR (state='preparing' AND "leaseUntil"<now()))
      ORDER BY "dueAt" LIMIT 1 FOR UPDATE SKIP LOCKED)
      UPDATE "FacebookPublication" p SET state='preparing',token=$2::uuid,"leaseUntil"=now()+interval '5 minutes'
      FROM next WHERE (p."vehicleId",p."pageId",p.kind)=(next."vehicleId",next."pageId",next.kind)
      RETURNING p."vehicleId",p."pageId",p.kind,p.caption,p.token,p."galleryPaths"`,
      [page, randomUUID()],
    );
    return job;
  }
  async function transition(job: Job, state: string, detail: string | null = null) {
    return db.query(
      `UPDATE "FacebookPublication" SET state=$5,detail=$6,token=CASE WHEN $5='review' THEN token END,"leaseUntil"=NULL
      WHERE ${owned} AND state IN ('preparing','sending','review') RETURNING kind`,
      [...key(job), state, detail],
    );
  }
  async function confirm(job: Job, remoteId: string, mediaCount = 0) {
    const omitted = job.kind === 'gallery' ? (job.galleryPaths?.length ?? mediaCount) - mediaCount : 0;
    const detail = mediaCount > 0 && omitted > 0
      ? `${mediaCount} ${mediaCount === 1 ? 'foto' : 'fotos'} · ${omitted} ${omitted === 1 ? 'retirada' : 'retiradas'} da ficha.`
      : null;
    await db.transaction(async (tx) => {
      // Serialise both confirmations with enqueue when two separate requests finish together.
      await tx.query('SELECT id FROM "Vehicle" WHERE id=$1 FOR UPDATE', [job.vehicleId]);
      const [post] = await tx.query<{ publishedAt: Date }>(
        `UPDATE "FacebookPublication" SET state='published',
        "publishedAt"=clock_timestamp(),"remoteId"=$5,detail=$6,token=NULL,"leaseUntil"=NULL
        WHERE ${owned} AND state IN ('sending','review') RETURNING "publishedAt"`,
        [...key(job), remoteId, detail],
      );
      if (!post) return;
      if (job.kind === 'arrival')
        await tx.query(
          `UPDATE "FacebookPublication" SET state='queued',"dueAt"=$3::timestamptz+interval '24 hours'
          WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind='gallery' AND state='waiting' RETURNING kind`,
          [job.vehicleId, job.pageId, post.publishedAt],
        );
      await tx.query(
        `UPDATE "FacebookPublication" SET state='queued',"dueAt"=now()
        WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind='link' AND state='waiting'
        AND 2=(SELECT count(*) FROM "FacebookPublication" WHERE "vehicleId"=$1 AND "pageId"=$2
          AND kind IN ('arrival','gallery') AND state='published') RETURNING kind`,
        [job.vehicleId, job.pageId],
      );
    });
  }
  async function reconcile(
    id: string,
    page: string,
    kind: FacebookKind,
    publisher: FacebookPublisher,
  ) {
    const [job] = await db.query<Job & { mediaIds: string[] }>(
      `SELECT "vehicleId","pageId",kind,caption,token,"mediaIds","galleryPaths"
      FROM "FacebookPublication" WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind=$3 AND state='review'`,
      [id, page, kind],
    );
    if (!job?.mediaIds.length) throw new FacebookConflict('Atualize o estado do post.');
    const postId = await publisher.confirmedPost(job.mediaIds);
    if (!postId)
      throw new FacebookConflict(
        'A Página ainda não confirmou um post com estas fotografias. O envio continua bloqueado.',
      );
    await confirm(job, postId, job.mediaIds.length);
  }
  async function runOne(page: string, publisher: FacebookPublisher) {
    const job = await claim(page);
    if (!job) return false;
    let sending = false;
    try {
      if (job.kind === 'link') {
        const posts = await db.query<{ kind: FacebookKind; remoteId: string }>(
          `SELECT kind,"remoteId" FROM "FacebookPublication"
          WHERE "vehicleId"=$1 AND "pageId"=$2 AND kind IN ('arrival','gallery') AND state='published'`,
          [job.vehicleId, page],
        );
        const arrival = posts.find((row) => row.kind === 'arrival'),
          gallery = posts.find((row) => row.kind === 'gallery');
        if (!arrival || !gallery) throw Error();
        const gate = await db.query(
          `UPDATE "FacebookPublication" SET state='sending' WHERE ${owned} AND state='preparing' RETURNING kind`,
          key(job),
        );
        if (gate.length) {
          await publisher.link(arrival.remoteId, gallery.remoteId);
          await confirm(job, arrival.remoteId);
        }
        return true;
      }
      const kind = job.kind;
      const draft = await snapshot(db, job.vehicleId, kind, job.caption, false, job.galleryPaths);
      if (!draft) {
        await transition(job, 'cancelled', 'A viatura deixou de estar à venda.');
        return true;
      }
      if (!draft.paths.length)
        throw new FacebookConflict('A ficha já não tem fotografias para este post.');
      const media: string[] = [];
      for (const path of draft.paths) {
        const lease = await db.query(
          `UPDATE "FacebookPublication" SET "leaseUntil"=now()+interval '5 minutes'
          WHERE ${owned} AND state='preparing' RETURNING kind`,
          key(job),
        );
        if (!lease.length) return true;
        try {
          media.push(await publisher.upload(path));
        } catch (error) {
          if (kind !== 'gallery') throw error;
          // A photo deleted during staging may already be gone from storage.
          const current = await snapshot(db, job.vehicleId, kind, job.caption, false, job.galleryPaths);
          if (current?.paths.includes(path)) throw error;
          if (current) await transition(job, 'queued');
          else await transition(job, 'cancelled', 'A viatura deixou de estar à venda.');
          return true;
        }
      }
      const message = await db.transaction(async (tx) => {
        const latest = await snapshot(tx, job.vehicleId, kind, job.caption, true, job.galleryPaths);
        const changed = !latest || JSON.stringify(latest.paths) !== JSON.stringify(draft.paths);
        const state = !latest ? 'cancelled' : changed ? 'queued' : 'sending';
        const gate = await tx.query(
          `UPDATE "FacebookPublication" SET state=$5,"mediaIds"=$6::jsonb,"leaseUntil"=now()+interval '5 minutes'
          WHERE ${owned} AND state='preparing' RETURNING kind`,
          [...key(job), state, JSON.stringify(media)],
        );
        return !changed && gate.length ? latest!.message : null;
      });
      if (message) {
        sending = true;
        const postId = await publisher.publish(media, message);
        await confirm(job, postId, media.length);
      }
    } catch (error) {
      const unknown = sending && !(error instanceof FacebookRejected);
      await transition(
        job,
        unknown ? 'review' : 'failed',
        unknown
          ? 'O Facebook pode ter publicado. Verifique a Página antes de qualquer nova ação.'
          : error instanceof FacebookConflict
            ? error.message
            : job.kind === 'link'
              ? 'Os posts estão publicados. Falta atualizar a ligação no anúncio.'
              : error instanceof FacebookRejected && error.code === 190
                ? 'A Meta recusou o acesso à Página. Renove o token e tente novamente.'
                : error instanceof FacebookRejected && (error.code === 10 || error.code === 200)
                  ? 'A Meta recusou esta operação por falta de permissões. Confirme o acesso de publicação da aplicação à Página.'
                  : 'O post não foi confirmado. Reveja as fotografias e a ligação da Página.',
      );
    }
    return true;
  }
  return { history, enqueue, cancel, retry, reconcile, runOne };
}
