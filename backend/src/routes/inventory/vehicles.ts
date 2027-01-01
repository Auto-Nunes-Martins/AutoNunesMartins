import { requireCapability } from '../../middleware/roleAccess.js';
import { reserveVehicle, reservationSchema, cancelReservation } from '../../lib/server/vehicleReservation.js';
import { SaleAccountError } from '../../lib/server/saleAccounts.js';
import { requireAdmin } from '../../middleware/admin.js';
import { duplicateVehicleFeedback } from '../../lib/domain/vehicleConflict.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { VehicleStateConflict } from '../../lib/server/vehicleService.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { vehicleCreateSchema, vehicleFilterSchema, vehicleUpdateSchema } from '@anm/types';
import { vehiclePrincipalPath } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import { prisma } from '../../db.js';
import { catalogueOffers, comparisonIds, vehicleComparison } from '../../lib/data/vehicleComparison.js';
import { listVehicles } from '../../lib/data/vehicle.js';
import { signedThumbnails } from '../../lib/data/storage.js';
import { logger } from '../../logger.js';
import {
  VehicleHasSale,
  VehicleNotDraft,
  VehicleNotFound,
  createVehicle,
  deleteVehicle,
  getVehicleWithProfit,
  publishVehicle,
  updateVehicle,
} from '../../lib/server/vehicleService.js';
import { moneySchema } from '@anm/types';
import { requireUser, type AuthedRequest } from '../../middleware/clerk.js';
import { param } from '../../lib/http.js';
import { saveVehicleEdit, vehicleEditSchema } from '../../lib/server/vehicleEditService.js';
import { WebPublicationError } from '../../lib/server/webPublicationService.js';
import { readCrmList } from '../../lib/data/crmListCache.js';
import { processPhotoJob, PhotoLifecycleError } from '../../lib/server/photoLifecycleStore.js';
import { CreationRequestConflict, creationReceipt, creationRequestHash } from '../../lib/server/vehicleCreationReceipt.js';

const router = Router();

router.post('/:id/reservation', requireUser, asyncHandler(async (req: AuthedRequest, res) => {
  const parsed = reservationSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Reveja o cliente e os dados do sinal.' }); return; }
  try { res.json(await reserveVehicle(param(req, 'id'), parsed.data, req.user!)); }
  catch (err) {
    if (!(err instanceof SaleAccountError)) throw err;
    res.status(err.status).json({ error: err.message });
  }
}));

router.post('/:id/reservation/:reservationId/cancel', requireUser, asyncHandler(async (req: AuthedRequest, res) => {
  const reason = z.string().trim().min(3).max(500).safeParse(req.body.reason);
  if (!reason.success) { res.status(400).json({ error: 'Indique o motivo do cancelamento.' }); return; }
  try {
    await cancelReservation(param(req, 'id'), param(req, 'reservationId'), reason.data, req.user!);
    res.json({ ok: true });
  } catch (err) {
    if (!(err instanceof SaleAccountError)) throw err;
    res.status(err.status).json({ error: err.message });
  }
}));

router.post('/creation-requests/:key/verify', requireUser, requireCapability('createVehicle'), asyncHandler(async (req: AuthedRequest, res: Response) => {
  res.set('Cache-Control', 'private, no-store');
  if (!req.user) { res.status(401).json({ error: 'Sessão indisponível.' }); return; }
  const key = z.string().uuid().safeParse(param(req, 'key'));
  if (!key.success) { res.status(400).json({ error: 'Pedido inválido.' }); return; }
  const expected = vehicleCreateSchema.safeParse(req.body);
  res.json(await creationReceipt(req.user.id, key.data, expected.success ? creationRequestHash(expected.data) : null));
}));

router.get('/creation-requests/:key', requireUser, asyncHandler(async (req: AuthedRequest, res: Response) => {
  res.set('Cache-Control', 'private, no-store');
  if (!req.user) { res.status(401).json({ error: 'Sessão indisponível.' }); return; }
  const key = z.string().uuid().safeParse(param(req, 'key'));
  if (!key.success) { res.status(400).json({ error: 'Pedido inválido.' }); return; }
  res.json(await creationReceipt(req.user.id, key.data));
}));

