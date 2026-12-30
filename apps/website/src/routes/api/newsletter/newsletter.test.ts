import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import express from 'express';
import { expect, it, vi } from 'vitest';
import { contactBudgetFixture } from '../../../../../../backend/test/contactBudgetFixture';
import { createNewsletterRouter } from '../../../../../../backend/src/routes/public/newsletter';
import { POST } from './+server';

const env = vi.hoisted(() => ({
  CONTACT_RELAY_SECRET: 'newsletter-test-only-'.repeat(2),
  INTERNAL_BACKEND_URL: '',
}));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://127.0.0.1:9' }));

it('only adds or removes verified addresses, once, without sending real email', async () => {
  const { db, database } = await contactBudgetFixture();
  const send = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ id: 'example' }));
  const app = express();
  const config = {
    enabled: false, secret: env.CONTACT_RELAY_SECRET,
    apiKey: 'fixture', from: 'stand@example.org', daily: 10,
  };
  app.use('/api/public/newsletter', express.json(), createNewsletterRouter(config, database, send));
  const server = createServer(app);
  try {
    await db.exec(readFileSync(new URL(
      '../../../../../../backend/prisma/migrations/20261229000100_newsletter_subscriptions/migration.sql', import.meta.url,
    ), 'utf8'));
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    env.INTERNAL_BACKEND_URL = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
    const url = new URL('https://stand.example.org/api/newsletter');
    const submit = async (action = 'subscribe', code?: string, email = 'Test@example.org') => {
      const result = await POST({
        request: new Request(url, {
          method: 'POST', headers: { origin: url.origin, 'content-type': 'application/json' },
          body: JSON.stringify({ email, code, action }),
        }),
        url, getClientAddress: () => '192.0.2.3',
      } as Parameters<typeof POST>[0]);
      return result.status;
    };
    const subscribers = async () => (await db.query('SELECT email FROM "NewsletterSubscription"')).rows;
    const pin = () => String(send.mock.lastCall?.[1]?.body).match(/código no site: (\d{6})/)![1]!;
    expect(await submit()).toBe(503);
    config.enabled = true;
    expect(await submit('subscribe', undefined, 'invalid')).toBe(400);
    expect(send).not.toHaveBeenCalled();
    expect(await submit()).toBe(202);
    expect(await subscribers()).toEqual([]);
    const first = pin();
    expect(await submit('unsubscribe', first)).toBe(400);
    const results = await Promise.all([submit('subscribe', first), submit('subscribe', first)]);
    expect(results.sort()).toEqual([200,400]);
    expect(await subscribers()).toEqual([{ email: 'test@example.org' }]);
    expect(await submit()).toBe(202);
    expect(await submit('subscribe', pin())).toBe(200);
    expect(await subscribers()).toHaveLength(1);
    expect(await submit('unsubscribe')).toBe(202);
    expect(await submit('unsubscribe', pin())).toBe(200);
    expect(await subscribers()).toEqual([]);
    expect(await submit()).toBe(429);
    expect(await submit('subscribe', undefined, 'late@example.org')).toBe(202);
    await db.exec(`UPDATE "NewsletterChallenge" SET "expiresAt"=now()-interval '1 minute'`);
    expect(await submit('subscribe', pin(), 'late@example.org')).toBe(400);
    send.mockRejectedValueOnce(new Error('offline'));
    expect(await submit('subscribe', undefined, 'another@example.org')).toBe(502);
    expect(await subscribers()).toEqual([]);
  } finally {
    server.closeAllConnections();
    server.close();
    await db.close();
  }
}, 30000);
