import sharp from 'sharp';
import { readPhotoBytes } from './photoVariants.js';
import { PhotoByteCache } from './photoByteCache.js';
import { MAX_UPLOAD_PIXELS } from './photoOptimization.js';
import { FacebookRejected, type FacebookPublisher } from './facebookQueue.js';

// Separate bounded RAM cache for Facebook JPEGs. Every hit still requires the current master digest.
const jpegCache = new PhotoByteCache();

export function facebookConfig(env: NodeJS.ProcessEnv = process.env) {
  const {
    FACEBOOK_ENABLED,
    FACEBOOK_PAGE_ID: id,
    FACEBOOK_PAGE_NAME: name,
    FACEBOOK_PAGE_TOKEN: token,
    FACEBOOK_GRAPH_VERSION: version,
  } = env;
  if (
    FACEBOOK_ENABLED !== 'true' ||
    !id ||
    !/^\d{1,30}$/.test(id) ||
    !name?.trim() ||
    !token?.trim() ||
    !version ||
    !/^v\d{1,2}\.\d$/.test(version)
  )
    return null;
  return { id, name: name.trim(), token, version };
}
export async function facebookJpeg(bytes: Buffer) {
  const image = sharp(bytes, {
    sequentialRead: true,
    limitInputPixels: MAX_UPLOAD_PIXELS,
    failOn: 'warning',
  });
  const meta = await image.metadata();
  if (!meta.width || !meta.height || (meta.pages ?? 1) !== 1) throw Error('Fotografia inválida.');
  if (
    meta.format === 'jpeg' &&
    (!meta.orientation || meta.orientation === 1) &&
    Math.max(meta.width, meta.height) <= 2560 &&
    bytes.length <= 4_000_000
  )
    return bytes;
  return image
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 90, mozjpeg: true })
    .timeout({ seconds: 20 })
    .toBuffer();
}
export function graphPublisher(
  config: NonNullable<ReturnType<typeof facebookConfig>>,
  request = fetch,
  readMaster = readPhotoBytes,
): FacebookPublisher {
  async function graph(path: string, body?: FormData | URLSearchParams) {
    const response = await request(`https://graph.facebook.com/${config.version}/${path}`, {
      method: body ? 'POST' : 'GET',
      ...(body && { body }),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: { authorization: 'Bearer ' + config.token },
    });
    type Attachment = { target?: { id: string }; subattachments?: { data: Attachment[] } };
    const data = (await response.json()) as {
      id?: string;
      message?: string;
      permalink_url?: string;
      page_story_id?: string;
      is_published?: boolean;
      attachments?: { data: Attachment[] };
      success?: boolean;
      error?: { code?: number };
    };
    if (!response.ok || data.error) {
      if (response.status < 500 && [10, 100, 190, 200].includes(data.error?.code ?? -1))
        throw new FacebookRejected(data.error?.code);
      throw Error('Pedido sem confirmação.');
    }
    return data;
  }
  return {
    async confirmedPost(media) {
      const { page_story_id: id } = await graph(media[0] + '?fields=page_story_id');
      if (!id || !new RegExp('^' + config.id + '_\\d+$').test(id)) return null;
      const post = await graph(
        id +
          '?fields=id,is_published,attachments.limit(20){target,subattachments.limit(20){target}}',
      );
      const ids = post.attachments?.data.flatMap((item) =>
        (item.subattachments?.data ?? [item]).map((photo) => photo.target?.id),
      );
      return post.id === id && post.is_published && JSON.stringify(ids) === JSON.stringify(media)
        ? id
        : null;
    },
    async upload(path) {
      const master = await readMaster(path);
      if (!master) throw Error('Fotografia indisponível.');
      const cacheKey = path + '|' + master.etag;
      const cached = jpegCache.get(cacheKey);
      const jpeg = cached?.buffer ?? (await facebookJpeg(master.buffer));
      if (!cached && jpeg !== master.buffer) {
        jpegCache.set(
          cacheKey,
          {
            ...master,
            buffer: jpeg,
            contentType: 'image/jpeg',
            until: Date.now() + 25 * 60 * 60_000,
          },
          2560,
          true,
        );
      }
      const data = new FormData();
      data.set('published', 'false');
      data.set('source', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'viatura.jpg');
      const result = await graph(config.id + '/photos', data);
      if (!result.id || !/^\d+$/.test(result.id)) throw Error('Fotografia sem confirmação.');
      return result.id;
    },
    async publish(media, message) {
      const data = new URLSearchParams({ message });
      media.forEach((id, index) =>
        data.set(`attached_media[${index}]`, JSON.stringify({ media_fbid: id })),
      );
      const result = await graph(config.id + '/feed', data);
      if (!result.id || !new RegExp('^' + config.id + '_\\d+$').test(result.id))
        throw Error('Post sem confirmação.');
      return result.id;
    },
    async link(arrival, gallery) {
      const { permalink_url: href } = await graph(gallery + '?fields=permalink_url');
      if (!href || !/^https:\/\/(?:www\.|m\.)?facebook\.com\//i.test(href))
        throw Error('Ligação indisponível.');
      const { message } = await graph(arrival + '?fields=message');
      if (!message?.trim()) throw Error('Descrição indisponível.');
      if (message.includes(href)) return;
      const result = await graph(
        arrival,
        new URLSearchParams({ message: message + '\n\nVer todas as fotos: ' + href }),
      );
      if (result.success !== true && result.id !== arrival)
        throw Error('Alteração sem confirmação.');
    },
  };
}
