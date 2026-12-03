import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { facebookSelectionSchema, type FacebookKind } from '@anm/types';
import { facebookQueue, type FacebookConnection, FacebookRejected } from './facebookQueue.js';

const pg = new PGlite();
const conn = (client: PGlite | Transaction): FacebookConnection => ({
  query: async <T>(sql: string, values: unknown[] = []) =>
    (await client.query<T>(sql, values)).rows,
});
const queue = facebookQueue({
  ...conn(pg),
  transaction: (work) => pg.transaction((tx) => work(conn(tx))),
});
const id = 'c000000000000000000000001',
  page = { id: '123', name: 'Página de teste' };
const photo = (n: number) =>
  id + '/00000000-0000-4000-8000-' + String(n).padStart(12, '0') + '.webp';
const photos = [photo(1), photo(2)],
  request = () => ({ requestId: randomUUID(), pageId: page.id });
const publisher = {
  upload: vi.fn(async (path: string) => path),
  publish: vi.fn(async () => page.id + '_1'),
  link: vi.fn(async () => {}),
  confirmedPost: vi.fn(async () => null as string | null),
};
const work = () => queue.runOne(page.id, publisher);
const history = async () => (await queue.history(id, page)).posts;
const post = async (kind: string) => (await history()).find((item) => item.kind === kind)!;
beforeAll(async () => {
  await pg.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO anon,authenticated;
    CREATE TABLE "Vehicle" (id text PRIMARY KEY,"publicSlug" text,status text,"soldDate" timestamp,"webPublished" boolean,
      "publicPriceOnRequest" boolean,"salePrice" numeric,photos text[],brand text,model text,year int,mileage int,
      fuel text,"publicSpecifications" jsonb);
    CREATE TABLE "Sale" ("vehicleId" text REFERENCES "Vehicle"(id));`);
  await pg.exec(
    await readFile(
      new URL(
        '../../../prisma/migrations/20261130000100_facebook_publication/migration.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  await pg.query('INSERT INTO "Vehicle"(id) VALUES ($1)', [id]);
  await pg.query(
    `INSERT INTO "FacebookPublication"("vehicleId","pageId",kind,state,"requestId") VALUES ($1,$2,'gallery','waiting',$3)`,
    [id, page.id, randomUUID()],
  );
  await pg.exec(
    await readFile(
      new URL(
        '../../../prisma/migrations/20261130000200_facebook_gallery_selection/migration.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  expect((await pg.query('SELECT state,"galleryPaths" FROM "FacebookPublication"')).rows).toEqual([
    { state: 'waiting', galleryPaths: null },
  ]);
  await pg.exec(
    await readFile(
      new URL('../../../prisma/migrations/20261130000300_decouple_facebook_from_website/migration.sql', import.meta.url),
      'utf8',
    ),
  );
  expect((await pg.query('SELECT state,"galleryPaths" FROM "FacebookPublication"')).rows).toEqual([
    { state: 'waiting', galleryPaths: null },
  ]);
}, 20000);
beforeEach(async () => {
  vi.clearAllMocks();
  await pg.exec('TRUNCATE "Sale","FacebookPublication","Vehicle"');
  await pg.query(
    `INSERT INTO "Vehicle" VALUES ($1,'fixture','AVAILABLE',NULL,true,true,NULL,$2,
    'Marca','Modelo',2020,24000,'DIESEL','{"equipment":["Bluetooth"]}')`,
    [id, photos],
  );
});
afterAll(async () => {
  await pg.close();
});
it('denies browser access and rejects an empty selection', async () => {
  const result =
    await pg.query(`SELECT has_table_privilege('anon','"FacebookPublication"','SELECT') a,
    has_table_privilege('authenticated','"FacebookPublication"','UPDATE') b`);
  expect(result.rows).toEqual([{ a: false, b: false }]);
  expect(facebookSelectionSchema.safeParse(request()).success).toBe(false);
  expect(await work()).toBe(false);
  expect(publisher.upload).not.toHaveBeenCalled();
});
it.each(['arrival', 'gallery'] as const)(
  'delivers a single %s immediately, once, in public order',
  async (kind: FacebookKind) => {
    await pg.query('UPDATE "Vehicle" SET photos=$1', [
      ['private/path', photos[1], photos[0], photos[1]],
    ]);
    const input = { ...request(), [kind]: 'Descrição escolhida' };
    await Promise.all([queue.enqueue(id, input), queue.enqueue(id, input)]);
    await expect(queue.enqueue(id, { ...input, requestId: randomUUID() })).rejects.toThrow(
      /Já existe/,
    );
    await Promise.all([work(), work()]);
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    expect(publisher.publish).toHaveBeenCalledWith(
      kind === 'arrival' ? [photos[1]] : [photos[1], photos[0]],
      'Descrição escolhida',
    );
    expect(await post(kind)).toMatchObject({ state: 'published', remoteId: '123_1' });
  },
);
it('releases the gallery exactly 24 hours after confirmation, re-reads data, and retries only the link', async () => {
  await queue.enqueue(id, { ...request(), arrival: 'Texto manual', gallery: null });
  expect(await post('gallery')).toMatchObject({ state: 'waiting', dueAt: null });
  await work();
  const arrival = await post('arrival'),
    scheduled = await post('gallery');
  expect(+new Date(scheduled.dueAt!) - +new Date(arrival.publishedAt!)).toBe(86400000);
  expect(await work()).toBe(false);
  await pg.query(
    `UPDATE "Vehicle" SET mileage=35000,photos=$1,"publicSpecifications"='{"equipment":["GPS"]}'`,
    [[photos[1], photos[0]]],
  );
  await pg.exec(`UPDATE "FacebookPublication" SET "dueAt"=now() WHERE kind='gallery'`);
  publisher.publish.mockResolvedValueOnce('123_2');
  await work();
  expect(publisher.publish).toHaveBeenLastCalledWith(
    [photos[1], photos[0]],
    expect.stringMatching(/35\s?000 km[\s\S]*GPS/),
  );
  publisher.link.mockRejectedValueOnce(Error());
  await work();
  expect(await post('link')).toMatchObject({ state: 'failed' });
  await queue.retry(id, page.id, 'link');
  await work();
  expect(publisher.link).toHaveBeenLastCalledWith('123_1', '123_2');
  expect(publisher.publish).toHaveBeenCalledTimes(2);
  expect((await post('link')).state).toBe('published');
});
it.each(['manual', 'out of stock', 'sold date', 'sale'])(
  'keeps cancellation after %s even if the vehicle returns to stock',
  async (reason) => {
    await queue.enqueue(id, { ...request(), arrival: null, gallery: null });
    await work();
    if (reason === 'manual') await queue.cancel(id, page.id);
    if (reason === 'out of stock')
      await pg.exec(`UPDATE "Vehicle" SET status='DOCS_PENDING'; UPDATE "Vehicle" SET status='AVAILABLE'`);
    if (reason === 'sold date')
      await pg.exec('UPDATE "Vehicle" SET "soldDate"=now(); UPDATE "Vehicle" SET "soldDate"=NULL');
    if (reason === 'sale') {
      await pg.query('INSERT INTO "Sale" VALUES ($1)', [id]);
      await pg.exec('DELETE FROM "Sale"');
    }
    expect((await post('gallery')).state).toBe('cancelled');
    expect(await work()).toBe(false);
    expect(publisher.publish).toHaveBeenCalledTimes(1);
  },
);
it('publishes and schedules without a Website listing and keeps the gallery when Website visibility changes', async () => {
  await pg.exec('UPDATE "Vehicle" SET "webPublished"=false,"publicSlug"=NULL');
  await queue.enqueue(id, { ...request(), arrival: null, gallery: null });
  await work();
  expect((await post('arrival')).state).toBe('published');
  expect((await post('gallery')).state).toBe('queued');

  // Simulate taking a public listing down before the gallery is due.
  await pg.exec(`UPDATE "Vehicle" SET "webPublished"=true,"publicSlug"='fixture';
    UPDATE "Vehicle" SET "webPublished"=false,"publicSlug"=NULL;
    UPDATE "FacebookPublication" SET "dueAt"=now() WHERE kind='gallery'`);
  await work();
  expect((await post('gallery')).state).toBe('published');
  expect(publisher.publish).toHaveBeenCalledTimes(2);
});
it('rejects a request for unavailable stock or a vehicle without eligible photos', async () => {
  await pg.exec(`UPDATE "Vehicle" SET status='DOCS_PENDING'`);
  await expect(queue.enqueue(id, { ...request(), arrival: null })).rejects.toThrow(/disponível ou reservada/);
  await pg.exec(`UPDATE "Vehicle" SET status='RESERVED',photos=ARRAY['private/file']`);
  await expect(queue.enqueue(id, { ...request(), gallery: null })).rejects.toThrow(/fotografia/);
  expect(await history()).toEqual([]);
});
it('accepts a later gallery as an immediate request after a standalone arrival', async () => {
  await queue.enqueue(id, { ...request(), arrival: null });
  await work();
  await queue.enqueue(id, { ...request(), gallery: null });
  expect((await post('gallery')).state).toBe('queued');
  await work();
  expect(publisher.publish).toHaveBeenCalledTimes(2);
  expect((await post('gallery')).state).toBe('published');
  expect((await post('link')).state).toBe('queued');
});
it('preserves the exact selection across retries, fiche reorder and the scheduled delay', async () => {
  await pg.query('UPDATE "Vehicle" SET photos=$1', [[...photos, photo(3)]]);
  const input = {
    ...request(),
    arrival: null,
    gallery: 'Galeria escolhida',
    galleryPaths: [photo(3), photo(2)],
  };
  await Promise.all([queue.enqueue(id, input), queue.enqueue(id, input)]);
  await expect(queue.enqueue(id, { ...input, galleryPaths: [photo(2), photo(3)] })).rejects.toThrow(
    /Já existe/,
  );
  await work();
  expect(publisher.publish).toHaveBeenLastCalledWith([photo(1)], expect.any(String));
  await pg.query('UPDATE "Vehicle" SET photos=$1', [[photo(4), photo(2), photo(3)]]);
  await pg.exec(`UPDATE "FacebookPublication" SET "dueAt"=now() WHERE kind='gallery'`);
  await work();
  expect(publisher.publish).toHaveBeenLastCalledWith(input.galleryPaths, 'Galeria escolhida');
  expect(publisher.publish).toHaveBeenCalledTimes(2);
});
it.each(['before', 'during'])(
  'blocks the gallery when its only selected photo is removed %s staging',
  async (when) => {
    const input = { ...request(), gallery: null, galleryPaths: [photo(2)] };
    await queue.enqueue(id, input);
    const remove = () => pg.query('UPDATE "Vehicle" SET photos=$1', [[photo(1), photo(3)]]);
    if (when === 'before') await remove();
    else
      publisher.upload.mockImplementationOnce(async (path) => {
        await remove();
        return path;
      });
    await work();
    expect(await post('gallery')).toMatchObject({
      state: 'failed',
      detail: 'Nenhuma das fotos selecionadas continua na ficha.',
    });
    expect(publisher.publish).not.toHaveBeenCalled();
    await queue.enqueue(id, input);
    expect(await work()).toBe(false);
  },
);
it.each(['before', 'during', 'storage error'])(
  'keeps remaining selected photos in order after a removal (%s)',
  async (timing) => {
    await pg.query('UPDATE "Vehicle" SET photos=$1', [[...photos, photo(3)]]);
    const input = {
      ...request(),
      gallery: 'Legenda guardada',
      galleryPaths: [photo(3), photo(2), photo(1)],
    };
    await queue.enqueue(id, input);
    const remove = () => pg.query('UPDATE "Vehicle" SET photos=$1', [[photo(1), photo(4), photo(3)]]);
    if (timing === 'before') {
      await remove();
    } else {
      publisher.upload.mockImplementationOnce(async (path) => {
        await remove();
        return path;
      });
      if (timing === 'storage error')
        publisher.upload.mockRejectedValueOnce(new Error('Removed from storage'));
    }

    await work();
    if (timing !== 'before') {
      expect(publisher.publish).not.toHaveBeenCalled();
      expect((await post('gallery')).state).toBe('queued');
      await work();
    }
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    expect(publisher.publish).toHaveBeenCalledWith([photo(3), photo(1)], 'Legenda guardada');
    expect(await post('gallery')).toMatchObject({
      state: 'published',
      detail: '2 fotos · 1 retirada da ficha.',
    });
    await queue.enqueue(id, input);
    expect(await work()).toBe(false);
  },
);
it('retains the note after verifying a gallery with an ambiguous publication result', async () => {
  await queue.enqueue(id, { ...request(), gallery: null, galleryPaths: photos });
  await pg.query('UPDATE "Vehicle" SET photos=$1', [[photo(1)]]);
  publisher.publish.mockRejectedValueOnce(new Error('timeout after write'));
  await work();
  expect((await post('gallery')).state).toBe('review');
  await expect(queue.retry(id, page.id, 'gallery')).rejects.toThrow();

  await pg.query('UPDATE "Vehicle" SET photos=$1', [[photo(3)]]);
  publisher.confirmedPost.mockResolvedValueOnce('123_8');
  await queue.reconcile(id, page.id, 'gallery', publisher);
  expect(publisher.confirmedPost).toHaveBeenCalledWith([photo(1)]);
  expect(await post('gallery')).toMatchObject({
    state: 'published',
    detail: '1 foto · 1 retirada da ficha.',
  });
  expect(publisher.publish).toHaveBeenCalledTimes(1);
});
it('validates selection shape, current public membership and vehicle ownership', async () => {
  const base = { ...request(), gallery: null };
  for (const galleryPaths of [
    [],
    [photo(1), photo(1)],
    Array.from({ length: 21 }, (_, i) => photo(i)),
  ])
    expect(facebookSelectionSchema.safeParse({ ...base, galleryPaths }).success).toBe(false);
  expect(
    facebookSelectionSchema.safeParse({ ...request(), arrival: null, galleryPaths: [photo(1)] })
      .success,
  ).toBe(false);
  const foreign = photo(1).replace(id, 'c000000000000000000000009');
  await expect(queue.enqueue(id,{...base,galleryPaths:[photo(1),photo(1)]})).rejects.toThrow(/repetições/);
  await pg.query('UPDATE "Vehicle" SET photos=$1', [[...photos, foreign, 'private/file']]);
  for (const path of [foreign, 'private/file', photo(3)])
    await expect(queue.enqueue(id, { ...base, galleryPaths: [path] })).rejects.toThrow(
      /selecionada/,
    );
  expect(await history()).toEqual([]);
});
it.each([[190, /Renove o token/], [10, /falta de permissões/], [200, /falta de permissões/]])(
  'gives a safe diagnostic when Meta rejects the photo with code %s',
  async (code, detail) => {
    await queue.enqueue(id, { ...request(), arrival: null });
    publisher.upload.mockRejectedValueOnce(new FacebookRejected(code));
    await work();
    expect(await post('arrival')).toMatchObject({ state: 'failed', detail: expect.stringMatching(detail) });
    expect(publisher.publish).not.toHaveBeenCalled();
  },
);
it('cancellation during private staging prevents the final write', async () => {
  await queue.enqueue(id, { ...request(), gallery: null });
  publisher.upload.mockImplementationOnce(async (path) => {
    await queue.cancel(id, page.id);
    return path;
  });
  await work();
  expect(publisher.publish).not.toHaveBeenCalled();
  expect((await post('gallery')).state).toBe('cancelled');
});
it('rechecks the photos after staging and keeps a custom caption', async () => {
  await queue.enqueue(id, { ...request(), gallery: 'Legenda aprovada' });
  publisher.upload.mockImplementationOnce(async (path) => {
    await pg.query('UPDATE "Vehicle" SET photos=$1', [[photos[1]]]);
    return path;
  });
  await work();
  expect(publisher.publish).not.toHaveBeenCalled();
  await work();
  expect(publisher.publish).toHaveBeenCalledWith([photos[1]], 'Legenda aprovada');
});
it('never repeats an ambiguous feed write and can reconcile using the exact staged media', async () => {
  await queue.enqueue(id, { ...request(), arrival: null, gallery: null });
  publisher.publish.mockRejectedValueOnce(new Error('timeout after write'));
  await work();
  expect((await post('arrival')).state).toBe('review');
  await expect(queue.retry(id, page.id, 'arrival')).rejects.toThrow();
  await expect(queue.reconcile(id, page.id, 'arrival', publisher)).rejects.toThrow();
  expect(await work()).toBe(false);
  publisher.confirmedPost.mockResolvedValueOnce('123_8');
  await queue.reconcile(id, page.id, 'arrival', publisher);
  expect(publisher.confirmedPost).toHaveBeenCalledWith([photos[0]]);
  expect(publisher.publish).toHaveBeenCalledTimes(1);
  expect((await post('arrival')).remoteId).toBe('123_8');
  expect((await post('gallery')).state).toBe('queued');
});
it('recovers expired private work but quarantines a lost public write', async () => {
  await queue.enqueue(id, { ...request(), gallery: null });
  await pg.exec(
    `UPDATE "FacebookPublication" SET state='preparing',"leaseUntil"=now()-interval '1 minute'`,
  );
  publisher.publish.mockRejectedValueOnce(new FacebookRejected());
  await work();
  expect((await post('gallery')).state).toBe('failed');
  await queue.retry(id, page.id, 'gallery');
  await pg.exec(
    `UPDATE "FacebookPublication" SET state='sending',"leaseUntil"=now()-interval '1 minute'`,
  );
  await work();
  expect((await post('gallery')).state).toBe('review');
  expect(publisher.publish).toHaveBeenCalledTimes(1);
});
