import { afterEach, describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('$lib/server/publicVehicles', () => ({ publicRequest: mock.request }));
import { GET } from './[index]/+server';
const read = (query = 'w=320') =>
  GET({
    params: { slug: 'dacia-jogger-abcdef123456', index: '0' },
    url: new URL('http://localhost/viaturas/dacia-jogger-abcdef123456/photos/0?' + query),
    request: new Request('http://localhost/photo'),
  } as Parameters<typeof GET>[0]);
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('temporary public photo failures', () => {
  it.each([502, 503, 504, 'disconnect'])('revalidates the same photo on %s', async (failure) => {
    vi.useFakeTimers();
    const version = 'a'.repeat(64);
    if (failure === 'disconnect') mock.request.mockRejectedValueOnce(new TypeError('fetch failed'));
    else mock.request.mockResolvedValueOnce(new Response(null, { status: Number(failure) }));
    mock.request.mockResolvedValueOnce(
      new Response('photo', {
        headers: { 'content-type': 'image/webp', 'x-photo-version': version },
      }),
    );
    const result = read(`v=${version}&w=800`);
    await vi.advanceTimersByTimeAsync(200);
    expect(mock.request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(750);
    expect(await (await result).text()).toBe('photo');
    expect(mock.request).toHaveBeenCalledTimes(2);
    expect(mock.request.mock.calls[1]).toEqual(mock.request.mock.calls[0]);
  });

  it('does not forward the browser attempt number or multiply browser retries', async () => {
    const version = 'a'.repeat(64);
    mock.request.mockResolvedValue(new Response(null, { status: 503 }));
    expect((await read(`retry=1&v=${version}&w=800`)).status).toBe(503);
    expect(mock.request).toHaveBeenCalledTimes(1);
    expect(mock.request).toHaveBeenCalledWith(
      `/dacia-jogger-abcdef123456/photos/0?w=800&v=${version}`,
      {},
    );
  });

  it.each([400, 403, 404, 429, 503])('respects %i and any explicit backoff', async (status) => {
    mock.request.mockResolvedValueOnce(
      new Response(null, {
        status,
        headers: status === 503 ? { 'retry-after': '60' } : {},
      }),
    );
    expect((await read()).status).toBe(status === 404 ? 404 : 503);
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it.each([503, 200])(
    'stops after one retry and rejects a different version (%i)',
    async (status) => {
      vi.useFakeTimers();
      const cancel = vi.fn();
      mock.request
        .mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), { status: 503 }))
        .mockResolvedValueOnce(
          new Response('bad', {
            status,
            headers: { 'content-type': 'image/webp', 'x-photo-version': 'b'.repeat(64) },
          }),
        );
      const result = read(`v=${'a'.repeat(64)}&w=800`);
      await vi.advanceTimersByTimeAsync(1000);
      expect((await result).status).toBe(503);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(mock.request).toHaveBeenCalledTimes(2);
    },
  );
});

it.each([200, 304])(
  'forwards a confirmed version and preserves HTTP access policy on %i',
  async (status) => {
    const version = 'a'.repeat(64);
    mock.request.mockResolvedValue(
      new Response(status === 200 ? 'bytes' : null, {
        status,
        headers: { 'content-type': 'image/webp', 'x-photo-version': version },
      }),
    );
    const result = await read(`v=${version}&w=1280`);
    expect(result.status).toBe(status);
    expect(mock.request).toHaveBeenCalledWith(
      `/dacia-jogger-abcdef123456/photos/0?w=1280&v=${version}`,
      {},
    );
    expect(result.headers.get('cache-control')).toBe(
      'private, no-cache, max-age=0, must-revalidate',
    );
  },
);
it('never caches mismatched identities or invalid photo content', async () => {
  const version = 'a'.repeat(64);
  for (const headers of [
    { 'content-type': 'image/webp', 'x-photo-version': 'b'.repeat(64) },
    { 'content-type': 'text/html', 'x-photo-version': version },
  ]) {
    mock.request.mockResolvedValue(new Response('bad', { headers }));
    const result = await read(`v=${version}&w=320`);
    expect(result.status).toBe(503);
    expect(result.headers.get('cache-control')).toBe('no-store');
  }
});
it('does not silently drop a malformed/repeated version', async () => {
  for (const query of ['w=320&v=bad', `w=320&v=${'a'.repeat(64)}&v=${'b'.repeat(64)}`])
    expect((await read(query)).status).toBe(400);
  expect(mock.request).not.toHaveBeenCalled();
});

it('delivers the first chunk before the backend body finishes, preserving bytes', async () => {
  let source!: ReadableStreamDefaultController<Uint8Array>;
  mock.request.mockResolvedValue(
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          source = controller;
        },
      }),
      { headers: { 'content-type': 'image/webp', 'content-length': '6' } },
    ),
  );
  const result = await read();
  expect(result.headers.get('x-photo-delivery')).toBe('stream-v1');
  const reader = result.body!.getReader();
  source.enqueue(new TextEncoder().encode('abc'));
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('abc');
  source.enqueue(new TextEncoder().encode('def'));
  source.close();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('def');
  expect((await reader.read()).done).toBe(true);
});

