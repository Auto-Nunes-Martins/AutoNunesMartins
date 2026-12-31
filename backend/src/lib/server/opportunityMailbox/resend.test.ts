import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { addressOf, letter, ResendInbox, safeReply, type ResendMessage } from './resend.js';
import { mailUploads } from './uploads.js';

// Transport tests use injected fetch and never need a database or live credentials.
vi.mock('../../../db.js', () => ({ prisma: {} }));
vi.mock('../../../env.js', () => ({ getEnv: () => ({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }) }));

const config = { id: randomUUID(), address: 'equipa@example.test', key: 'local-only' };
const root = 'https://api.resend.com/inboxes/' + config.id;
const verified = () => Response.json({ id: config.id, email_address: config.address });
const thread = randomUUID();
const person = 'comprador@example.test';
const file = { id: randomUUID(), filename: 'retoma.pdf', size: 12 };
const letterIn = (changes: Partial<ResendMessage> = {}): ResendMessage => ({
  id: randomUUID(),
  direction: 'inbound',
  from: 'João <' + person + '>',
  to: [config.address],
  reply_to: [],
  subject: 'Retoma',
  attachments: [file],
  received_at: '2026-12-30T12:00:00.000Z',
  ...changes,
});
const limited = (delay = '0') =>
  new Response(null, { status: 429, headers: { 'Retry-After': delay } });
const empty = () => Response.json({ data: [], has_more: false });

