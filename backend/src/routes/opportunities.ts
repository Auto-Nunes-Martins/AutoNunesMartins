import { Router, json, type ErrorRequestHandler } from 'express';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import {
  manualOpportunitySchema,
  customerCreateSchema,
  opportunityActionSchema,
  opportunityEmailSchema,
  opportunityHistoryQuerySchema,
  opportunityListSchema,
  inboxQuerySchema,
  inboxDecisionSchema,
  opportunityRoutingSchema,
} from '@anm/types';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import {
  changeOpportunity,
  listOpportunities,
  opportunityDetail,
  OpportunityError,
  opportunityOptions,
  saleOpportunityMatches,
  readOpportunityRouting,
  updateOpportunityRouting,
} from '../lib/server/opportunityService.js';
import {
  mailCapabilities,
  sendOpportunityEmail,
  type OpportunityMailConfig,
} from '../lib/server/opportunityEmail.js';
import { intakeMatches, manualOpportunity } from '../lib/server/manualOpportunity.js';
import { supportsAppointments } from '../lib/data/taskAppointment.js';
import { TaskValidationError } from '../lib/server/taskService.js';
import { cache } from '../lib/data/cache.js';
import { logger } from '../logger.js';
import { ResendInbox, MailboxError } from '../lib/server/opportunityMailbox/resend.js';
import { scanMailbox, mailboxStatus } from '../lib/server/opportunityMailbox/sync.js';
import { decideThread, inboxPage } from '../lib/server/opportunityMailbox/triage.js';
import { downloadFile } from '../lib/server/opportunityMailbox/content.js';
import { sendInboxMail } from '../lib/server/opportunityMailbox/send.js';
import { mailUploads } from '../lib/server/opportunityMailbox/uploads.js';

const idSchema = z.string().uuid();