router.put(
  '/:id/edit',
  requireUser, requireCapability('editCatalog'),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    res.set('Cache-Control', 'no-store');
    if (!req.user) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const parsed = vehicleEditSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Reveja os dados da viatura e da publicação.',
        issues: parsed.error.issues,
      });
      return;
    }
    try {
      const result = await saveVehicleEdit(param(req, 'id'), parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      // Every revoked path already has a durable job in the same commit.
      const cleaned = await Promise.all(result.removedPhotos.map(processPhotoJob));
      res.json({ ok: true, cleanupPending: cleaned.some((done) => !done) });
    } catch (error) {
      if (error instanceof VehicleNotFound) {
        res.status(404).json({ error: 'Viatura não encontrada.' });
        return;
      }
      if (
        error instanceof VehicleStateConflict ||
        error instanceof WebPublicationError ||
        error instanceof PhotoLifecycleError
      ) {
        res.status(error.status).json({
          error: error.message,
          ...(error.field
            ? { issues: [{ path: error.field.split('.'), message: error.message }] }
            : {}),
        });
        return;
      }
      if ((error as { code?: string }).code === 'P2002') {
        res.status(409).json(duplicateVehicleFeedback(error));
        return;
      }
      throw error;
    }
  }),
);

const listQuerySchema = vehicleFilterSchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z
    .enum(['createdAt', 'acquisitionDate', 'salePrice', 'purchasePrice', 'mileage', 'year'])
    .default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});

router.get(
  '/',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query', issues: parsed.error.issues });
      return;
    }
    const buildList = async () => {
      const result = await listVehicles(prisma, parsed.data);

      // Batch-sign primary photos (index 0) so the list can show thumbnails.
      // A single Supabase call handles all rows on the current page.
      const primaryPaths = result.items
        .map(vehiclePrincipalPath)
        .filter((p): p is string => typeof p === 'string' && p.length > 0);

      let signed: Map<string, string | null> = new Map();
      let originalUrls = new Map<string, string>();
      if (primaryPaths.length > 0) {
        try {
          const urls = await signedThumbnails(primaryPaths);
          signed = urls.thumbnails;
          originalUrls = urls.originals;
        } catch (err) {
          logger.warn({ err }, 'Failed to batch-sign vehicle thumbnails (list still works)');
        }
      }

      return {
        ...result,
        items: result.items.map(({ sourceTradeIn, ...v }) => {
          const primary = vehiclePrincipalPath(v);
          return {
            ...v,
            isTradeIn: Boolean(sourceTradeIn),
            purchasePrice: v.purchasePrice.toString(),
            salePrice: v.salePrice?.toString() ?? null,
            thumbnailUrl: primary ? (signed.get(primary) ?? null) : null,
            thumbnailOriginalUrl: primary ? (originalUrls.get(primary) ?? null) : null,
          };
        }),
      };
    };
    // Validate live row versions even for cache hits. Scope results by actor, role,
    // filters, ordering and pagination; time-dependent aging views stay uncached.
    const payload = !parsed.data.agedStock
      ? await readCrmList('vehicles', req.user, parsed.data, buildList)
      : await buildList();
    res.set('Cache-Control', 'private, no-store');
    if (req.query.catalogue === '1') {
      res.json({ ...payload, items: await catalogueOffers(prisma, payload.items) });
      return;
    }
    res.json(payload);
  }),
);

router.get(
  '/selection/compare',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    res.set('Cache-Control', 'private, no-store');
    const ids = comparisonIds.safeParse(req.query.id);
    if (!ids.success) {
      res.status(400).json({ error: 'Seleção inválida.' });
      return;
    }
    const items = await vehicleComparison(prisma, ids.data);
    if (!items) {
      res.status(409).json({ error: 'O stock mudou. Reveja a seleção.' });
      return;
    }
    res.json({ items });
  }),
);

