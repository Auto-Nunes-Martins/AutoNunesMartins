import { Router, type ErrorRequestHandler } from 'express';
import {
  opportunityActionSchema,
  opportunityEmailSchema,
  opportunityHistoryQuerySchema,
  opportunityListSchema,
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
import { cache } from '../lib/data/cache.js';
import { logger } from '../logger.js';

const idSchema = z.string().uuid();

export function createOpportunityRouter(
  mail: OpportunityMailConfig,
  request: typeof fetch = fetch,
) {
  const router = Router();
  router.use(requireUser);

  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const data = opportunityListSchema.safeParse(req.query);
      if (!data.success) throw new OpportunityError(400, 'Filtro inválido.');
      res.json(await listOpportunities(prisma, req.user!.id, data.data.filter, data.data.page));
    }),
  );

  router.get(
    '/options',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({
        ...(await opportunityOptions(prisma)),
        viewerId: req.user!.id,
        email: mailCapabilities(mail),
      });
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
      const query = z.object({ vehicleId: recordId, customerId: recordId, saleId: recordId.optional() }).safeParse(req.query);
      if (!query.success) throw new OpportunityError(400, 'Identifique a viatura e o cliente.');
      const { vehicleId, customerId } = query.data;
      res.set('Cache-Control', 'no-store').json({
        items: await saleOpportunityMatches(prisma, vehicleId, customerId, query.data.saleId),
      });
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.id);
      const history = opportunityHistoryQuerySchema.safeParse(req.query);
      if (!id.success || !history.success)
        throw new OpportunityError(404, 'Oportunidade indisponível.');
      res.json(await opportunityDetail(prisma, id.data, req.user!.id, history.data));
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
      if (data.data.action === 'task') {
        cache.clearPrefix('dashboard:');
        cache.clearPrefix('notifications:');
        cache.clearPrefix('search:');
      }
      res.json({ ok: true });
    }),
  );

  router.post(
    '/:id/email',
    asyncHandler(async (req: AuthedRequest, res) => {
      const id = idSchema.safeParse(req.params.id);
      if (req.body && Object.hasOwn(req.body, 'attachments'))
        throw new OpportunityError(400, 'O envio de anexos não está disponível.');
      const data = opportunityEmailSchema.safeParse(req.body);
      if (!id.success || !data.success)
        throw new OpportunityError(400, 'Reveja o assunto e a mensagem.');
      res.json(await sendOpportunityEmail(prisma, mail, id.data, req.user!.id, data.data, request));
    }),
  );

  router.use(((error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof OpportunityError) {
      res.status(error.status).json({ error: error.message, field: error.field });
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