export function createOpportunityRouter(
  mail: OpportunityMailConfig,
  request: typeof fetch = fetch,
) {
  const router = Router();
  router.use(requireUser);
  const inbox = () => {
    if (!mail.inbox) throw new OpportunityError(503, 'A caixa de email ainda não está ligada.');
    return new ResendInbox(mail.inbox, request);
  };
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const data = opportunityListSchema.safeParse(req.query);
      if (!data.success) throw new OpportunityError(400, 'Filtro inválido.');
      const { filter, page, q, order, owner } = data.data;
      const [list, mailbox] = await Promise.all([
        listOpportunities(
          prisma,
          req.user!.id,
          filter,
          page,
          q,
          order,
          owner,
          undefined,
          req.query.preview === '1',
        ),
        mail.inbox ? mailboxStatus(prisma, mail.inbox.id) : undefined,
      ]);
      res.json({ ...list, mailbox });
    }),
  );

  router.get(
    '/options',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({
        ...(await opportunityOptions(prisma)),
        viewerId: req.user!.id,
        intake: { appointments: await supportsAppointments(prisma) },
        email: mailCapabilities(mail),
      });
    }),
  );

  // Use a request body rather than putting the phone into histories or access logs.
  router.post(
    '/manual/check',
    asyncHandler(async (req, res) => {
      const phone = customerCreateSchema.shape.phone.safeParse(req.body?.phone);
      if (!phone.success)
        throw new OpportunityError(400, 'Confirme o número de telefone.', 'phone');
      res.json(await intakeMatches(prisma, phone.data));
    }),
  );
  router.post(
    '/manual',
    asyncHandler(async (req: AuthedRequest, res) => {
      const result = manualOpportunitySchema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({ error: 'Reveja os dados do pedido.', issues: result.error.issues });
        return;
      }
      const saved = await manualOpportunity(prisma, result.data, {
        actorId: req.user!.id,
        actorName: req.user!.name,
      });
      if ('id' in saved)
        for (const prefix of ['customers:', 'notifications:', 'dashboard:', 'search:'])
          cache.clearPrefix(prefix);
      res.json(saved);
    }),
  );
  router.get(
    '/settings',
    asyncHandler(async (req: AuthedRequest, res) => {
      if (req.user?.role !== 'ADMIN')
        throw new OpportunityError(403, 'Acesso reservado à administração.');
      res.json(await readOpportunityRouting(prisma));
    }),
  );

  router.put(
    '/settings',
    asyncHandler(async (req: AuthedRequest, res) => {
      if (req.user?.role !== 'ADMIN')
        throw new OpportunityError(403, 'Acesso reservado à administração.');
      const data = opportunityRoutingSchema.safeParse(req.body);
      if (!data.success)
        throw new OpportunityError(400, data.error.issues[0]?.message ?? 'Definições inválidas.');
      await updateOpportunityRouting(prisma, data.data);
      res.json({ ok: true });
    }),
  );

  router.get(
    '/sale-matches',
    asyncHandler(async (req: AuthedRequest, res) => {
      const recordId = z.string().min(1).max(100);
      const query = z
        .object({ vehicleId: recordId, customerId: recordId, saleId: recordId.optional() })
        .safeParse(req.query);
      if (!query.success) throw new OpportunityError(400, 'Identifique a viatura e o cliente.');
      const { vehicleId, customerId } = query.data;
      res.set('Cache-Control', 'no-store').json({
        items: await saleOpportunityMatches(prisma, vehicleId, customerId, query.data.saleId),
      });
    }),
  );

  router.get(
    '/inbox',
    asyncHandler(async (req, res) => {
      const query = inboxQuerySchema.safeParse(req.query);
      if (!query.success) throw new OpportunityError(400, 'Reveja a pesquisa da caixa de entrada.');
      if (!mail.inbox) {
        res.json({
          items: [],
          page: 1,
          total: 0,
          pageSize: 25,
          selected: null,
          mailbox: { waiting: 0, archived: 0, checkedAt: null, partial: false, unavailable: true },
        });
        return;
      }
      const client = inbox();
      await scanMailbox(prisma, client).catch(() => {});
      res.json(await inboxPage(prisma, client, query.data));
    }),
  );
  router.post(
    '/inbox/refresh',
    asyncHandler(async (_req, res) => {
      const client = inbox();
      try {
        await scanMailbox(prisma, client, true);
      } catch {
        throw new OpportunityError(
          503,
          'Não foi possível atualizar o email. As conversas guardadas continuam disponíveis.',
        );
      }
      res.json(await mailboxStatus(prisma, client.config.id));
    }),
  );
  router.post(
    '/inbox/:thread',
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.thread);
      const decision = inboxDecisionSchema.safeParse(req.body);
      if (!id.success || !decision.success)
        throw new OpportunityError(400, 'Reveja a conversa e a ação escolhida.');
      const result = await decideThread(prisma, inbox(), id.data, decision.data, req.user!.id);
      cache.clearPrefix('notifications:');
      cache.clearPrefix('dashboard:');
      res.json(result);
    }),
  );
  router.get(
    '/inbox/:thread/messages/:message/files/:file',
    asyncHandler(async (req, res) => {
      const ids = z
        .object({ thread: idSchema, message: idSchema, file: idSchema })
        .safeParse(req.params);
      if (!ids.success) throw new OpportunityError(404, 'Anexo indisponível.');
      const { thread, message, file } = ids.data;
      const result = await downloadFile(prisma, inbox(), thread, message, file);
      if (!result) throw new OpportunityError(404, 'Anexo indisponível.');
      res.attachment(result.filename.replace(/[/\\]/g, '_'));
      res.set({
        'Content-Type': 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
      });
      await pipeline(Readable.fromWeb(result.body as ReadableStream<Uint8Array>), res);
    }),
  );
  router.get(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.id);
      const history = opportunityHistoryQuerySchema.safeParse(req.query);
      if (!id.success || !history.success)
        throw new OpportunityError(404, 'Oportunidade indisponível.');
      res.json(
        await opportunityDetail(
          prisma,
          id.data,
          req.user!.id,
          history.data,
          mail.inbox ? inbox() : undefined,
        ),
      );
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.id);
      const data = opportunityActionSchema.safeParse(req.body);
      if (!id.success) throw new OpportunityError(400, 'Reveja os dados da oportunidade.');
      if (!data.success) {
        res
          .status(400)
          .json({ error: 'Reveja os dados da oportunidade.', issues: data.error.issues });
        return;
      }
      await changeOpportunity(prisma, id.data, data.data, {
        actorId: req.user!.id,
        actorName: req.user!.name,
      });
      if (
        ['task', 'follow-up', 'customer', 'create-customer', 'contact'].includes(data.data.action)
      ) {
        if (data.data.action !== 'task') cache.clearPrefix('customers:');
        cache.clearPrefix('dashboard:');
        cache.clearPrefix('notifications:');
        cache.clearPrefix('search:');
      }
      res.json({ ok: true });
    }),
  );

  router.post(
    '/:id/email',
    json({ limit: mail.inbox ? '12mb' : '1mb' }),
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.id);
      if (!mail.inbox && req.body && Object.hasOwn(req.body, 'attachments'))
        throw new OpportunityError(400, 'O envio de anexos não está disponível.');
      const { attachments, ...draft } = req.body ?? {};
      const data = opportunityEmailSchema.safeParse(draft);
      if (!id.success || !data.success)
        throw new OpportunityError(400, 'Reveja o assunto e a mensagem.');
      if (mail.inbox) {
        if (!mail.enabled)
          throw new OpportunityError(503, 'O envio pelo CRM ainda não está ativo.');
        res.json(
          await sendInboxMail(
            prisma,
            inbox(),
            id.data,
            req.user!.id,
            data.data,
            mailUploads(attachments),
          ),
        );
      } else {
        res.json(
          await sendOpportunityEmail(prisma, mail, id.data, req.user!.id, data.data, request),
        );
      }
    }),
  );

  router.use(((error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof TaskValidationError) {
      res.status(400).json({ error: error.message, field: 'dueTime' });
      return;
    }
    if (error instanceof OpportunityError) {
      res.status(error.status).json({ error: error.message, field: error.field });
      return;
    }
    if (error instanceof MailboxError) {
      res
        .status(503)
        .json({ error: 'Email temporariamente indisponível. Atualize e tente novamente.' });
      return;
    }
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Os anexos ultrapassam o limite do envio.' });
      return;
    }
    const code = error?.code;
    if (code === 'P2002' || code === 'P2003' || code === 'P2034') {
      res.status(409).json({ error: 'Os dados mudaram entretanto. Atualize e tente novamente.' });
      return;
    }
    logger.error('Opportunity request failed');
    res.status(503).json({
      error: 'Não foi possível concluir o pedido. Consulte o histórico antes de repetir um envio.',
    });
  }) satisfies ErrorRequestHandler);
  return router;
}