router.get(
  '/:id',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const result = await getVehicleWithProfit(param(req, 'id'));
    if (!result) {
      res.status(404).json({ error: 'Vehicle not found' });
      return;
    }
    if (req.query.catalogue === '1') {
      res.set('Cache-Control', 'private, no-store');
      const [vehicle] = await catalogueOffers(prisma, [result]);
      res.json(vehicle);
      return;
    }
    res.json(result);
  }),
);

router.post(
  '/',
  requireUser, requireCapability('createVehicle'),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = vehicleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const requestedKey = req.get('Idempotency-Key');
      const requestKey = requestedKey ? z.string().uuid().safeParse(requestedKey) : undefined;
      if (requestKey && !requestKey.success) { res.status(400).json({ error: 'Pedido inválido.' }); return; }
      const created = await createVehicle(parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      }, requestKey?.success ? requestKey.data : undefined);
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof CreationRequestConflict) {
        res.status(err.status).json({ error: err.message, outcomeUnknown: true });
        return;
      }
      if (err instanceof VehicleStateConflict) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if ((err as { code?: string }).code === 'P2002') {
        res.status(409).json(duplicateVehicleFeedback(err));
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  '/:id',
  requireUser, requireCapability('editCatalog'),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = vehicleUpdateSchema.omit({ id: true }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      await updateVehicle(param(req, 'id'), parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      });
      res.json({ ok: true });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        res.status(409).json(duplicateVehicleFeedback(err));
        return;
      }
      if ((err as { code?: string }).code === 'P2004') {
        res.status(409).json({
          error:
            'A retoma devolvida está fora do stock. Regularize uma nova aquisição separadamente antes de a disponibilizar.',
        });
        return;
      }
      if (err instanceof VehicleStateConflict) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof VehicleNotFound) {
        res.status(404).json({ error: 'Vehicle not found' });
        return;
      }
      throw err;
    }
  }),
);

const publishSchema = z.object({
  salePrice: moneySchema,
  // Publication requires a description, as requested by the owner. The input
  // uses the same 2000-character limit as /editar for a consistent contract.
  description: z.string().trim().min(1, 'Descrição obrigatória').max(2000),
});

router.post(
  '/:id/publish',
  requireUser, requireCapability('editCatalog'),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = publishSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      await publishVehicle(
        param(req, 'id'),
        { salePrice: parsed.data.salePrice, description: parsed.data.description },
        { actorId: req.user.id, actorName: req.user.name },
      );
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof VehicleNotFound) {
        res.status(404).json({ error: 'Vehicle not found' });
        return;
      }
      if (err instanceof VehicleNotDraft) {
        res.status(409).json({
          error: `Viatura em estado "${err.currentStatus}" não pode ser publicada (só DRAFT).`,
        });
        return;
      }
      throw err;
    }
  }),
);

router.delete(
  ['/:id', '/:id/draft'],
  requireUser, requireAdmin,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const expected = z.string().datetime().optional().safeParse(req.get('x-expected-updated-at'));
      if (!expected.success) {
        res.status(400).json({ error: 'Versão de rascunho inválida.' });
        return;
      }
      await deleteVehicle(
        param(req, 'id'),
        {
          actorId: req.user.id,
          actorName: req.user.name,
        },
        { draftOnly: req.path.endsWith('/draft'), expectedUpdatedAt: expected.data },
      );
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof VehicleStateConflict) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof VehicleNotDraft) {
        res.status(409).json({
          error:
            'Esta ficha já não é um rascunho por publicar. Atualize a página; a viatura foi preservada.',
        });
        return;
      }
      if (['P2003', 'P2014'].includes((err as { code?: string }).code ?? '')) {
        res.status(409).json({
          error: 'Esta viatura tem histórico de vendas ou retoma associado e deve ser preservada.',
        });
        return;
      }
      if (err instanceof VehicleNotFound) {
        res.status(404).json({ error: 'Vehicle not found' });
        return;
      }
      if (err instanceof VehicleHasSale) {
        res.status(409).json({
          error:
            'Esta viatura tem uma venda activa. Use o fluxo Anular venda para preservar o histórico.',
        });
        return;
      }
      throw err;
    }
  }),
);

export default router;