describe('Resend Inboxes transport', () => {
  it('checks one inbox per request and retries a throttled read once', async () => {
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockResolvedValueOnce(limited())
      .mockResolvedValueOnce(empty());
    const client = new ResendInbox(config, fn);
    await expect(client.list()).resolves.toEqual({ data: [], has_more: false });
    expect(fn).toHaveBeenCalledTimes(3);
    const [url, options] = fn.mock.calls[1]!;
    expect(String(fn.mock.calls[0]![0])).toBe(root);
    expect(String(url)).toBe(root + '/threads?folders=inbox%2Csent&limit=30');
    expect(options).toMatchObject({ method: 'GET', cache: 'no-store', redirect: 'error' });
    expect(fn.mock.calls[2]![0]).toBe(url);
    await client.within(1000).verify();
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry a write, keep retrying a GET, or wait out a long Retry-After', async () => {
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockImplementation(async () => limited());
    const client = new ResendInbox(config, fn);
    await expect(client.sendDraft(randomUUID(), randomUUID())).rejects.toMatchObject({
      status: 429,
    });
    expect(fn).toHaveBeenCalledTimes(2);
    await expect(client.list()).rejects.toMatchObject({ status: 429 });
    expect(fn).toHaveBeenCalledTimes(4);
    fn.mockResolvedValueOnce(limited('60'));
    await expect(client.list()).rejects.toMatchObject({ status: 429 });
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('aborts a batch after its deadline even when timeouts of individual requests have not expired', async () => {
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockImplementationOnce((_url, init) => {
        const signal = init!.signal!;
        return new Promise<Response>((_resolve, reject) => {
          if (signal.aborted) reject(signal.reason);
          else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      });
    const batch = new ResendInbox(config, fn).within(40);
    await expect(batch.list()).rejects.toMatchObject({ name: 'TimeoutError' });
    await expect(batch.list()).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('refuses another inbox or another message and a pagination loop', async () => {
    const entry = letterIn();
    const wrong = vi.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({
        id: randomUUID(),
        email_address: config.address,
      }),
    );
    await expect(new ResendInbox(config, wrong).list()).rejects.toMatchObject({ status: 403 });
    expect(wrong).toHaveBeenCalledTimes(1);
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockResolvedValueOnce(Response.json(entry))
      .mockImplementation(async () => Response.json({ has_more: true, data: [entry] }));
    const client = new ResendInbox(config, fn);
    await expect(client.message(thread, randomUUID())).rejects.toMatchObject({ status: 404 });
    await expect(client.messages(thread)).rejects.toMatchObject({ status: 503 });
    expect(fn.mock.calls.at(-1)?.[0]).toBe(
      root + '/threads/' + thread + '/emails?limit=100&after=' + entry.id,
    );
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it.each([
    'https://resend.app.invalid/document',
    'http://cdn.resend.app/doc',
    'https://someone:password@cdn.resend.app/doc',
    'https://cdn.resend.app:444/doc',
  ])('does not forward a file request to %s', async (download_url) => {
    const message = letterIn();
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockResolvedValueOnce(Response.json(message))
      .mockResolvedValueOnce(
        Response.json({
          id: file.id,
          download_url,
          expires_at: new Date(Date.now() + 60000).toISOString(),
        }),
      );
    const client = new ResendInbox(config, fn);
    await expect(client.attachment(thread, message.id, file.id)).rejects.toMatchObject({
      status: 503,
    });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('only fetches a file if it belongs to the selected email', async () => {
    const message = letterIn();
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockResolvedValueOnce(Response.json(message));
    await expect(
      new ResendInbox(config, fn).attachment(thread, message.id, randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('uses the sent email id for the download after verifying the mailbox message id', async () => {
    const message = letterIn({ direction: 'outbound', from: config.address, to: [person] });
    const providerId = randomUUID();
    const fn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(verified())
      .mockResolvedValueOnce(Response.json(message))
      .mockResolvedValueOnce(
        Response.json({
          id: file.id,
          download_url: 'https://cdn.resend.app/mock',
          expires_at: new Date(Date.now() + 60000).toISOString(),
        }),
      )
      .mockResolvedValueOnce(new Response('test'));
    const result = await new ResendInbox(config, fn).attachment(
      thread,
      message.id,
      file.id,
      providerId,
    );
    expect(await new Response(result.body).text()).toBe('test');
    expect(fn.mock.calls[1]?.[0]).toBe(root + '/threads/' + thread + '/emails/' + message.id);
    expect(fn.mock.calls[2]?.[0]).toBe(
      'https://api.resend.com/emails/' + providerId + '/attachments/' + file.id,
    );
    expect(fn.mock.calls[3]?.[1]).toMatchObject({ redirect: 'error', cache: 'no-store' });
    expect(fn.mock.calls[3]?.[1]?.headers).toBeUndefined();
  });

  it('uses the single destination Resend would reply to and never inserts HTML into the conversation', () => {
    const entry = letterIn({
      html: '<p>Olá <b>equipa</b>.</p><img src="https://example.test/track">',
    });
    expect(letter(entry).body).toContain('Olá equipa');
    expect(letter(entry).body).not.toContain('https://');
    expect(addressOf('Falso\n<' + person + '>')).toBeNull();
    expect(safeReply(entry, person)).toBe(true);
    expect(safeReply({ ...entry, reply_to: [person, 'outro@example.test'] }, person)).toBe(false);
    expect(
      safeReply({ ...entry, direction: 'outbound', to: [person, config.address] }, person),
    ).toBe(false);
  });

  it('requires a valid base64 encoding, a matching file signature, a safe filename and size limits', () => {
    const pdf = { filename: 'retoma.pdf', content: Buffer.from('%PDF-1.6').toString('base64') };
    expect(mailUploads([pdf])).toEqual([{ ...pdf, content_type: 'application/pdf' }]);
    expect(() => mailUploads([{ ...pdf, filename: '../retoma.pdf' }])).toThrow();
    expect(() => mailUploads([{ ...pdf, filename: 'retoma.jpg' }])).toThrow();
    expect(() => mailUploads([{ ...pdf, content: pdf.content + '=' }])).toThrow();
    expect(() => mailUploads(Array(6).fill(pdf))).toThrow();
    const four = Buffer.alloc(4194304);
    four.write('%PDF-');
    const large = { ...pdf, content: four.toString('base64') };
    expect(() => mailUploads([large, large, pdf])).toThrow();
  });
});