it.each(['2', '8'])(
  'fails the stream when actual bytes differ from declared length %s',
  async (length) => {
    mock.request.mockResolvedValue(
      new Response('abcdef', {
        headers: { 'content-type': 'image/webp', 'content-length': length },
      }),
    );
    const result = await read();
    await expect(result.arrayBuffer()).rejects.toThrow();
  },
);

it('rejects an oversized stream before forwarding any bytes', async () => {
  const cancel = vi.fn();
  mock.request.mockResolvedValue(
    new Response(new ReadableStream({ cancel }), {
      headers: { 'content-type': 'image/webp', 'content-length': String(21 * 1024 * 1024) },
    }),
  );
  expect((await read()).status).toBe(503);
  expect(cancel).toHaveBeenCalled();
});

it('cancels upstream delivery when the browser cancels', async () => {
  const cancel = vi.fn();
  mock.request.mockResolvedValue(
    new Response(new ReadableStream({ cancel }), {
      headers: { 'content-type': 'image/webp', 'content-length': '6' },
    }),
  );
  const result = await read();
  await result.body!.cancel();
  await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
});
describe('public photo response metadata', () => {
  it.each([200, 304])(
    'omits retired timings on %i while preserving cache policy and image bytes',
    async (status) => {
      const timing = 'photo-check;dur=12.3, photo-cache-hit;dur=0.0, photo-total;dur=12.4';
      mock.request.mockResolvedValue(
        new Response(status === 200 ? 'photo-bytes' : null, {
          status,
          headers: { 'content-type': 'image/webp', 'server-timing': timing, etag: '"photo"' },
        }),
      );
      const result = await read();
      expect(result.status).toBe(status);
      expect(result.headers.get('server-timing')).toBeNull();
      expect(result.headers.get('cache-control')).toBe(
        'private, no-cache, max-age=0, must-revalidate',
      );
      expect(await result.text()).toBe(status === 200 ? 'photo-bytes' : '');
    },
  );
  it.each([
    'database;desc="private-host"',
    'photo-check;dur=1.2, sql;desc="secret"',
    'photo-check;dur=NaN',
    'photo-check;dur=1.2;desc="private-path"',
  ])('does not expose arbitrary diagnostic metadata: %s', async (timing) => {
    mock.request.mockResolvedValue(
      new Response('photo-bytes', {
        headers: { 'content-type': 'image/webp', 'server-timing': timing },
      }),
    );
    const result = await read();
    expect(result.headers.get('server-timing')).toBeNull();
    expect(await result.text()).toBe('photo-bytes');
  });
});
