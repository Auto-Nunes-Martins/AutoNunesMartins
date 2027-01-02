import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { Webhook } from 'svix';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import type { OpportunityDetail, OpportunityList, OpportunityRouting } from '@anm/types';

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
import dashboard from '../../routes/dashboard/dashboard.js';
import { createOpportunityRouter } from '../../routes/opportunities.js';
import { createPublicContactRouter } from '../../routes/public/publicContact.js';
import { createOpportunityWebhook } from '../../routes/webhooks/opportunityEmail.js';
import sales from '../../routes/sales.js';
import tasks from '../../routes/tasks/tasks.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { contactBudgetDatabase } from './contactBudgetDatabase.js';
import { createContactBudgetStore } from './contactBudget.js';
import { recordWebOpportunity } from './opportunityIntake.js';
import { readContactNotifications, markContactSeen } from './contactNotifications.js';
import type { OpportunityMailConfig } from './opportunityEmail.js';

describe.skipIf(!dbUrl)('commercial enquiries across HTTP and PostgreSQL', () => {
  let server: Server;
  let origin = '';
  let alice: string;
  let bruno: string;
  let inactive: string;
  let listing: string;
  let otherListing: string;
  let buyerId: string;
  let mainOpportunity: string;
  let mailOpportunity: string;
  const suffix = randomUUID().slice(0, 8);
  const buyerEmail = `ines-${suffix}@example.test`;
  const slug = 'fixture-' + suffix;
  const relaySecret = 'local-test-only'.repeat(3);
  const mail: OpportunityMailConfig = {
    enabled: true,
    sendKey: 'fixture-send',
    from: 'equipa@example.test',
    standMailbox: 'stand@example.test',
    receivingKey: 'fixture-receive',
    inboundDomain: 'respostas.example.test',
    replySecret: 'test-correlation-only'.repeat(3),
    webhookSecret: 'whsec_' + Buffer.from('fake-signing-key-only'.repeat(3)).toString('base64'),
  };
  const send = vi.fn<typeof fetch>();
  const transport = vi.fn<typeof fetch>();
  const receive = vi.fn<typeof fetch>();
  const json = (body: unknown, init?: ResponseInit) => Response.json(body, init);

  const staff = (user = alice) => ({
    'Content-Type': 'application/json',
    'x-fixture-user': user,
  });
  const call = (path: string, method = 'GET', body?: unknown, user = alice) =>
    fetch(origin + path, {
      method,
      headers: staff(user),
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  async function get<T>(path: string, user?: string): Promise<T> {
    const response = await call(path, 'GET', undefined, user);
    expect(response.status, await response.clone().text()).toBe(200);
    return response.json();
  }
  const route = '/api/opportunities';
  const detail = (id: string) => get<OpportunityDetail>(route + '/' + id);
  const patch = (id: string, body: unknown, user?: string) =>
    call(route + '/' + id, 'PATCH', body, user);
  const publicContact = (options: Record<string, string> = {}) =>
    fetch(origin + '/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-contact-relay': relaySecret,
        'x-contact-client': randomUUID(),
      },
      body: JSON.stringify({
        requestId: randomUUID(),
        name: 'Inês Fictícia',
        email: buyerEmail,
        subject: 'Disponibilidade',
        message: 'Podemos combinar uma visita?',
        page: '/viaturas/' + slug,
        ...options,
      }),
    });
  const byFixture = (email: string) =>
    prisma.opportunity.findMany({ where: { buyerEmail: email }, orderBy: { createdAt: 'asc' } });
  const webhook = (payload: unknown, signed = true) => {
    const body = JSON.stringify(payload);
    const id = 'msg_' + randomUUID();
    const timestamp = new Date();
    const signature = new Webhook(mail.webhookSecret!).sign(id, timestamp, body);
    return fetch(origin + '/webhook', {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'svix-id': id,
        'svix-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
        'svix-signature': signed ? signature : 'inválida',
      },
    });
  };

  beforeAll(async () => {
    await prisma.opportunityRouting.update({
      where: { id: 'team' },
      data: { mode: 'manual', sellers: [], paused: [], lastSellerId: null },
    });
    const [a, b, d] = await Promise.all(
      ['Alice', 'Bruno', 'Inativo'].map((name) =>
        prisma.user.create({
          data: {
            name,
            role: name === 'Alice' ? 'ADMIN' : 'MANAGER',
            clerkId: `${name}-${suffix}`,
            email: `${name}@example.test`,
            imageUrl: 'fixture',
            ...(name === 'Inativo' && { deactivatedAt: new Date() }),
          },
        }),
      ),
    );
    alice = a!.clerkId;
    bruno = b!.clerkId;
    inactive = d!.clerkId;
    const brand = await prisma.vehicleBrand.create({
      data: { name: 'Marca ' + suffix, key: 'marca-' + suffix },
    });
    const vehicle = {
      brand: brand.name,
      model: 'Exemplo',
      year: 2020,
      fuel: 'DIESEL' as const,
      purchasePrice: 10000,
      acquisitionDate: new Date(),
    };
    listing = (await prisma.vehicle.create({ data: { ...vehicle, publicSlug: slug } })).id;
    otherListing = (
      await prisma.vehicle.create({ data: { ...vehicle, publicSlug: slug + '-other' } })
    ).id;
    buyerId = (
      await prisma.customer.create({
        data: {
          name: 'Inês Fictícia',
          email: buyerEmail,
          phone: '900000000',
          nif: String(Date.now()).slice(-9),
        },
      })
    ).id;

    send.mockImplementation(async () => json({ id: randomUUID() }));
    const contact = createContactBudgetStore(
      contactBudgetDatabase(prisma),
      relaySecret,
      { daily: 1000, monthly: 10000 },
      recordWebOpportunity,
    );
    const app = express();
    app.use('/webhook', createOpportunityWebhook(prisma, mail, receive));
    app.use(express.json());
    app.use(
      '/contact',
      createPublicContactRouter(
        {
          enabled: true,
          apiKey: 'fixture-key',
          from: 'equipa@example.test',
          to: 'stand@example.test',
          relaySecret,
          crmBaseUrl: 'https://crm.example.test/crm/',
        },
        send,
        contact,
      ),
    );
    app.use('/api/dashboard', dashboard);
    app.use(route, createOpportunityRouter(mail, transport));
    app.use('/api/tasks', tasks);
    app.use('/api/sales', sales);
    app.use(errorHandler);
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
    });
    origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  }, 20000);

  afterAll(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await prisma.$disconnect();
  });

  it('stores concurrent web messages once in one opportunity and keeps the opportunity when the notice is dismissed', async () => {
    const requestId = randomUUID();
    const [first, second] = await Promise.all([
      publicContact({ requestId }),
      publicContact({
        email: buyerEmail.replace('example.test', 'Example.test'),
        message: 'E ao sábado?',
      }),
    ]);
    expect(first.status, await first.text()).toBe(202);
    expect(second.status, await second.text()).toBe(202);
    expect((await publicContact({ requestId })).status).toBe(202);
    const rows = await byFixture(buyerEmail);
    expect(rows).toHaveLength(1);
    mainOpportunity = rows[0]!.id;
    expect(await detail(mainOpportunity)).toMatchObject({
      vehicle: { id: listing },
      state: 'OPEN',
      owner: null,
      suggestedCustomerId: buyerId,
      events: expect.arrayContaining([expect.objectContaining({ body: 'E ao sábado?' })]),
    });
    expect((await detail(mainOpportunity)).events).toHaveLength(2);

    const reader = {
      query: <T>(sql: string, params: unknown[] = []) =>
        prisma.$queryRawUnsafe<T[]>(sql, ...params),
    };
    const users = await prisma.user.findMany({ where: { deactivatedAt: null } });
    const notices = await readContactNotifications(reader, users[0]!.id);
    const notice = notices.items.find((item) => item.opportunityId === mainOpportunity)!;
    expect(notice).toBeDefined();
    for (const user of users)
      expect(await markContactSeen(contactBudgetDatabase(prisma), user.id, notice.id)).toBe(true);
    expect(
      (await readContactNotifications(reader, users[0]!.id)).items.some(
        (item) => item.id === notice.id,
      ),
    ).toBe(false);
    expect((await detail(mainOpportunity)).events).toHaveLength(2);
  });

  it('retains the request when the stand email fails and keeps unrelated enquiries separate', async () => {
    const email = 'mail-' + buyerEmail;
    const requestId = randomUUID();
    send.mockRejectedValueOnce(new Error('simulated timeout'));
    expect((await publicContact({ email, requestId })).status).toBe(502);
    const [row] = await byFixture(email);
    expect(row).toBeDefined();
    expect((await publicContact({ email, requestId })).status).toBe(202);
    mailOpportunity = row!.id;
    expect((await detail(mailOpportunity)).events).toHaveLength(1);
    const [a, b, c] = await Promise.all([
      publicContact({ email, page: '/' }),
      publicContact({ email, page: '/' }),
      publicContact({ email: email.replace('@', '+alias@') }),
    ]);
    expect([a.status, b.status, c.status]).toEqual([202, 202, 202]);
    expect(await byFixture(email)).toHaveLength(3);
    expect((await byFixture(email)).filter((item) => !item.vehicleId)).toHaveLength(2);
  });

  it('isolates access, allows only one simultaneous claim and uses a real task for the overdue filter', async () => {
    expect((await call(route, 'GET', undefined, '')).status).toBe(401);
    expect((await call(route, 'GET', undefined, bruno)).status).toBe(200);
    expect((await call(route + '/settings', 'GET', undefined, bruno)).status).toBe(403);
    expect((await call(route + '/settings', 'PUT', {}, bruno)).status).toBe(403);
    expect((await call(route + '/' + mainOpportunity, 'GET', undefined, inactive)).status).toBe(
      403,
    );
    const initial = await detail(mainOpportunity);
    const claims = await Promise.all([
      patch(mainOpportunity, { action: 'claim', revision: initial.revision }, alice),
      patch(mainOpportunity, { action: 'claim', revision: initial.revision }, bruno),
    ]);
    expect(claims.map((r) => r.status).sort()).toEqual([200, 409]);
    const claimed = await detail(mainOpportunity);
    expect(claimed.events.filter((entry) => entry.kind === 'OWNER')).toHaveLength(1);
    const owner = await prisma.user.findUniqueOrThrow({ where: { id: claimed.owner!.id } });
    expect(
      (await get<OpportunityList>(route + '?filter=minhas', owner.clerkId)).items.some(
        (row) => row.id === mainOpportunity,
      ),
    ).toBe(true);
    const availability = await get<OpportunityList>(route + '?filter=sem-responsavel');
    expect(availability.items.some((row) => row.id === mailOpportunity)).toBe(true);
    const changed = await patch(mainOpportunity, {
      action: 'stage',
      revision: claimed.revision,
      stageId: 'contacto',
    });
    expect(changed.status, await changed.text()).toBe(200);
    const task = {
      action: 'task',
      revision: (await detail(mainOpportunity)).revision,
      title: 'Confirmar visita',
      description: 'Verificar a disponibilidade para sábado.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      startDate: '1999-12-30',
      dueDate: '2000-01-01',
      reminderDate: '1999-12-31',
      recurrence: 'WEEKLY',
      assigneeId: owner.id,
    };
    const invalid = await patch(mainOpportunity, { ...task, dueDate: undefined });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).issues[0].path).toEqual(['dueDate']);
    const created = await Promise.all([patch(mainOpportunity, task), patch(mainOpportunity, task)]);
    expect(created.map((r) => r.status).sort()).toEqual([200, 409]);
    const following = await get<OpportunityDetail>(route + '/' + mainOpportunity, owner.clerkId);
    expect(following).toMatchObject({
      stage: { id: 'contacto' },
      overdue: true,
      nextTask: { title: task.title, assignee: { id: owner.id } },
    });
    const backlog = await get<OpportunityList>(route + '?filter=abertas&page=1');
    const [unanswered, late, unassigned] = await Promise.all(
      ['por-responder', 'atrasadas', 'sem-responsavel'].map((filter) =>
        get<OpportunityList>(route + '?filter=' + filter),
      ),
    );
    expect(backlog.workload).toEqual({
      open: backlog.total,
      reply: unanswered!.total,
      late: late!.total,
      unassigned: unassigned!.total,
    });
    expect(late!.workload).toEqual(backlog.workload);
    const notAssigned = owner.clerkId === alice ? bruno : alice;
    const myLate = await get<OpportunityList>(route + '?filter=atrasadas', owner.clerkId);
    expect(myLate.items.find((entry) => entry.id === mainOpportunity)).toMatchObject({
      followUp: { title: task.title, dueDate: new Date(task.dueDate).toISOString() },
      overdue: true,
      needsReply: true,
    });
    const colleagueList = await get<OpportunityList>(route + '?filter=atrasadas', notAssigned);
    const colleagueRow = colleagueList.items.find((entry) => entry.id === mainOpportunity);
    expect(colleagueRow?.overdue).toBe(true);
    expect(colleagueRow).not.toHaveProperty('followUp');
    const colleague = await get<OpportunityDetail>(route + '/' + mainOpportunity, notAssigned);
    expect(colleague.nextTask).toMatchObject({ editable: false, dueDate: null });
    expect(colleague.nextTask).not.toHaveProperty('id');
    expect(colleague.nextTask?.title).not.toBe(task.title);
    const privateActivity = await get<OpportunityDetail>(
      route + '/' + mainOpportunity + '?vista=atividade',
      bruno,
    );
    expect(privateActivity.events.find((event) => event.kind === 'TASK')).toMatchObject({
      subject: 'Seguimento registado',
      source: null,
    });
    expect((await get<OpportunityList>(route + '?filter=abertas&page=99')).workload).toEqual(
      backlog.workload,
    );
    expect((await get<OpportunityList>(route + '?q=BMW')).workload).toBeUndefined();
    const taskId = following.nextTask!.id;
    expect(await prisma.task.findUnique({ where: { id: taskId } })).toMatchObject({
      vehicleId: listing,
      description: task.description,
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      startDate: new Date(task.startDate),
      reminderDate: new Date(task.reminderDate),
      recurrence: 'WEEKLY',
    });
    expect((await patch(mainOpportunity, { ...task, revision: following.revision })).status).toBe(
      409,
    );
    expect(
      (await get<OpportunityList>(route + '?filter=atrasadas')).items.some(
        (row) => row.id === mainOpportunity,
      ),
    ).toBe(true);
    const completed = await call(
      '/api/tasks/' + taskId + '/status',
      'PATCH',
      { status: 'DONE' },
      owner.clerkId,
    );
    expect(completed.status, await completed.clone().text()).toBe(200);
    const { spawnedTaskId } = await completed.json();
    expect(spawnedTaskId).toBeTruthy();
    const next = await get<OpportunityDetail>(route + '/' + mainOpportunity, owner.clerkId);
    expect(next.nextTask?.id).toBe(spawnedTaskId);
    expect(next.events.filter(({ kind }) => kind === 'TASK')).toHaveLength(2);
    expect(
      (await get<OpportunityList>(route + '?filter=atrasadas')).items.some(
        (row) => row.id === mainOpportunity,
      ),
    ).toBe(false);
    expect(
      (
        await patch(mainOpportunity, {
          action: 'contact',
          revision: next.revision,
          channel: 'Telefone',
          body: 'Visita combinada.',
        })
      ).status,
    ).toBe(200);
    expect((await detail(mainOpportunity)).needsReply).toBe(false);
  });

  it('assigns future requests by fixed seller and round robin, skips paused staff, and preserves existing ownership', async () => {
    const settings = await get<OpportunityRouting>(route + '/settings');
    const active = await prisma.user.findMany({
      where: { clerkId: { in: [alice, bruno] } },
      orderBy: { name: 'asc' },
    });
    const sellers = active.map(({ id }) => id);
    const first = sellers[0]!;
    const second = sellers[1]!;
    const put = async (input: Partial<OpportunityRouting>) => {
      const current = await get<OpportunityRouting>(route + '/settings');
      const response = await call(route + '/settings', 'PUT', {
        revision: current.revision,
        mode: 'rotation',
        stages: current.stages,
        sellers,
        paused: [],
        ...input,
      });
      expect(response.status, await response.text()).toBe(200);
    };
    await put({ mode: 'fixed', sellers: [second] });
    const addresses = Array.from({ length: 5 }, (_, i) => `rota-${i}-${buyerEmail}`);
    const owners = [];
    expect((await publicContact({ email: addresses[0]! })).status).toBe(202);
    owners.push((await byFixture(addresses[0]!))[0]?.ownerId);
    await put({ mode: 'rotation' });
    for (const email of addresses.slice(1, 4)) {
      expect((await publicContact({ email })).status).toBe(202);
      owners.push((await byFixture(email))[0]?.ownerId);
    }
    await put({ paused: [second] });
    expect((await publicContact({ email: addresses[4]! })).status).toBe(202);
    owners.push((await byFixture(addresses[4]!))[0]?.ownerId);
    expect(owners).toEqual([second, first, second, first, first]);
    expect((await publicContact({ email: addresses[0]! })).status).toBe(202);
    expect(await byFixture(addresses[0]!)).toMatchObject([{ ownerId: second }]);
    // Updating stage labels/order leaves existing stage IDs intact.
    await put({
      mode: 'manual',
      sellers: [],
      stages: settings.stages
        .map((s, i) => (i ? s : { ...s, name: 'Novo pedido ' + suffix }))
        .reverse(),
    });
    expect((await get<OpportunityRouting>(route + '/settings')).stages[0]?.id).toBe(
      settings.stages.at(-1)?.id,
    );
    const general = (await byFixture('mail-' + buyerEmail)).find((item) => !item.vehicleId)!;
    expect(
      (
        await patch(general.id, {
          action: 'vehicle',
          revision: general.revision,
          vehicleId: otherListing,
        })
      ).status,
    ).toBe(200);
    const linked = await detail(general.id);
    expect(linked.vehicle?.id).toBe(otherListing);
    expect(
      (
        await patch(general.id, {
          action: 'lost',
          revision: linked.revision,
          body: 'Cliente desistiu.',
        })
      ).status,
    ).toBe(200);
    expect((await detail(general.id)).state).toBe('LOST');
    expect(
      (await get<OpportunityList>(route + '?filter=encerradas')).items.some(
        (row) => row.id === general.id,
      ),
    ).toBe(true);
  });

  it('deduplicates sends and signed replies, distinguishes delivery, and never replays an uncertain send', async () => {
    const draft = {
      id: randomUUID(),
      subject: 'Re: Disponibilidade',
      body: 'Boa tarde. Podemos marcar a visita.',
    };
    const providerId = randomUUID();
    transport.mockResolvedValueOnce(json({ id: providerId }));
    const sendDraft = (body = draft) =>
      call(route + '/' + mailOpportunity + '/email', 'POST', body);
    const [one, two] = await Promise.all([sendDraft(), sendDraft()]);
    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(await (await sendDraft()).json()).toEqual({ status: 'ACCEPTED' });
    const body = JSON.parse(String(transport.mock.calls[0]?.[1]?.body));
    expect(body.to).toEqual(['mail-' + buyerEmail]);
    expect(body.reply_to).toMatch(/@respostas\.example\.test$/);
    expect(
      (await detail(mailOpportunity)).events.some((event) => event.emailStatus === 'DELIVERED'),
    ).toBe(false);
    const delivered = {
      type: 'email.delivered',
      created_at: new Date().toISOString(),
      data: {
        email_id: providerId,
        to: body.to,
        message_id: '<provider-out@example.test>',
        tags: { crm_opportunity_message: draft.id },
      },
    };
    expect((await webhook(delivered, false)).status).toBe(400);
    expect((await webhook(delivered)).status).toBe(200);
    expect(
      (await detail(mailOpportunity)).events.some((event) => event.emailStatus === 'DELIVERED'),
    ).toBe(true);

    const received = {
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: randomUUID(),
        from: 'mail-' + buyerEmail,
        to: [body.reply_to],
        subject: 'Re: Disponibilidade',
        message_id: '<buyer-in@example.test>',
      },
    };
    expect(
      (
        await webhook({
          ...received,
          data: { ...received.data, from: 'outra-pessoa@example.test' },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await webhook({
          ...received,
          data: { ...received.data, to: ['outro@respostas.example.test'] },
        })
      ).status,
    ).toBe(200);
    expect(receive).not.toHaveBeenCalled();
    receive.mockResolvedValueOnce(
      json({
        id: received.data.email_id,
        from: received.data.from,
        text: null,
        html: '<p>Sábado às 10h, se possível.</p><script>external()</script>',
        headers: { 'In-Reply-To': '<provider-out@example.test>' },
      }),
    );
    expect((await webhook(received)).status).toBe(200);
    expect((await webhook(received)).status).toBe(200);
    expect(receive).toHaveBeenCalledTimes(1);
    const replied = await detail(mailOpportunity);
    expect(replied.needsReply).toBe(true);
    expect(
      replied.events.filter((event) => event.kind === 'INBOUND_EMAIL').map((event) => event.body),
    ).toEqual(['Sábado às 10h, se possível.']);
    expect(replied.events.find((event) => event.kind === 'INBOUND_EMAIL')?.replyTo?.id).toBe(
      draft.id,
    );
    expect(await (await webhook(delivered)).text()).toBe('OK');
    expect((await detail(mailOpportunity)).needsReply).toBe(true);

    const uncertain = { id: randomUUID(), subject: draft.subject, body: 'Resposta a confirmar.' };
    transport.mockRejectedValueOnce(new Error('simulated transport timeout'));
    expect(await (await sendDraft(uncertain)).json()).toEqual({ status: 'UNCERTAIN' });
    expect(await (await sendDraft(uncertain)).json()).toEqual({ status: 'UNCERTAIN' });
    expect((await sendDraft({ ...uncertain, id: randomUUID() })).status).toBe(409);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(transport.mock.calls[1]?.[1]?.body)).headers).toMatchObject({
      'In-Reply-To': '<buyer-in@example.test>',
    });
    expect(
      (
        await webhook({
          type: 'email.sent',
          created_at: new Date().toISOString(),
          data: {
            email_id: randomUUID(),
            to: body.to,
            tags: { crm_opportunity_message: uncertain.id },
          },
        })
      ).status,
    ).toBe(200);
    expect(
      (await detail(mailOpportunity)).events.find(({ id }) => id === uncertain.id)?.emailStatus,
    ).toBe('ACCEPTED');
  });

  it('replies to an earlier message, keeps a newer question outstanding and pages correspondence separately', async () => {
    const email = 'historico-' + buyerEmail;
    expect((await publicContact({ email })).status).toBe(202);
    const [item] = await byFixture(email);
    const path = route + '/' + item!.id;
    const initial = await detail(item!.id);
    const first = initial.latestReceived!;
    const deliveredId = randomUUID();
    transport.mockClear();
    receive.mockClear();
    transport.mockResolvedValueOnce(json({ id: deliveredId }));
    const start = {
      id: randomUUID(),
      body: 'Podemos marcar a visita.',
      subject: 'Re: Disponibilidade',
      replyToEventId: first.id,
    };
    expect((await call(path + '/email', 'POST', start)).status).toBe(200);
    const initialSend = JSON.parse(String(transport.mock.calls[0]?.[1]?.body));
    expect(initialSend.headers).toBeUndefined();
    expect((await detail(item!.id)).events.find(({ id }) => id === start.id)?.replyTo?.id).toBe(
      first.id,
    );

    const longBody =
      'Primeira linha.\n\n' +
      'Descrição completa da visita.\n'.repeat(1400) +
      '<img src="https://example.test/never"> Última linha.';
    const incoming = [
      { subject: 'Preço da retoma', text: longBody, id: '<retoma@example.test>' },
      { subject: 'Horário de sábado', text: 'Até que horas estão abertos?', id: null },
    ];
    for (const [index, entry] of incoming.entries()) {
      const emailId = randomUUID();
      const created = new Date(Date.now() + 1_000 + index * 1_000).toISOString();
      receive.mockResolvedValueOnce(
        json({
          id: emailId,
          from: email,
          created_at: created,
          text: entry.text,
          message_id: entry.id,
          headers: { from: `"Inês Fictícia" <${email}>`, references: '<primeiro@example.test>' },
        }),
      );
      const event = {
        type: 'email.received',
        created_at: created,
        data: {
          email_id: emailId,
          from: email,
          to: [initialSend.reply_to],
          subject: entry.subject,
        },
      };
      expect((await webhook(event)).status).toBe(200);
      expect((await webhook(event)).status).toBe(200);
    }
    expect(receive).toHaveBeenCalledTimes(2);
    const log = await get<OpportunityDetail>(path + '?vista=conversa');
    const earlier = log.events.find(({ subject }) => subject === 'Preço da retoma')!;
    expect(earlier).toMatchObject({ body: longBody, senderName: 'Inês Fictícia', replyTo: null });
    expect(log.latestReceived?.subject).toBe('Horário de sábado');
    const response = {
      id: randomUUID(),
      body: 'Enviamos a avaliação da retoma amanhã.',
      subject: 'Re: Preço da retoma',
    };
    const foreign = (await detail(mainOpportunity)).events[0]!.id;
    const internal = await prisma.opportunityEvent.create({
      data: { opportunityId: item!.id, kind: 'CONTACT', body: 'Nota da equipa' },
    });
    for (const replyToEventId of [foreign, randomUUID(), internal.id])
      expect((await call(path + '/email', 'POST', { ...response, replyToEventId })).status).toBe(
        400,
      );
    expect(transport).toHaveBeenCalledTimes(1);
    for (const attachments of [[{ filename: 'Avaliação.txt', content: 'YQ==' }], [], null]) {
      const refused = await call(path + '/email', 'POST', {
        ...response,
        attachments,
        replyToEventId: earlier.id,
      });
      expect(refused.status).toBe(400);
    }
    expect(await prisma.opportunityEvent.findUnique({ where: { id: response.id } })).toBe(null);
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockResolvedValueOnce(json({ id: randomUUID() }));
    expect(
      (await call(path + '/email', 'POST', { ...response, replyToEventId: earlier.id })).status,
    ).toBe(200);
    expect(JSON.parse(String(transport.mock.calls[1]?.[1]?.body)).headers).toEqual({
      'In-Reply-To': '<retoma@example.test>',
      References: '<primeiro@example.test> <retoma@example.test>',
    });
    expect(JSON.parse(String(transport.mock.calls[1]?.[1]?.body))).not.toHaveProperty(
      'attachments',
    );
    expect(
      (await call(path + '/email', 'POST', { ...response, replyToEventId: first.id })).status,
    ).toBe(409);
    expect(transport).toHaveBeenCalledTimes(2);
    await prisma.opportunityEvent.update({
      where: { id: start.id },
      data: {
        emailAttachments: [{ filename: 'Avaliação.txt', size: 12, checksum: 'historical-fixture' }],
      },
    });
    expect((await call(path + '/email', 'POST', start)).status).toBe(409);
    expect(transport).toHaveBeenCalledTimes(2);
    const saved = await detail(item!.id);
    expect(saved.needsReply).toBe(true);
    expect(saved.events.find(({ id }) => id === response.id)?.attachments).toEqual([]);
    expect(saved.events.find(({ id }) => id === start.id)?.attachments).toEqual([
      { filename: 'Avaliação.txt', size: 12 },
    ]);
    expect(saved.events.find(({ id }) => id === response.id)?.replyTo).toMatchObject({
      id: earlier.id,
      subject: earlier.subject,
    });

    const externalId = '<antigo-enviado@example.test>';
    transport.mockResolvedValueOnce(json({ id: deliveredId, to: [email], message_id: externalId }));
    transport.mockResolvedValueOnce(json({ id: randomUUID() }));
    const priorSent = {
      ...response,
      id: randomUUID(),
      body: 'Informação adicional.',
      replyToEventId: start.id,
    };
    expect((await call(path + '/email', 'POST', priorSent)).status).toBe(200);
    expect(transport.mock.calls[2]?.[0]).toBe('https://api.resend.com/emails/' + deliveredId);
    expect(JSON.parse(String(transport.mock.calls[3]?.[1]?.body)).headers['In-Reply-To']).toBe(
      externalId,
    );

    await prisma.opportunityEvent.createMany({
      data: Array.from({ length: 31 }, (_, index) => ({
        opportunityId: item!.id,
        kind: 'INBOUND_EMAIL',
        subject: 'Posterior ' + index,
        createdAt: new Date(Date.now() + 10_000 + index),
      })),
    });
    const newest = await get<OpportunityDetail>(path + '?vista=conversa');
    expect(newest.events).toHaveLength(30);
    const older = await get<OpportunityDetail>(
      path + '?vista=conversa&antes=' + newest.historyBefore,
    );
    expect(older.events.some(({ id }) => id === earlier.id)).toBe(true);
    expect(older.events.some(({ id }) => id === internal.id)).toBe(false);
    expect(
      (await get<OpportunityDetail>(path + '?vista=atividade')).events.map(({ id }) => id),
    ).toEqual([internal.id]);
    const focus = await get<OpportunityDetail>(path + '?vista=conversa&mensagem=' + earlier.id);
    expect(focus.events.at(-1)?.body).toBe(longBody);
    expect((await call(path + '?vista=conversa&mensagem=' + foreign)).status).toBe(404);
  });

  it('records only observed stages when skipping a configured stage and closing as lost', async () => {
    const email = 'salto-' + buyerEmail;
    expect((await publicContact({ email, page: '/contactos' })).status).toBe(202);
    const [item] = await byFixture(email);
    const { stages } = await get<OpportunityRouting>(route + '/settings');
    const initial = await detail(item!.id);
    const target = stages[2]!;
    expect(
      (await patch(item!.id, { action: 'stage', revision: initial.revision, stageId: target.id }))
        .status,
    ).toBe(200);
    const advanced = await get<OpportunityDetail>(route + '/' + item!.id + '?vista=conversa');
    // Keep the result intact for the later check after closing this lead.
    expect(advanced.stageProgress.reachedIds).toEqual(
      stages
        .filter((stage) => stage.id === initial.stage.id || stage.id === target.id)
        .map((stage) => stage.id),
    );
    expect(advanced.stageProgress.reachedIds).not.toContain(stages[1]!.id);
    expect(
      (
        await patch(item!.id, {
          action: 'lost',
          revision: advanced.revision,
          body: 'Pedido encerrado.',
        })
      ).status,
    ).toBe(200);
    expect(await detail(item!.id)).toMatchObject({
      state: 'LOST',
      sale: null,
      stageProgress: advanced.stageProgress,
    });
  });

  it('matches a unique buyer, rejects mismatches and records a sale and opportunity only once', async () => {
    const sale = {
      customerId: buyerId,
      salePrice: '15000',
      saleDate: '2026-12-10',
      opportunityId: mainOpportunity,
    };
    expect((await call('/api/sales', 'POST', { ...sale, vehicleId: otherListing })).status).toBe(
      409,
    );
    expect(await prisma.sale.findUnique({ where: { vehicleId: otherListing } })).toBe(null);
    expect((await detail(mainOpportunity)).state).toBe('OPEN');
    const matchPath = (customerId: string, vehicleId = listing) =>
      route + '/sale-matches?' + new URLSearchParams({ vehicleId, customerId });
    expect(
      (await get<{ items: { id: string }[] }>(matchPath(buyerId))).items.map(({ id }) => id),
    ).toEqual([mainOpportunity]);
    expect((await get<{ items: unknown[] }>(matchPath(buyerId, otherListing))).items).toEqual([]);
    const duplicate = await prisma.customer.create({
      data: {
        name: 'Outro registo fictício',
        email: buyerEmail,
        phone: '900000001',
        nif: '584002036',
      },
    });
    expect((await get<{ items: unknown[] }>(matchPath(buyerId))).items).toEqual([]);
    expect((await call('/api/sales', 'POST', { ...sale, vehicleId: listing })).status).toBe(409);
    await prisma.customer.update({
      where: { id: duplicate.id },
      data: { email: 'outro-' + buyerEmail },
    });
    expect((await get<{ items: unknown[] }>(matchPath(duplicate.id))).items).toEqual([]);
    expect(
      (await call('/api/sales', 'POST', { ...sale, vehicleId: listing, customerId: duplicate.id }))
        .status,
    ).toBe(409);
    expect(await prisma.sale.findUnique({ where: { vehicleId: listing } })).toBeNull();
    const attempts = await Promise.all([
      call('/api/sales', 'POST', { ...sale, vehicleId: listing }),
      call('/api/sales', 'POST', { ...sale, vehicleId: listing }),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
    const response = attempts.find(({ status }) => status === 201)!;
    expect(response.status, await response.clone().text()).toBe(201);
    const { id } = (await response.json()) as { id: string };
    expect(await detail(mainOpportunity)).toMatchObject({
      state: 'WON',
      sale: { id },
      events: expect.arrayContaining([expect.objectContaining({ kind: 'WON' })]),
    });
    expect(await prisma.sale.findUnique({ where: { id } })).toMatchObject({
      customerId: buyerId,
      vehicleId: listing,
    });
    expect(await get('/api/sales/' + id)).toMatchObject({
      origin: 'WEBSITE',
      opportunity: { id: mainOpportunity },
    });
    expect(await get('/api/sales?origin=WEBSITE')).toMatchObject({ total: 1, items: [{ id }] });
    expect((await get<{ items: unknown[] }>(matchPath(buyerId))).items).toEqual([]);
    // The same listing and buyer can start a distinct request after closure.
    expect((await publicContact()).status).toBe(202);
    expect(await byFixture(buyerEmail)).toHaveLength(2);
    for (const operation of ['CANCEL', 'DELETE']) {
      const decision = { operation, reason: 'Correção de uma venda fictícia.' };
      const cancelPath = `/api/sales/${id}/cancellation`;
      const review = await call(cancelPath + '/preview', 'POST', decision);
      expect(review.status, await review.clone().text()).toBe(200);
      const { reviewToken } = (await review.json()) as { reviewToken: string };
      const result = await call(cancelPath + '/confirm', 'POST', {
        decision,
        reviewToken,
        confirmed: true,
        ...(operation === 'DELETE' && { deletionConfirmation: 'ELIMINAR' }),
      });
      expect(result.status, await result.text()).toBe(200);
      const opportunity = await detail(mainOpportunity);
      expect(opportunity.state).toBe('VOID');
      if (operation === 'CANCEL') {
        expect(await get('/api/sales?origin=WEBSITE')).toMatchObject({ total: 0 });
        expect(opportunity.sale?.cancelledAt).toBeTruthy();
        expect(await get('/api/sales/' + id)).toMatchObject({
          opportunity: { id: mainOpportunity },
        });
      } else expect(opportunity.sale).toBeNull();
    }
    const standalone = await call('/api/sales', 'POST', {
      customerId: buyerId,
      vehicleId: otherListing,
      salePrice: '14000',
      saleDate: '2026-12-10',
    });
    expect(standalone.status, await standalone.clone().text()).toBe(201);
    expect(await get('/api/sales/' + (await standalone.json()).id)).toMatchObject({
      opportunity: null,
      origin: 'UNKNOWN',
    });
  });

  it('records a declared source without an email and can associate a verified conversation after the sale', async () => {
    const visitor = await prisma.customer.create({
      data: {
        name: 'Cliente presencial',
        phone: '900000000',
        nif: '501' + suffix.slice(0, 6).replace(/[^0-9]/g, '8'),
      },
    });
    const display = await prisma.vehicle.create({
      data: {
        brand: 'Marca ' + suffix,
        model: 'Montra',
        year: 2020,
        fuel: 'DIESEL',
        purchasePrice: 10000,
        acquisitionDate: new Date(),
        status: 'AVAILABLE',
      },
    });
    const visit = await call('/api/sales', 'POST', {
      customerId: visitor.id,
      vehicleId: display.id,
      salePrice: '14000',
      saleDate: '2026-12-10',
      origin: 'WEBSITE',
    });
    expect(visit.status, await visit.clone().text()).toBe(201);
    const visitId = (await visit.json()).id;
    expect(await get('/api/sales/' + visitId)).toMatchObject({
      origin: 'WEBSITE',
      opportunity: null,
    });
    const body = {
      customerId: buyerId,
      vehicleId: listing,
      salePrice: '15000',
      saleDate: '2026-12-10',
      origin: 'WALK_IN',
    };
    expect((await call('/api/sales', 'POST', { ...body, origin: 'arbitrary text' })).status).toBe(
      400,
    );
    const documents = [
      {
        name: 'Garantia.pdf',
        data: Buffer.from('%PDF-1.7 fixture').toString('base64'),
        warranty: true,
      },
    ];
    expect(
      (
        await call('/api/sales', 'POST', {
          ...body,
          documents: [{ ...documents[0], data: 'YmFk' }],
        })
      ).status,
    ).toBe(400);
    const created = await call('/api/sales', 'POST', { ...body, documents });
    expect(created.status, await created.clone().text()).toBe(201);
    const { id } = await created.json();
    const archive = await get<{ id: string; name: string; warranty: boolean }[]>(
      '/api/sales/files/sale/' + id,
    );
    expect(archive).toEqual([{ id: expect.any(String), name: 'Garantia.pdf', warranty: true }]);
    expect(await get('/api/sales/files/vehicle/' + listing)).toEqual(archive);
    const downloaded = await call('/api/sales/files/download/' + archive[0]!.id);
    expect(await downloaded.text()).toBe('%PDF-1.7 fixture');
    const path = '/api/sales/' + id;
    expect(await get(path)).toMatchObject({ origin: 'WALK_IN', opportunity: null });
    expect(await get('/api/sales?origin=WALK_IN')).toMatchObject({ total: 1, items: [{ id }] });
    const matches = await get<{ items: { id: string; websiteEnquiry: boolean }[] }>(
      route +
        '/sale-matches?' +
        new URLSearchParams({ vehicleId: listing, customerId: buyerId, saleId: id }),
    );
    expect(matches.items).toHaveLength(1);
    const candidate = matches.items[0]!;
    expect(candidate.websiteEnquiry).toBe(true);
    const change = {
      origin: 'STANDVIRTUAL',
      opportunityId: candidate.id,
      expectedOrigin: 'WALK_IN',
      expectedOpportunityId: null,
    };
    expect(
      (await call(path + '/attribution', 'PATCH', { ...change, opportunityId: mainOpportunity }))
        .status,
    ).toBe(409);
    expect(await get(path)).toMatchObject({ origin: 'WALK_IN', opportunity: null });
    expect((await call(path + '/attribution', 'PATCH', change)).status).toBe(200);
    expect(await get(path)).toMatchObject({
      origin: 'STANDVIRTUAL',
      opportunity: { id: candidate.id },
    });
    expect(await detail(candidate.id)).toMatchObject({ state: 'WON', sale: { id } });
    expect((await call(path + '/attribution', 'PATCH', change)).status).toBe(409);
    expect(await get('/api/sales?origin=STANDVIRTUAL')).toMatchObject({
      total: 1,
      totals: { count: 1 },
    });
    expect(await get('/api/sales?websiteContact=1')).toMatchObject({ total: 1, items: [{ id }] });
    expect(await get('/api/sales?origin=WEBSITE&websiteContact=1')).toMatchObject({ total: 0 });
    expect(await get('/api/sales?origin=WEBSITE')).toMatchObject({
      total: 1,
      items: [{ id: visitId }],
    });
    expect(await get('/api/sales?origin=WALK_IN')).toMatchObject({ total: 0 });
  });
  it('counts outstanding deliveries beyond the first four, without sharing the total with a seller', async () => {
    const path = '/api/dashboard/workday';
    type Day = {
      deliveryCount: number;
      deliveries: { id: string; deliveryStatus: string; remaining: number | null }[];
    };
    const before = await get<Day>(path);
    const actor = await prisma.user.findUniqueOrThrow({ where: { clerkId: alice } });
    const models = ['A', 'B', 'C', 'D', 'E', 'Concluída', 'Anulada'];
    const scheduled: string[] = [];
    for (const [index, model] of models.entries()) {
      const delivered = index === 5;
      const cancelled = index === 6;
      const v = await prisma.vehicle.create({
        data: {
          brand: 'Marca ' + suffix,
          model,
          year: 2020,
          fuel: 'DIESEL',
          status: delivered ? 'DELIVERED' : cancelled ? 'AVAILABLE' : 'SOLD',
          purchasePrice: 10000,
          acquisitionDate: new Date('2020-01-01'),
        },
      });
      const sale = await prisma.sale.create({
        data: {
          vehicleId: cancelled ? null : v.id,
          originalVehicleId: v.id,
          customerId: buyerId,
          salePrice: 13500,
          vatAmount: 0,
          realProfit: 3500,
          saleDate: new Date('2020-06-01'),
          deliveryStatus: delivered ? 'DELIVERED' : 'SCHEDULED',
          deliveryDate: new Date(Date.UTC(2020, 5, index + 1)),
          cancelledAt: cancelled ? new Date() : null,
          ...(cancelled && { cancelledBy: actor.id, cancellationReason: 'Exemplo anulado' }),
        },
      });
      if (!delivered && !cancelled) scheduled.push(sale.id);
    }
    const day = await get<Day>(path);
    expect(day.deliveryCount).toBe(before.deliveryCount + 5);
    expect(day.deliveries.map((s) => s.id)).toEqual(scheduled.slice(0, 4));
    expect(
      day.deliveries.every((s) => s.deliveryStatus === 'SCHEDULED' && s.remaining === null),
    ).toBe(true);
    const personal = await call(path, 'GET', undefined, bruno);
    expect(personal.status).toBe(200);
    const data = await personal.json();
    expect(data).not.toHaveProperty('deliveries');
    expect(data).not.toHaveProperty('deliveryCount');
  });

  it('ranks an old actionable commitment before pagination, keeps dates private and handles one concurrent resolution', async () => {
    const actor = await prisma.user.findUniqueOrThrow({ where: { clerkId: alice } });
    const task = await prisma.task.create({
      data: {
        title: 'Rever proposta antes da visita',
        assigneeId: actor.id,
        dueDate: new Date('2020-06-02'),
      },
    });
    const group = 'fila-' + randomUUID();
    const base = { buyerName: group, subject: 'Visita', stageId: 'contacto', ownerId: actor.id };
    const request = await prisma.opportunity.create({
      data: { ...base, needsReply: false, lastActivity: new Date('2020-06-01'), taskId: task.id },
    });
    await prisma.opportunity.createMany({
      data: Array.from({ length: 28 }, () => ({ ...base, lastActivity: new Date('2026-03-10') })),
    });
    const path = route + '?q=' + group;
    const list = await get<OpportunityList>(path);
    expect(list.total).toBe(29);
    expect(list.items[0]?.id).toBe(request.id);
    expect(list).not.toHaveProperty('preview');

    // Opening the queue previews the correct record without claiming it or reading
    // external mail. It must not project notes or an earlier subject onto a new item.
    await prisma.opportunityEvent.createMany({
      data: [
        {
          opportunityId: request.id,
          kind: 'WEB',
          body: 'Pretendo uma retoma.',
          createdAt: new Date('2020-06-01T10:00:00Z'),
        },
        {
          opportunityId: request.id,
          kind: 'NOTE',
          body: 'Interno',
          createdAt: new Date('2020-06-01T11:00:00Z'),
        },
      ],
    });
    const withPreview = await get<OpportunityList>(path + '&preview=1');
    expect(withPreview.preview).toEqual({
      id: request.id,
      customer: null,
      message: {
        channel: 'website',
        excerpt: 'Pretendo uma retoma.',
        receivedAt: '2020-06-01T10:00:00.000Z',
      },
    });
    const recent = await get<OpportunityList>(path + '&order=recent&preview=1');
    expect(recent.preview?.id).toBe(recent.items[0]?.id);
    expect(recent.preview?.message).toBeNull();
    expect((await get<OpportunityList>(path + '&page=8&preview=1')).preview).toBeUndefined();
    await prisma.opportunityEvent.create({
      data: {
        opportunityId: request.id,
        kind: 'INBOUND_EMAIL',
        body: 'Não expor',
        createdAt: new Date('2020-06-01T12:00:00Z'),
      },
    });
    const email = await get<OpportunityList>(path + '&preview=1');
    expect(email.preview?.message).toEqual({
      channel: 'email',
      excerpt: null,
      receivedAt: '2020-06-01T12:00:00.000Z',
    });
    expect(await prisma.opportunity.findUnique({ where: { id: request.id } })).toEqual(request);
    expect(await prisma.opportunityEvent.count({ where: { opportunityId: request.id } })).toBe(3);
    expect(
      (await get<OpportunityList>(path + '&order=recent')).items.map((r) => r.id),
    ).not.toContain(request.id);
    const more = await get<OpportunityList>(path + '&page=2');
    expect(new Set([...list.items, ...more.items].map((r) => r.id)).size).toBe(29);
    expect((await get<OpportunityList>(path + '&owner=' + actor.id)).total).toBe(29);
    const workday = '/api/dashboard/workday';
    const personalResponse = await call(workday, 'GET', undefined, bruno);
    expect(personalResponse.status).toBe(200);
    expect(personalResponse.headers.get('cache-control')).toContain('no-store');
    const personal = (await personalResponse.json()) as { requests: OpportunityList['items'] };
    expect(personal).not.toHaveProperty('deliveries');
    expect(personal.requests.map((r) => r.id)).not.toContain(request.id);
    const overview = await get<{ requests: OpportunityList['items']; deliveries: unknown[] }>(
      workday,
    );
    expect(overview.requests[0]?.followUp?.id).toBe(task.id);
    expect(overview.deliveries).toBeInstanceOf(Array);
    await prisma.appSetting.create({
      data: {
        key: 'crm.roleAccess.MANAGER',
        value: {
          dashboard: 'off',
          createVehicle: false,
          editCatalog: false,
          socialPublishing: false,
        },
      },
    });
    expect((await call(workday, 'GET', undefined, bruno)).status).toBe(403);
    const pending = list.items[1]!;
    const original = await detail(pending.id);
    expect(
      (
        await patch(pending.id, {
          action: 'note',
          revision: original.revision,
          body: 'Ver condições antes de ligar',
        })
      ).status,
    ).toBe(200);
    expect(await detail(pending.id)).toMatchObject({
      needsReply: true,
      lastActivity: original.lastActivity,
    });
    expect(
      (await get<OpportunityDetail>(route + '/' + pending.id + '?vista=atividade')).events[0],
    ).toMatchObject({ kind: 'NOTE' });
    const action = {
      action: 'follow-up',
      revision: 0,
      version: 0,
      taskId: task.id,
      operation: 'postpone',
      deadline: '2099-01-02',
    };
    expect((await patch(request.id, action, bruno)).status).toBe(409);
    expect((await patch(request.id, { ...action, deadline: '2020-06-03' })).status).toBe(400);
    expect((await patch(request.id, action)).status).toBe(200);
    expect((await detail(request.id)).nextTask).toMatchObject({
      dueDate: '2099-01-02T00:00:00.000Z',
      version: 1,
    });
    const complete = { ...action, revision: 1, version: 1, operation: 'complete' };
    expect((await patch(request.id, { ...complete, version: 0 })).status).toBe(409);
    const replies = await Promise.all([patch(request.id, complete), patch(request.id, complete)]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await detail(request.id)).nextTask?.status).toBe('DONE');
    expect(
      await prisma.opportunityEvent.count({ where: { opportunityId: request.id, kind: 'TASK' } }),
    ).toBe(2);
  });
});
