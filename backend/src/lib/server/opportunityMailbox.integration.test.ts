import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { Webhook } from 'svix';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import type { InboxPage, OpportunityDetail, OpportunityList } from '@anm/types';

const { dbUrl } = vi.hoisted(() => {
  const dbUrl = process.env.ANM_OPPORTUNITY_TEST_DATABASE_URL;
  if (dbUrl) {
    const url = new URL(dbUrl);
    if (
      url.protocol !== 'postgresql:' ||
      url.hostname !== '127.0.0.1' ||
      !/^\/anm_opportunity_test(?:_[a-f0-9]+)?$/.test(url.pathname)
    )
      throw new Error('Use an isolated anm_opportunity_test database on 127.0.0.1.');
  }
  return { dbUrl };
});
vi.mock('../../db.js', async () => {
  const { PrismaClient } = await import('@prisma/client');
  return { prisma: dbUrl ? new PrismaClient({ datasourceUrl: dbUrl }) : {} };
});
vi.mock('../../env.js', () => ({
  getEnv: () => ({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CLERK_SECRET_KEY: 'fixture-review-secret',
  }),
}));
vi.mock('@clerk/express', () => ({
  getAuth: (req: Request) => ({ userId: req.get('x-fixture-user') }),
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  createClerkClient: () => ({
    users: {
      getUser: () => {
        throw Error('External Clerk is unavailable in this test');
      },
    },
  }),
}));

import { prisma } from '../../db.js';
import { createOpportunityRouter } from '../../routes/opportunities.js';
import { createPublicContactRouter } from '../../routes/public/publicContact.js';
import { createOpportunityWebhook } from '../../routes/webhooks/opportunityEmail.js';

import { contactBudgetDatabase } from './contactBudgetDatabase.js';
import { createContactBudgetStore } from './contactBudget.js';
import { recordWebOpportunity } from './opportunityIntake.js';
import { readContactNotifications } from './contactNotifications.js';
import { taskDay } from './taskDay.js';
import { saleOpportunityMatches, recordOpportunitySale } from './opportunityService.js';
import { getCustomerForDetail } from './customerService.js';
import { ResendInbox, type ResendMessage } from './opportunityMailbox/resend.js';
import { scanMailbox } from './opportunityMailbox/sync.js';

