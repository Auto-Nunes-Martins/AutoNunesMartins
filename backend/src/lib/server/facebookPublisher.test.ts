import { it, expect, vi } from 'vitest';
import sharp from 'sharp';
import { facebookConfig, facebookJpeg, graphPublisher } from './facebookPublisher.js';
const config = { id: '123', name: 'Página de teste', token: 'fixture-only', version: 'v23.0' };
it('requires explicit activation and a complete Page configuration', () => {
  expect(facebookConfig({})).toBeNull();
  expect(facebookConfig({ FACEBOOK_ENABLED: 'true', FACEBOOK_PAGE_ID: '123' })).toBeNull();
});
it('stages JPEG bytes and publishes ordered native attachments without a URL card', async () => {
  const webp = await sharp({ create: { width: 9, height: 7, channels: 3, background: 'white' } })
    .webp()
    .toBuffer();
  const jpeg = await facebookJpeg(webp);
  expect(await sharp(jpeg).metadata()).toMatchObject({ format: 'jpeg', width: 9, height: 7 });
  expect(await facebookJpeg(jpeg)).toBe(jpeg);
  const request = vi.fn<typeof fetch>(async () => Response.json({ id: '41' }));
  const read = vi.fn(async () => ({
    buffer: webp,
    contentType: 'image/webp',
    etag: 'fixture',
    until: 1,
  }));
  const publisher = graphPublisher(config, request, read);
  expect(await publisher.upload('master')).toBe('41');
  expect(read).toHaveBeenCalledWith('master');
  const [url, init] = request.mock.calls[0]!;
  expect(url).toBe('https://graph.facebook.com/v23.0/123/photos');
  const upload = init!.body as FormData;
  expect(upload.get('published')).toBe('false');
  expect((upload.get('source') as Blob).type).toBe('image/jpeg');
  request.mockResolvedValueOnce(Response.json({ id: '123_45' }));
  expect(await publisher.publish(['41', '42'], 'Descrição')).toBe('123_45');
  const feed = request.mock.calls[1]!;
  expect(feed[0]).toMatch(/\/123\/feed$/);
  expect(Object.fromEntries((feed[1]!.body as URLSearchParams).entries())).toEqual({
    message: 'Descrição',
    'attached_media[0]': '{"media_fbid":"41"}',
    'attached_media[1]': '{"media_fbid":"42"}',
  });
});
it('accepts only published Page posts with exactly the staged photos when reconciling', async () => {
  const request = vi.fn<typeof fetch>();
  const publisher = graphPublisher(config, request);
  for (const match of [true, false]) {
    request
      .mockResolvedValueOnce(Response.json({ page_story_id: '123_1' }))
      .mockResolvedValueOnce(
        Response.json({
          id: '123_1',
          is_published: true,
          attachments: {
            data: [{ subattachments: { data: [{ target: { id: match ? '41' : '40' } }] } }],
          },
        }),
      );
    expect(await publisher.confirmedPost(['41'])).toBe(match ? '123_1' : null);
  }
});
it('appends the gallery permalink to the current message once', async () => {
  const href = 'https://www.facebook.com/fixture/posts/2';
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ permalink_url: href }))
    .mockResolvedValueOnce(Response.json({ message: 'Texto editado' }))
    .mockResolvedValueOnce(Response.json({ success: true }))
    .mockResolvedValueOnce(Response.json({ permalink_url: href }))
    .mockResolvedValueOnce(
      Response.json({ message: 'Texto editado\n\nVer todas as fotos: ' + href }),
    );
  const publisher = graphPublisher(config, request);
  await publisher.link('123_1', '123_2');
  await publisher.link('123_1', '123_2');
  expect(request.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  expect((request.mock.calls[2]![1]!.body as URLSearchParams).get('message')).toBe(
    'Texto editado\n\nVer todas as fotos: ' + href,
  );
});