describe.skipIf(!dbUrl)('Resend Inboxes · commercial triage on an isolated database', () => {
  const account = { id: randomUUID(), address: 'vendas@example.test', key: 'mock-only' };
  const secret = 'whsec_' + Buffer.from(randomUUID()).toString('base64');
  const contactKey = randomUUID();
  const clerkId = randomUUID();
  const otherClerk = randomUUID();
  const inactive = randomUUID();
  const buyer = 'cliente-' + randomUUID() + '@example.test';
  const display = 'Marta Alves <' + buyer + '>';
  const attachment = { id: randomUUID(), filename: 'retoma.pdf', size: 9 };
  const inbox = new Map<string, ResendMessage[]>();
  const json = (body: unknown, status = 200) => Response.json(body, { status });
  const sequence = new Map<string, { to: string[]; subject: string; text: string }>();
  const outgoingIds: string[] = [];
  let offline = false;
  let missingThread: string | null = null;
  let excludedFolder: string | null = null;
  let timeout = false;
  let delaySearch = false;
  let beforeAcknowledgement:
    | ((provider: string, thread: string, entry: ResendMessage) => Promise<void>)
    | undefined;
  let address = account.address;
  let illegalLink = false;
  let seller = '';
  let server: Server;
  let base: string;
  let siteId = '';
  let eventId = '';
  let thread = '';
  let ref = '';
  let newId = '';
  let customerId = '';
  let now = Date.now();
  function message(options: Partial<ResendMessage> = {}): ResendMessage {
    return {
      id: randomUUID(),
      from: display,
      to: [account.address],
      subject: 'Audi A3',
      direction: 'inbound',
      text: 'Queria ver o Audi amanhã.',
      attachments: [],
      reply_to: [],
      received_at: new Date(++now).toISOString(),
      ...options,
    };
  }
  const provider = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === 'cdn.resend.app') {
      expect(new Headers(init?.headers).get('authorization')).toBeNull();
      return new Response('PDF TESTE');
    }
    expect(url.origin).toBe('https://api.resend.com');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ' + account.key);
    if (offline) return json({ message: 'do not expose this provider error' }, 503);
    if (url.pathname.startsWith('/emails/receiving/')) {
      return json({
        ...attachment,
        download_url: illegalLink ? 'https://other.invalid/file' : 'https://cdn.resend.app/file',
        expires_at: new Date(Date.now() + 300000).toISOString(),
      });
    }
    if (url.pathname.startsWith('/emails/')) {
      if (delaySearch) return json({}, 404);
      const id = url.pathname.split('/')[2];
      return json({ id, to: [buyer], message_id: '<' + id + '@example.test>' });
    }
    const prefix = '/inboxes/' + account.id;
    expect(url.pathname.startsWith(prefix)).toBe(true);
    const path = url.pathname.slice(prefix.length);
    if (path === '') return json({ id: account.id, email_address: address });
    if (path === '/threads/search' && delaySearch) return json({ has_more: false, data: [] });
    if (path === '/threads' || path === '/threads/search') {
      const all = [...inbox]
        .map(([id, items]) => {
          const last = items.at(-1)!;
          return {
            ...last,
            id,
            folder: items.some((m) => m.direction === 'inbound') ? 'inbox' : 'sent',
            email_count: items.length,
            has_attachment: !!last.attachments.length,
          };
        })
        .sort((a, b) => b.received_at.localeCompare(a.received_at));
      const after = url.searchParams.get('after');
      const start = after ? all.findIndex((entry) => entry.id === after) + 1 : 0;
      const limit = Number(url.searchParams.get('limit'));
      return json({ has_more: start + limit < all.length, data: all.slice(start, start + limit) });
    }
    if (init?.method === 'POST') {
      expect(new Headers(init.headers).get('idempotency-key')).toMatch(/^opportunity\//);
      if (path.endsWith('/send')) expect(init.body).toBeUndefined();
      const body = JSON.parse(String(init.body ?? '{}'));
      if (path === '/drafts') {
        const id = randomUUID();
        sequence.set(id, body);
        return json({ id });
      }
      const isReply = path.endsWith('/reply');
      const data = isReply ? body : sequence.get(path.split('/')[2]!);
      const providerId = randomUUID();
      outgoingIds.push(providerId);
      if (timeout) throw new Error('connection lost');
      const target = isReply ? path.split('/')[2]! : randomUUID();
      const entry = message({
        id: isReply ? providerId : randomUUID(),
        message_id: '<' + providerId + '@example.test>',
        from: account.address,
        to: data.to ?? [buyer],
        subject: data.subject,
        text: data.text,
        direction: 'outbound',
      });
      inbox.set(target, [...(inbox.get(target) ?? []), entry]);
      await beforeAcknowledgement?.(providerId, target, entry);
      return json({ id: providerId });
    }
    const [, , id, , msg] = path.split('/');
    if (id === missingThread) return json({}, 503);
    const items = inbox.get(id!) ?? [];
    if (path === '/threads/' + id)
      return items.length
        ? json({
            object: 'inbox_thread',
            id,
            folder:
              id === excludedFolder
                ? 'spam'
                : items.some((item) => item.direction === 'inbound')
                  ? 'inbox'
                  : 'sent',
          })
        : json({}, 404);
    if (msg)
      return json(
        items.find((m) => m.id === msg) ?? {},
        items.some((m) => m.id === msg) ? 200 : 404,
      );
    // Deliberately short provider pages, even if the request asks for 100.
    const cursor = url.searchParams.get('after');
    const start = cursor ? items.findIndex((m) => m.id === cursor) + 1 : 0;
    return json({ has_more: start + 2 < items.length, data: items.slice(start, start + 2) });
  });
  const forward = vi.fn<typeof fetch>();
  const call = (path: string, method = 'GET', body?: unknown, user: string = clerkId) =>
    fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-fixture-user': user },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  async function get<T>(path: string) {
    const response = await call(path);
    expect(response.status, await response.clone().text()).toBe(200);
    return response.json() as Promise<T>;
  }
  const details = (id = siteId) => get<OpportunityDetail>('/' + id + '?vista=conversa');
  const triage = (id?: string) => get<InboxPage>('/inbox' + (id ? '?thread=' + id : ''));
  const poll = () => call('/inbox/refresh', 'POST');
  const alertList = async () =>
    (
      await readContactNotifications(
        {
          query: (sql, params = []) => prisma.$queryRawUnsafe(sql, ...params),
        },
        seller,
      )
    ).items;
  function envelope(id: string, item: ResendMessage) {
    return {
      source: 'system',
      inbox_id: account.id,
      thread_id: id,
      email_id: item.id,
      thread: {
        object: 'inbox_thread',
        id,
        subject: item.subject,
        folder: 'inbox',
        labels: [],
        read: false,
      },
      email: {
        id: item.id,
        direction: item.direction,
        from: item.from,
        to: item.to,
        cc: [],
        bcc: [],
        reply_to: item.reply_to,
        subject: item.subject,
        message_id: item.message_id,
        attachments: item.attachments,
        read: false,
        received_at: item.received_at,
      },
    };
  }
  const signed = (
    type: string,
    data: unknown,
    valid = true,
    delivery?: { id: string; timestamp: Date; createdAt?: string },
  ) => {
    const id = delivery?.id ?? 'msg_' + randomUUID();
    const timestamp = delivery?.timestamp ?? new Date();
    const body = JSON.stringify({
      type,
      data,
      created_at: delivery?.createdAt ?? timestamp.toISOString(),
    });
    return fetch(base + '/webhook', {
      method: 'POST',
      body,
      headers: {
        'content-type': 'application/json',
        'svix-id': id,
        'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
        'svix-signature': valid ? new Webhook(secret).sign(id, timestamp, body) : 'invalid',
      },
    });
  };
  beforeAll(async () => {
    for (const id of [otherClerk, clerkId]) {
      seller = (
        await prisma.user.create({
          data: {
            clerkId: id,
            name: 'Equipa de teste',
            role: 'MANAGER',
            email: 'equipa@example.test',
          },
        })
      ).id;
    }
    await prisma.user.create({
      data: {
        clerkId: inactive,
        name: 'Utilizador inativo',
        role: 'MANAGER',
        email: 'inativo@example.test',
        deactivatedAt: new Date(),
      },
    });
    const app = express();
    const mail = { enabled: true, inbox: account, webhookSecret: secret };
    app.use('/webhook', createOpportunityWebhook(prisma, mail, provider));
    // Match the production split. The mail route owns the larger parser after requireUser.
    const parse = express.json({ limit: '1mb' });
    app.use((req, res, next) => {
      if (req.method === 'POST' && /^\/[^/]+\/email\/?$/.test(req.path)) return next();
      return parse(req, res, next);
    });
    const store = createContactBudgetStore(
      contactBudgetDatabase(prisma),
      contactKey,
      { daily: 10000, monthly: 50000 },
      recordWebOpportunity,
      true,
    );
    app.use(
      '/contact',
      createPublicContactRouter({ enabled: true, relaySecret: contactKey }, forward, store),
    );
    app.use(createOpportunityRouter(mail, provider));
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await prisma.$disconnect();
  });

  it('accepts a form exactly once without an internal forwarding loop', async () => {
    const requestId = randomUUID();
    const form = () =>
      fetch(base + '/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-contact-relay': contactKey },
        body: JSON.stringify({
          requestId,
          email: buyer,
          name: 'Marta Alves',
          subject: 'BMW Série 1',
          message: 'Queria ver o BMW.',
          page: '/viaturas',
        }),
      });
    expect((await Promise.all([form(), form()])).map((r) => r.status)).toEqual([202, 202]);
    expect(forward).not.toHaveBeenCalled();
    const list = await get<OpportunityList>(
      '/?filter=por-responder&q=' + encodeURIComponent(buyer),
    );
    expect(list.total).toBe(1);
    siteId = list.items[0]!.id;
    const detail = await details();
    eventId = detail.events[0]!.id;
    expect(detail.events[0]?.body).toBe('Queria ver o BMW.');
    expect(detail.origin).toBe('WEBSITE');
  });

  it('sends from the commercial inbox once, resolving a distinct provider and mailbox id', async () => {
    const draft = {
      id: randomUUID(),
      subject: 'Re: BMW',
      body: 'Às dez está disponível.',
      replyToEventId: eventId,
    };
    const send = () => call('/' + siteId + '/email', 'POST', draft);
    expect((await Promise.all([send(), send()])).map((r) => r.status)).toEqual([200, 200]);
    expect(outgoingIds).toHaveLength(1);
    expect(await (await send()).json()).toEqual({ status: 'ACCEPTED' });
    expect(
      (await call('/' + siteId + '/email', 'POST', { ...draft, body: 'Outra mensagem' })).status,
    ).toBe(409);
    const detail = await details();
    expect(detail).toMatchObject({ threadCount: 1, needsReply: false });
    expect(detail.events.at(-1)).toMatchObject({ body: draft.body, kind: 'OUTBOUND_EMAIL' });
    const row = await prisma.opportunityEvent.findUniqueOrThrow({ where: { id: draft.id } });
    expect(row.body).toBeNull();
    expect(row.providerId).not.toBe(row.messageId);
    expect(row.emailAttachments).toBeNull();
    thread = [...inbox.keys()][0]!;
    expect(
      (await signed('email.delivered', { to: [buyer], email_id: row.providerId })).status,
    ).toBe(200);
    expect((await details()).events.at(-1)?.emailStatus).toBe('DELIVERED');
  });

  it('ingests signed wakeups and deduplicates bell notices, including paginated threads', async () => {
    const first = message({ text: 'Até amanhã.' });
    const incoming = message({ text: 'Tenho também uma retoma.', attachments: [attachment] });
    inbox.get(thread)!.push(first, incoming);
    const data = { from: display, email_id: incoming.id, to: [account.address] };
    expect((await signed('email.received', data, false)).status).toBe(400);
    expect((await details()).needsReply).toBe(false);
    expect((await signed('email.received', data)).status).toBe(200);
    expect((await signed('email.received', data)).status).toBe(200);
    const detail = await details();
    const event = detail.events.find((e) => e.body === incoming.text)!;
    expect(event).toMatchObject({ attachments: [attachment] });
    expect(detail.needsReply).toBe(true);
    expect(detail.events).toHaveLength(4);
    expect(
      (await alertList()).filter((e) => e.opportunityId === siteId && e.inboxThreadId),
    ).toHaveLength(1);
    const file = (id: string, a = attachment.id) =>
      '/inbox/' + event.threadRef + '/messages/' + id + '/files/' + a;
    const lookups = provider.mock.calls.length;
    const draft = {
      id: randomUUID(),
      subject: 'Re: retoma',
      body: 'Reunião de exemplo',
      replyToEventId: event.id,
    };
    for (const [user, status] of [
      ['', 401],
      [inactive, 403],
    ] as const) {
      expect((await call(file(event.id), 'GET', undefined, user)).status).toBe(status);
      expect((await call('/' + siteId + '/email', 'POST', draft, user)).status).toBe(status);
    }
    expect(provider.mock.calls.length).toBe(lookups);
    const download = await call(file(event.id));
    expect(download.headers.get('content-disposition')).toContain('attachment');
    expect(await download.text()).toBe('PDF TESTE');
    expect((await call(file(eventId))).status).toBe(404);
    expect((await call(file(event.id, randomUUID()))).ok).toBe(false);
    illegalLink = true;
    expect((await call(file(event.id))).status).toBe(503);
    illegalLink = false;
    const body = await prisma.opportunityEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(body).toMatchObject({ body: null, emailAttachments: null });
    await expect(
      prisma.opportunityEvent.update({ where: { id: event.id }, data: { body: 'Não guardar.' } }),
    ).rejects.toThrow();
  });

  it('does not auto-merge the same address and supports archiving and restoring without deleting', async () => {
    const separate = randomUUID();
    inbox.set(separate, [
      message({ text: null, html: '<p>Outro pedido.</p><img src="https://invalid.example/a">' }),
    ]);
    expect((await poll()).status).toBe(200);
    const page = await triage();
    expect(page.mailbox.waiting).toBe(1);
    ref = page.items[0]!.id;
    const selected = (await triage(ref)).selected!;
    expect(selected.messages[0]?.body).toContain('Outro pedido.');
    expect(selected.messages[0]?.body).not.toContain('<img');
    expect(selected.suggestions.map((o) => o.id)).toEqual([siteId]);
    expect((await alertList()).some((n) => n.inboxThreadId === ref && !n.opportunityId)).toBe(true);
    const archive = () =>
      call('/inbox/' + ref, 'POST', { action: 'archive', revision: selected.revision });
    expect((await archive()).status).toBe(200);
    expect((await archive()).status).toBe(409);
    expect((await triage()).mailbox).toMatchObject({ archived: 1, waiting: 0 });
    expect((await alertList()).some((n) => n.inboxThreadId === ref)).toBe(false);
    const archived = await get<InboxPage>('/inbox?folder=archived');
    expect(
      (
        await call('/inbox/' + ref, 'POST', {
          action: 'restore',
          revision: archived.items[0]!.revision,
        })
      ).status,
    ).toBe(200);
    expect((await triage()).mailbox.waiting).toBe(1);
    expect(inbox.has(separate)).toBe(true);
  });

  it('creates one opportunity in a race between two team members, without inventing a WEB event', async () => {
    const revision = (await triage(ref)).selected!.revision;
    const create = (user: string) =>
      call(
        '/inbox/' + ref,
        'POST',
        {
          action: 'create',
          revision,
          name: 'Marta Alves',
          subject: 'Audi A3',
        },
        user,
      );
    const results = await Promise.all([create(clerkId), create(otherClerk)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    newId = (await results.find((r) => r.ok)!.json()).opportunityId;
    expect(newId).not.toBe(siteId);
    const detail = await details(newId);
    expect(detail.origin).toBe('EMAIL');
    expect(detail.events.map((e) => e.kind)).toEqual(['INBOUND_EMAIL']);
    expect((await triage()).total).toBe(0);
    expect((await triage(ref)).selected?.opportunityId).toBe(newId);
  });

  it('links only after confirmation and replies inside the selected thread, with validated files', async () => {
    const id = randomUUID();
    const msg = message({ subject: 'A visita ao BMW', text: 'Também pode ser às 11?' });
    inbox.set(id, [msg]);
    await poll();
    const row = (await triage()).items[0]!;
    const select = (await triage(row.id)).selected!;
    expect(select.suggestions).toHaveLength(2);
    expect(
      (
        await call('/inbox/' + row.id, 'POST', {
          action: 'link',
          revision: row.revision,
          opportunityId: siteId,
        })
      ).status,
    ).toBe(200);
    const detail = await details();
    expect(detail.threadCount).toBe(2);
    const reply = detail.events.find((event) => event.body === msg.text)!;
    const email = {
      id: randomUUID(),
      body: 'Confirmado.',
      subject: 'Re: Visita',
      replyToEventId: reply.id,
    };
    const path = '/' + siteId + '/email';
    expect((await call('/' + newId + '/email', 'POST', email)).status).toBe(400);
    expect(
      (
        await call(path, 'POST', {
          ...email,
          attachments: [{ filename: 'contrato.pdf', content: 'YWJj' }],
        })
      ).status,
    ).toBe(400);
    const attachments = [
      { filename: 'proposta.pdf', content: Buffer.from('%PDF-1.6').toString('base64') },
    ];
    expect(await (await call(path, 'POST', { ...email, attachments })).json()).toMatchObject({
      status: 'ACCEPTED',
    });
    expect(inbox.get(id)?.at(-1)?.text).toBe(email.body);
    expect((await details(newId)).events).toHaveLength(1);
    const actual = provider.mock.calls.find(([url]) =>
      String(url).endsWith('/' + msg.id + '/reply'),
    );
    expect(JSON.parse(String(actual?.[1]?.body)).attachments[0].content_type).toBe(
      'application/pdf',
    );
  });

  it('keeps the other thread pending and never loads a thread from another opportunity', async () => {
    const state = await details();
    expect(state.needsReply).toBe(true);
    const previous = state.events.find((event) => event.body === 'Tenho também uma retoma.')!;
    expect(state.latestReceived?.id).toBe(previous.id);
    const pending = state.threads?.filter((item) => item.needsReply);
    expect(pending?.map((row) => row.id)).toEqual([previous.threadRef]);
    const scope = '?vista=conversa&conversa=' + previous.threadRef;
    expect((await call('/' + newId + scope)).status).toBe(404);
    const result = await get<OpportunityDetail>('/' + siteId + scope);
    expect(result.events.length).toBeGreaterThan(1);
    expect(result.events.every((entry) => entry.threadRef === previous.threadRef)).toBe(true);
    expect((await call('/' + siteId + scope + '&mensagem=' + eventId)).status).toBe(404);
    const answer = {
      id: randomUUID(),
      replyToEventId: previous.id,
      subject: 'Re: Retoma',
      body: 'Traga os documentos.',
    };
    expect((await call('/' + siteId + '/email', 'POST', answer)).status).toBe(200);
    expect((await details()).needsReply).toBe(false);
  });

  it('restores a pending thread if its email bounces, even after another subject was answered', async () => {
    const target = (await details()).events.find(
      (entry) => entry.body === 'Também pode ser às 11?',
    )!;
    expect((await signed('email.bounced', { to: [buyer], email_id: outgoingIds[1] })).status).toBe(
      200,
    );
    const changed = await details();
    expect(changed.needsReply).toBe(true);
    expect(changed.latestReceived?.id).toBe(target.id);
    expect(changed.threads?.filter((t) => t.needsReply).map((t) => t.id)).toEqual([
      target.threadRef,
    ]);
  });

  it('associates a customer atomically, shows prior leads and catches duplicates and stale edits', async () => {
    const customer = {
      name: 'Marta Alves',
      phone: '910 000 000',
      nif: String(Date.now()).slice(-9),
    };
    const revision = (await details()).revision;
    const create = () =>
      call('/' + siteId, 'PATCH', { action: 'create-customer', revision, customer });
    expect((await create()).status).toBe(200);
    expect((await create()).status).toBe(409);
    const first = await details();
    customerId = first.customer!.id;
    expect(first.customer?.phone).toBe('910000000');
    expect(await getCustomerForDetail(customerId)).not.toHaveProperty('opportunities');
    const customerView = (await getCustomerForDetail(customerId, true))!;
    const history = customerView.opportunities!;
    expect(customerView.lastContactDate?.toISOString()).toBe(first.events.at(-1)?.createdAt);
    expect(history.map((item) => item.id)).toEqual([siteId]);
    expect(history[0]).not.toHaveProperty('events');
    const next = await details(newId);
    expect(next.customers?.map((row) => row.id)).toEqual([customerId]);
    expect(
      (
        await call('/' + newId, 'PATCH', {
          action: 'create-customer',
          revision: next.revision,
          customer,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await call('/' + newId, 'PATCH', {
          action: 'customer',
          revision: next.revision,
          customerId,
        })
      ).status,
    ).toBe(200);
    expect((await details(newId)).related?.[0]?.id).toBe(siteId);
    expect(
      (await getCustomerForDetail(customerId, true))!.opportunities!.map((item) => item.id).sort(),
    ).toEqual([siteId, newId].sort());
    expect(await prisma.customer.count({ where: { email: buyer } })).toBe(1);
    expect((await getCustomerForDetail(customerId))!.lastContactDate).toEqual(
      customerView.lastContactDate,
    );
  });

  it('refuses a changed Reply-To and cannot send an email twice after a timeout', async () => {
    const incoming = message({ reply_to: ['third@example.test'], text: 'Não redirecionar.' });
    inbox.get(thread)!.push(incoming);
    await poll();
    const entry = (await details()).events.find((m) => m.body === incoming.text)!;
    expect(entry.replyRestricted).toBe(true);
    const draft = {
      id: randomUUID(),
      subject: 'Re: Visita',
      body: 'Até amanhã.',
      replyToEventId: entry.id,
    };
    const send = (payload: unknown) => call('/' + siteId + '/email', 'POST', payload);
    expect((await send(draft)).status).toBe(409);
    const count = outgoingIds.length;
    const fresh = { id: randomUUID(), body: 'Confirmo o horário.', subject: 'Visita' };
    timeout = true;
    expect(await (await send(fresh)).json()).toMatchObject({ status: 'UNCERTAIN' });
    expect(await (await send(fresh)).json()).toMatchObject({ status: 'UNCERTAIN' });
    expect((await send({ ...fresh, id: randomUUID() })).status).toBe(409);
    expect(outgoingIds.length).toBe(count + 1);
    timeout = false;
  });

  it('keeps commercial history available if offline or the wrong inbox is configured', async () => {
    offline = true;
    const row = await details();
    expect(row.events.some((event) => event.unavailable)).toBe(true);
    expect(row.events.find((event) => event.kind === 'WEB')?.body).toBe('Queria ver o BMW.');
    expect(row.customer?.id).toBe(customerId);
    expect((await poll()).status).toBe(503);
    expect((await triage()).mailbox.unavailable).toBe(true);
    offline = false;
    address = 'outra@example.test';
    expect((await poll()).status).toBe(503);
    expect(
      (await details()).events.some((event) => event.kind === 'INBOUND_EMAIL' && event.body),
    ).toBe(false);
    address = account.address;
    expect((await poll()).status).toBe(200);
    expect((await triage()).mailbox.unavailable).toBe(false);
    expect((await call('/inbox', 'GET', null, '')).status).toBe(401);
  });

  it('alerts on a late response without reopening the closed sale process', async () => {
    const current = await details();
    expect(
      (
        await call('/' + siteId, 'PATCH', {
          action: 'lost',
          revision: current.revision,
          body: 'Adiou a compra.',
        })
      ).status,
    ).toBe(200);
    now = Date.now();
    const followUp = message({ text: 'Regressei ao stand.' });
    inbox.get(thread)!.push(followUp);
    expect((await poll()).status).toBe(200);
    const closed = await details();
    expect(closed).toMatchObject({ state: 'LOST', needsReply: false });
    expect(closed.events.some((m) => m.body === 'Regressei ao stand.')).toBe(true);
    expect((await getCustomerForDetail(customerId))!.lastContactDate?.toISOString()).toBe(
      followUp.received_at,
    );
    expect((await alertList()).some((e) => e.inboxThreadId && e.opportunityId === siteId)).toBe(
      true,
    );
  });

  it('recovers a delayed send without ever repeating the outbound request', async () => {
    const before = outgoingIds.length;
    const draft = { id: randomUUID(), subject: 'Audi', body: 'Podemos combinar a visita às onze.' };
    const send = () => call('/' + newId + '/email', 'POST', draft);
    delaySearch = true;
    try {
      expect(await (await send()).json()).toEqual({ status: 'ACCEPTED' });
      const event = (await details(newId)).events.find((m) => m.id === draft.id);
      expect(event).toMatchObject({ syncPending: true, body: null, emailStatus: 'ACCEPTED' });
      const stored = await prisma.opportunityEvent.findUniqueOrThrow({ where: { id: draft.id } });
      expect(stored).toMatchObject({
        messageId: null,
        threadRef: null,
        body: null,
        internetId: null,
        providerId: outgoingIds.at(-1),
      });
    } finally {
      delaySearch = false;
    }
    expect((await poll()).status).toBe(200);
    expect((await poll()).status).toBe(200);
    expect(await (await send()).json()).toEqual({ status: 'ACCEPTED' });
    const matches = (await details(newId)).events.filter((m) => m.id === draft.id);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({ body: draft.body, threadRef: expect.any(String) });
    expect(outgoingIds).toHaveLength(before + 1);
  });

  it('brings back an archived thread only for a new incoming letter', async () => {
    const separate = randomUUID();
    inbox.set(separate, [message({ subject: 'Outro assunto' })]);
    expect((await poll()).status).toBe(200);
    const archive = async () => {
      const entry = (await triage()).items[0]!;
      expect(
        (await call('/inbox/' + entry.id, 'POST', { action: 'archive', revision: entry.revision }))
          .status,
      ).toBe(200);
    };
    await archive();
    await poll();
    expect((await triage()).mailbox.waiting).toBe(0);
    inbox.get(separate)!.push(message({ text: 'Tenho mais uma questão.' }));
    await poll();
    expect((await triage()).mailbox.waiting).toBe(1);
    await archive();
  });

  it('resumes bounded scans and prevents two workers from indexing the same batch', async () => {
    for (let i = 0; i < 10; i++) inbox.set(randomUUID(), [message({ subject: 'Pedido ' + i })]);
    const sync = () => scanMailbox(prisma, new ResendInbox(account, provider), true);
    expect((await Promise.all([sync(), sync()])).filter(Boolean)).toHaveLength(1);
    expect((await triage()).mailbox.partial).toBe(true);
    await sync();
    await sync();
    expect((await triage()).mailbox).toMatchObject({ waiting: 10, partial: false });
  });

  it('continues past one unavailable thread and recovers it without duplicating other notices', async () => {
    for (let i = 0; i < 5; i++)
      inbox.set(randomUUID(), [message({ subject: 'Também chegou ' + i })]);
    missingThread = randomUUID();
    inbox.set(missingThread, [message({ subject: 'Em recuperação' })]);
    const initial = (await alertList()).length;
    await poll();
    expect((await triage()).mailbox).toMatchObject({
      waiting: 13,
      partial: true,
      unavailable: true,
    });
    await poll();
    expect((await triage()).mailbox).toMatchObject({
      waiting: 15,
      partial: false,
      unavailable: true,
    });
    missingThread = null;
    await poll();
    expect((await triage()).mailbox).toMatchObject({
      waiting: 16,
      partial: false,
      unavailable: false,
    });
    expect((await alertList()).length).toBe(initial + 6);
  });
  it('authenticates native inbox notifications and validates the mailbox, thread and direction before indexing', async () => {
    const threadId = randomUUID();
    const item = message({ subject: 'Validar a identidade' });
    inbox.set(threadId, [item]);
    const event = envelope(threadId, item);
    const calls = provider.mock.calls.length;
    expect((await signed('inbox.email.received', event, false)).status).toBe(400);
    expect(
      (await signed('inbox.email.received', { ...event, inbox_id: randomUUID() })).status,
    ).toBe(200);
    expect(
      (
        await signed('inbox.email.sent', {
          ...event,
          inbox_id: randomUUID(),
          email: { ...event.email, direction: 'outbound' },
        })
      ).status,
    ).toBe(200);
    expect(
      (await signed('inbox.email.received', { ...event, thread_id: randomUUID() })).status,
    ).toBe(400);
    expect(
      (await signed('inbox.email.received', { ...event, email_id: randomUUID() })).status,
    ).toBe(400);
    expect((await signed('inbox.email.sent', event)).status).toBe(400);
    expect(provider.mock.calls.length).toBe(calls);
    address = 'outra@example.test';
    try {
      expect((await signed('inbox.email.received', event)).status).toBe(503);
    } finally {
      address = account.address;
    }
    // A real signature cannot turn an unrelated message into a member of this thread.
    expect((await signed('inbox.email.received', envelope(threadId, message()))).status).toBe(503);
    expect(
      (
        await signed('inbox.email.sent', {
          ...event,
          email: { ...event.email, direction: 'outbound' },
        })
      ).status,
    ).toBe(503);
    excludedFolder = threadId;
    try {
      expect((await signed('inbox.email.received', event)).status).toBe(200);
    } finally {
      excludedFolder = null;
    }
    expect(await prisma.opportunityThread.count({ where: { inboxId: account.id, threadId } })).toBe(
      0,
    );
  });

  it('coalesces concurrent native, generic, replayed and out-of-order receipts without guessing a lead', async () => {
    const threadId = randomUUID();
    const earlier = message({ subject: 'Novo pedido do mesmo remetente' });
    const newest = message({ subject: 'Dados da visita', attachments: [attachment] });
    inbox.set(threadId, [earlier, newest]);
    const first = envelope(threadId, earlier);
    const current = envelope(threadId, newest);
    const delivery = { id: 'msg_' + randomUUID(), timestamp: new Date() };
    const again = () => signed('inbox.email.received', current, true, delivery);
    const count = await prisma.opportunity.count();
    const sent = outgoingIds.length;
    const wake = () =>
      signed('email.received', { to: [account.address], from: display, email_id: newest.id });
    const results = await Promise.all([again(), again(), wake()]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const lookup = () =>
      prisma.opportunityThread.findUniqueOrThrow({
        where: { inboxId_threadId: { inboxId: account.id, threadId } },
      });
    const row = await lookup();
    expect(row).toMatchObject({
      opportunityId: null,
      messageCount: 2,
      lastInboundId: newest.id,
      hasFiles: true,
    });
    expect(
      (
        await signed('inbox.email.received', first, true, {
          id: 'msg_' + randomUUID(),
          timestamp: new Date(),
          createdAt: earlier.received_at,
        })
      ).status,
    ).toBe(200);
    expect((await again()).status).toBe(200);
    expect((await wake()).status).toBe(200);
    expect((await lookup()).revision).toBe(row.revision);
    expect(
      await prisma.activityLog.count({ where: { entityType: 'inbox', entityId: row.id } }),
    ).toBe(1);
    expect((await alertList()).filter((a) => a.inboxThreadId === row.id)).toHaveLength(1);
    expect(await prisma.opportunity.count()).toBe(count);
    expect(outgoingIds.length).toBe(sent);
  });

  it('matches different send and mailbox IDs exactly without downgrading delivery or re-sending', async () => {
    const draft = {
      id: randomUUID(),
      subject: 'Revisão do horário',
      body: 'Conseguimos ver a viatura na sexta-feira.',
    };
    const sent = outgoingIds.length;
    delaySearch = true;
    try {
      expect(await (await call('/' + newId + '/email', 'POST', draft)).json()).toEqual({
        status: 'ACCEPTED',
      });
    } finally {
      delaySearch = false;
    }
    const providerId = outgoingIds.at(-1)!;
    const [threadId, items] = [...inbox].find(([, messages]) =>
      messages.some((item) => item.text === draft.body),
    )!;
    const item = items[0]!;
    expect(item.id).not.toBe(providerId);
    const tracked = () => prisma.opportunityEvent.findUniqueOrThrow({ where: { id: draft.id } });
    const status = { to: [buyer], email_id: providerId };
    expect((await signed('email.bounced', { ...status, inbox_id: randomUUID() })).status).toBe(200);
    expect((await tracked()).emailStatus).toBe('ACCEPTED');
    expect((await signed('email.delivered', status)).status).toBe(200);
    const notice = envelope(threadId, item);
    expect((await signed('inbox.email.sent', notice)).status).toBe(200);
    expect((await signed('email.sent', status)).status).toBe(200);
    expect((await signed('inbox.email.sent', notice)).status).toBe(200);
    await poll();
    expect(await tracked()).toMatchObject({
      providerId,
      messageId: item.id,
      emailStatus: 'DELIVERED',
      body: null,
    });
    expect(
      await prisma.opportunityEvent.count({ where: { inboxId: account.id, messageId: item.id } }),
    ).toBe(1);
    expect((await details(newId)).events.filter((row) => row.body === draft.body)).toHaveLength(1);
    expect((await details(siteId)).events.some((row) => row.body === draft.body)).toBe(false);
    expect(outgoingIds.length).toBe(sent + 1);
  });

  it('asks for a retry when delivery beats the send response and never guesses a pending opportunity by tag or recipient', async () => {
    const draft = {
      id: randomUUID(),
      subject: 'Momento da visita',
      body: 'Proponho terça-feira às 11h.',
    };
    const sent = outgoingIds.length;
    const delivery = { id: 'msg_' + randomUUID(), timestamp: new Date() };
    const tracked = () => prisma.opportunityEvent.findUniqueOrThrow({ where: { id: draft.id } });
    const notify = (id: string) =>
      signed(
        'email.delivered',
        { from: account.address, to: [buyer], email_id: id },
        true,
        delivery,
      );
    const interim: number[] = [];
    const seen: string[] = [];
    beforeAcknowledgement = async (id, threadId, entry) => {
      interim.push(
        (
          await signed('email.failed', {
            email_id: randomUUID(),
            to: [buyer],
            from: 'outra@example.test',
            tags: { crm_opportunity_message: draft.id },
          })
        ).status,
      );
      interim.push((await notify(id)).status);
      interim.push((await signed('inbox.email.sent', envelope(threadId, entry))).status);
      seen.push((await tracked()).emailStatus!);
    };
    try {
      expect(await (await call('/' + newId + '/email', 'POST', draft)).json()).toEqual({
        status: 'ACCEPTED',
      });
    } finally {
      beforeAcknowledgement = undefined;
    }
    expect(interim).toEqual([200, 503, 200]);
    expect(seen).toEqual(['PENDING']);
    const id = outgoingIds.at(-1)!;
    expect((await tracked()).providerId).toBe(id);
    expect(
      (
        await signed('email.sent', { to: [buyer], email_id: id }, true, {
          ...delivery,
          id: 'msg_' + randomUUID(),
        })
      ).status,
    ).toBe(200);
    expect((await notify(id)).status).toBe(200);
    expect((await notify(id)).status).toBe(200);
    expect(
      (await signed('email.bounced', { from: 'outra@example.test', to: [buyer], email_id: id }))
        .status,
    ).toBe(200);
    expect(
      (
        await signed('email.bounced', {
          from: account.address,
          to: [buyer, 'outro@example.test'],
          email_id: id,
        })
      ).status,
    ).toBe(200);
    expect((await tracked()).emailStatus).toBe('DELIVERED');
    expect((await details(newId)).events.filter((row) => row.body === draft.body)).toHaveLength(1);
    expect(outgoingIds.length).toBe(sent + 1);
  });

  it('accepts two 4 MiB attachments on the authenticated mail route and rejects a single extra byte before sending', async () => {
    const send = (files: { filename: string; content: string }[]) =>
      call('/' + newId + '/email', 'POST', {
        id: randomUUID(),
        subject: 'Documentação da visita',
        body: 'Anexos de demonstração.',
        attachments: files,
      });
    const pdf = (bytes: number) => {
      const buffer = Buffer.alloc(bytes, 32);
      buffer.write('%PDF-1.6');
      return { filename: 'exemplo.pdf', content: buffer.toString('base64') };
    };
    const part = 4 * 1024 * 1024;
    const max = pdf(part);
    const sent = outgoingIds.length;
    expect((await send([pdf(part + 1)])).status).toBe(400);
    expect((await send([max, max, pdf(8)])).status).toBe(400);
    expect((await send([pdf(part - 7), max, pdf(8)])).status).toBe(400);
    expect(outgoingIds.length).toBe(sent);
    const result = await send([max, { ...max, filename: 'outro.pdf' }]);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ status: 'ACCEPTED' });
    expect(outgoingIds.length).toBe(sent + 1);
  }, 20000);
  describe('Receção no stand sem correio', () => {
    const phone = '+99900001122',
      id = randomUUID();
    const today = taskDay().start,
      day = today.toISOString().slice(0, 10);
    const input = {
      requestId: id,
      origin: 'PHONE',
      name: 'Eva Teste',
      phone,
      subject: 'Ensaio do citadino',
      followUp: { action: 'call', date: day, time: '15:30' },
    };
    const post = (body: unknown, user = clerkId) => call('/manual', 'POST', body, user);
    const tomorrow = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);

    it('authenticates, rejects forged assignments and deduplicates concurrent calls without sending anything', async () => {
      const count = await prisma.task.count(),
        sent = outgoingIds.length;
      expect((await post(input, inactive)).status).toBe(403);
      expect((await post({ ...input, ownerId: seller })).status).toBe(400);
      expect(
        (await post({ ...input, followUp: { action: 'call', date: day, time: '25:00' } })).status,
      ).toBe(400);
      const results = await Promise.all([post(input), post(input)]);
      for (const saved of results) expect(await saved.json()).toEqual({ id });
      expect((await post({ ...input, subject: 'Outra coisa' })).status).toBe(409);
      expect((await post(input, otherClerk)).status).toBe(409);
      expect(await prisma.task.count()).toBe(count + 1);
      const request = await details(id);
      expect(request).toMatchObject({
        origin: 'PHONE',
        hasEmail: false,
        buyerEmail: null,
        contactPhone: phone,
        needsReply: false,
        customer: null,
        subject: input.subject,
        nextTask: { title: 'Ligar a Eva Teste', dueTime: '15:30', editable: true },
      });
      expect(request.nextTask!.dueDate?.slice(0, 10)).toBe(day);
      expect(request.followUp).toMatchObject({ dueTime: '15:30' });
      const queue = await get<OpportunityList>('/?preview=1&q=' + encodeURIComponent('000 011 22'));
      expect(queue.items[0]?.id).toBe(id);
      expect(queue.preview).toMatchObject({ contactPhone: phone, message: null, customer: null });
      const other = await (await call('/' + id, 'GET', undefined, otherClerk)).json();
      expect(other.nextTask).toMatchObject({ editable: false, dueDate: null });
      expect(JSON.stringify(other)).not.toContain('15:30');
      expect(JSON.stringify(other)).not.toContain('Ligar a Eva');
      expect(
        await prisma.opportunityEvent.count({ where: { opportunityId: id, kind: 'CONTACT' } }),
      ).toBe(1);
      expect(outgoingIds.length).toBe(sent);
    });

    it('orders appointments, keeps the time when postponed, and requires explicit completion', async () => {
      const second = randomUUID();
      expect(
        await (
          await post({
            ...input,
            requestId: second,
            origin: 'VISIT',
            name: 'Tomás',
            phone: '+99900002122',
            followUp: { action: 'visit', date: day, time: '09:45' },
          })
        ).json(),
      ).toEqual({ id: second });
      const queue = await get<OpportunityList>('/?q=citadino');
      expect(queue.items.map((t) => t.id)).toEqual([second, id]);
      const act = async (operation: 'postpone' | 'complete') => {
        const current = await details(id),
          t = current.nextTask!;
        return call('/' + id, 'PATCH', {
          action: 'follow-up',
          operation,
          deadline: tomorrow,
          taskId: t.id,
          version: t.version,
          revision: current.revision,
        });
      };
      expect((await act('postpone')).status).toBe(200);
      const after = await details(id);
      expect(after.nextTask!.dueDate?.slice(0, 10)).toBe(tomorrow);
      expect(after.nextTask!.dueTime).toBe('15:30');
      expect((await act('complete')).status).toBe(200);
      expect(await details(id)).toMatchObject({
        followUp: null,
        nextTask: { status: 'DONE', dueTime: '15:30' },
      });
    });

    it('asks before linking a matching number, handles a changed shortlist, and never matches by guessing', async () => {
      const follow = { ...input, requestId: randomUUID(), followUp: undefined };
      const review = await (await post(follow)).json();
      expect(review.matches.requests[0].id).toBe(id);
      expect(await prisma.opportunity.findUnique({ where: { id: follow.requestId } })).toBeNull();
      const record = async (nif: string) =>
        prisma.customer.create({ data: { name: 'Pessoa ' + nif.slice(-1), nif, phone } });
      const one = await record('000000031');
      const check = await (await call('/manual/check', 'POST', { phone })).json();
      expect(check.customers).toEqual([{ id: one.id, name: one.name, phone }]);
      const two = await record('000000032');
      const stale = await (
        await post({ ...follow, reviewed: check.reviewed, customerId: one.id })
      ).json();
      expect(stale.matches.customers).toHaveLength(2);
      expect(await prisma.opportunity.count({ where: { id: follow.requestId } })).toBe(0);
      expect((await post({ ...follow, reviewed: stale.matches.reviewed, customerId })).status).toBe(
        409,
      );
      const saved = await post({ ...follow, reviewed: stale.matches.reviewed, customerId: two.id });
      expect(await saved.json()).toEqual({ id: follow.requestId });
      expect((await details(follow.requestId)).customer?.id).toBe(two.id);
      expect((await details(id)).customer).toBeNull();
      expect((await details(id)).customers).toHaveLength(2);
      expect(
        (await prisma.customer.findUniqueOrThrow({ where: { id: one.id } })).lastContactDate,
      ).toBeNull();
      expect(
        (await prisma.customer.findUniqueOrThrow({ where: { id: two.id } })).lastContactDate,
      ).not.toBeNull();
    });

    it('keeps NIF and vehicle checks, and refuses to sell through a different phone or customer', async () => {
      const requestId = randomUUID(),
        number = '+99900006001';
      const car = await prisma.vehicle.create({
        data: {
          brand: 'Mazda',
          model: 'CX-30',
          year: 2024,
          fuel: 'GASOLINE',
          purchasePrice: 11000,
          acquisitionDate: today,
        },
      });
      expect(
        (await post({ ...input, requestId, phone: number, vehicleId: 'inexistente' })).status,
      ).toBe(409);
      expect(
        await (await post({ ...input, requestId, phone: number, vehicleId: car.id })).json(),
      ).toEqual({ id: requestId });
      const create = (phone: string, nif: string) =>
        call('/' + requestId, 'PATCH', {
          action: 'create-customer',
          revision: 0,
          customer: { name: 'Marta Ensaio', phone, nif },
        });
      expect((await create(number, '')).status).toBe(400);
      expect((await create(phone, '000000033')).status).toBe(409);
      expect((await create(number, '000000033')).status).toBe(200);
      const first = await details(requestId),
        buyerId = first.customer!.id;
      expect(first.suggestedCustomerId).toBe(buyerId);
      expect(await saleOpportunityMatches(prisma, car.id, customerId)).toEqual([]);
      expect(await saleOpportunityMatches(prisma, car.id, buyerId)).toMatchObject([
        { id: requestId, manualOrigin: 'PHONE', websiteEnquiry: false },
      ]);
      const link = (customer: string) =>
        prisma.$transaction((tx) =>
          recordOpportunitySale(tx, requestId, car.id, 'not-a-sale', seller, customer, null),
        );
      await expect(link(customerId)).rejects.toMatchObject({ status: 409 });
      await prisma.customer.update({ where: { id: buyerId }, data: { phone: '+99900006002' } });
      expect(await saleOpportunityMatches(prisma, car.id, buyerId)).toEqual([]);
      expect((await details(requestId)).suggestedCustomerId).toBeNull();
      await expect(link(buyerId)).rejects.toMatchObject({ status: 409 });
    });
  });
});
