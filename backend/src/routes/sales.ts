import { asyncHandler } from '../middleware/asyncHandler.js';
import { json, Router, type Response } from 'express';
import { z } from 'zod';
import {
  saleDocumentTaskSchema,
  fiscalDateSchema,
  DeliveryStatusEnum,
  saleCommissionSchema,
  saleCreateSchema,
  saleAttributionSchema,
  saleOriginSchema,
} from '@anm/types';
import {
  SaleNotFound,
  TradeInVehicleConflict,
  VehicleAlreadySold,
  VehicleNotSellable,
  createSaleDocumentTask,
  createSale,
  getSaleById,
  listSales,
  updateSaleCommission,
  updateSaleDelivery,
  updateSaleAttribution,
} from '../lib/server/saleService.js';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import { TaskValidationError } from '../lib/server/taskService.js';
import { param } from '../lib/http.js';
import { readCrmList } from '../lib/data/crmListCache.js';
import { addSaleThumbnails } from '../lib/server/saleListThumbnails.js';
import { logger } from '../logger.js';
import { OpportunityError } from '../lib/server/opportunityService.js';

import { saleCancellationDecisionSchema, saleCancellationSchema } from '@anm/types';
import {
  cancelSale,
  previewSaleCancellation,
  SaleCancellationError,
  getSaleResolutionContext,
} from '../lib/server/saleCancellationService.js';

import { prisma } from '../db.js';
import saleAccounts from './saleAccounts.js';
import { decodeSaleFiles, saveSaleFiles } from '../lib/server/saleFiles.js';
const router = Router();
router.use(saleAccounts);
router.post('/files/sale/:id', requireUser, json({limit:'12mb'}), asyncHandler(async (req, res) => {
  let files;
  try {
    files = decodeSaleFiles(req.body?.documents);
    if (!files.length) throw Error();
  } catch {
    res.status(400).json({error: 'Escolha até cinco ficheiros PDF, JPG ou PNG, até 4 MB por ficheiro e 8 MB por envio.'});
    return;
  }
  const saleId = param(req, 'id');
  const added = await prisma.$transaction(async tx => {
    const sale = await tx.sale.findUnique({where: {id: saleId}, select: {originalVehicleId: true}});
    if (!sale) return false;
    await saveSaleFiles(tx, saleId, sale.originalVehicleId, files);
    return true;
  });
  if (!added) { res.sendStatus(404); return; }
  res.sendStatus(201);
}));
router.get('/files/:scope/:id',requireUser,asyncHandler(async(req,res)=>{
  const id=String(req.params.id);
  if(req.params.scope==='download'){
    const [file]=await prisma.$queryRaw<{name:string;mime:string;bytes:Uint8Array}[]>`SELECT name,mime,bytes FROM "SaleDocument" WHERE id=${id}`;
    if(!file){res.sendStatus(404);return;}
    res.set({'Content-Type':file.mime,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox",'Cache-Control':'private, no-store','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name)}).send(Buffer.from(file.bytes));return;
  }
  if(!['sale','vehicle'].includes(String(req.params.scope))){res.sendStatus(404);return;}
  const rows=req.params.scope==='sale'?await prisma.$queryRaw`SELECT id,name,warranty FROM "SaleDocument" WHERE "saleId"=${id} ORDER BY "createdAt",id`:await prisma.$queryRaw`SELECT id,name,warranty FROM "SaleDocument" WHERE "vehicleId"=${id} ORDER BY "createdAt",id`;
  res.set('Cache-Control','private, no-store').json(rows);
}));

router.get(
  '/:id/cancellation/context',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    try {
      res.set('Cache-Control', 'no-store').json(await getSaleResolutionContext(param(req, 'id')));
    } catch (err) {
      if (err instanceof SaleCancellationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);

const deliveryUpdateSchema = z.object({
  deliveryStatus: DeliveryStatusEnum,
  deliveryDate: z.coerce.date().optional().nullable(),
});

const listQuerySchema = z.object({
  origin: saleOriginSchema.optional(),
  websiteContact: z.literal('1').optional(),
  state: z.enum(['ACTIVE', 'CANCELLED']).default('ACTIVE'),
  q: z.string().optional(),
  deliveryStatus: DeliveryStatusEnum.optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  // Cap is generous so the desktop /vendas export can pull the whole filtered
  // set in a single call. Listing pages still default to 25.
  pageSize: z.coerce.number().int().min(1).max(10000).default(25),
  sortBy: z.enum(['saleDate', 'salePrice', 'realProfit', 'marginPct']).default('saleDate'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  thumbnails: z.literal('1').optional(),
  followUp: z.literal('1').optional(),
  balance: z.enum(['DUE', 'UNVERIFIED', 'CREDIT', 'SETTLED']).optional(),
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
    const { thumbnails, ...filters } = parsed.data;
    if (filters.state === 'CANCELLED' && filters.balance) {
      res.status(400).json({ error: 'Não se aplicam filtros de saldo a vendas anuladas.' });
      return;
    }
    const result = await readCrmList('sales', req.user, filters, () => listSales(filters));
    const payload = thumbnails
      ? await addSaleThumbnails(result).catch((err) => {
          logger.warn({ err }, 'Failed to load sales thumbnails');
          return result;
        })
      : result;
    res.set('Cache-Control', 'private, no-store');
    res.json(payload);
  }),
);

router.post(
  '/',
  requireUser, json({limit:'12mb'}),
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    let files;
    try{files=decodeSaleFiles(req.body?.documents ?? []);}catch{res.status(400).json({error:'Anexe até cinco PDF, JPG ou PNG, até 4 MB por ficheiro e 8 MB no total.'});return;}
    const parsed = saleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const result = await createSale(parsed.data, {
        actorId: req.user.id,
        actorName: req.user.name,
      },files);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof OpportunityError) {
        res.status(err.status).json({ error: err.message, field: err.field });
        return;
      }
      if (err instanceof SaleCancellationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof VehicleAlreadySold) {
        res.status(409).json({ error: 'Esta viatura já tem uma venda registada.' });
        return;
      }
      if (err instanceof VehicleNotSellable) {
        res.status(409).json({
          error: `Viatura em estado "${err.status}" não pode ser vendida.`,
        });
        return;
      }
      // Trade-in vehicle collided with an existing inventory row. The body
      // carries `field` so the form can paint the offending input red without
      // losing the dealer's typed data (they fix it inline and resubmit).
      if (err instanceof TradeInVehicleConflict) {
        res.status(409).json({
          error:
            err.field === 'vin'
              ? `Já existe uma viatura no sistema com este VIN (${err.value}).`
              : `Já existe uma viatura no sistema com esta matrícula (${err.value}).`,
          field: `tradeIn.${err.field}`,
        });
        return;
      }
      if ((err as { code?: string }).code === 'P2002') {
        res.status(409).json({ error: 'Conflict (unique constraint).' });
        return;
      }
      throw err;
    }
  }),
);

router.get(
  '/:id',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const sale = await getSaleById(param(req, 'id'), req.user?.id);
    if (!sale) {
      res.status(404).json({ error: 'Sale not found' });
      return;
    }
    res.json(sale);
  }),
);

router.patch(
  '/:id/attribution',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = saleAttributionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Reveja a origem e a conversa selecionadas.' });
      return;
    }
    try {
      await updateSaleAttribution(param(req, 'id'), parsed.data, {
        actorId: req.user!.id,
        actorName: req.user!.name,
      });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof SaleNotFound) {
        res.status(404).json({ error: 'Venda não encontrada.' });
        return;
      }
      if (err instanceof OpportunityError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);

router.post('/:id/document-task', requireUser, asyncHandler(async (req: AuthedRequest, res: Response) => {
  if (!req.user) { res.status(401).json({ error: 'Unauthorized' }); return; }
  const parsed = saleDocumentTaskSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues[0]?.message }); return; }
  try {
    res.json(await createSaleDocumentTask(param(req, 'id'), parsed.data, { actorId: req.user.id, actorName: req.user.name }));
  } catch (err) {
    if (err instanceof SaleNotFound) { res.status(404).json({ error: 'Venda não encontrada.' }); return; }
    if (err instanceof TaskValidationError) { res.status(409).json({ error: err.message }); return; }
    throw err;
  }
}));

router.patch(
  '/:id/commission',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = z
      .object({
        commission: saleCommissionSchema,
        gross: z.boolean().optional(),
        commissionDate: fiscalDateSchema.optional(),
        vatDate: fiscalDateSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Indique um valor de comissão válido em euros.' });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      await updateSaleCommission(
        param(req, 'id'),
        parsed.data.commission,
        {
          actorId: req.user.id,
          actorName: req.user.name,
        },
        parsed.data,
      );
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof SaleCancellationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof SaleNotFound) {
        res.status(404).json({ error: 'Sale not found' });
        return;
      }
      throw err;
    }
  }),
);

router.patch(
  '/:id/delivery',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res: Response) => {
    const parsed = deliveryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid body', issues: parsed.error.issues });
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      await updateSaleDelivery(
        param(req, 'id'),
        {
          deliveryStatus: parsed.data.deliveryStatus,
          deliveryDate: parsed.data.deliveryDate ?? null,
        },
        { actorId: req.user.id, actorName: req.user.name },
      );
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof SaleCancellationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof SaleNotFound) {
        res.status(404).json({ error: 'Sale not found' });
        return;
      }
      throw err;
    }
  }),
);

// Explicit error forwarding for Express 4, including infrastructure failures.
for (const operation of ['preview', 'confirm'] as const) {
  router.post(
    `/:id/cancellation/${operation}`,
    requireUser,
    (req: AuthedRequest, res: Response, next) => {
      void (async () => {
        if (!req.user) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        const parsed = (
          operation === 'preview' ? saleCancellationDecisionSchema : saleCancellationSchema
        ).safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
            issues: parsed.error.issues,
          });
          return;
        }
        try {
          const result =
            operation === 'preview'
              ? await previewSaleCancellation(
                  param(req, 'id'),
                  saleCancellationDecisionSchema.parse(parsed.data),
                )
              : await cancelSale(param(req, 'id'), saleCancellationSchema.parse(parsed.data), {
                  actorId: req.user.id,
                });
          res.set('Cache-Control', 'no-store').json(result);
        } catch (err) {
          if (err instanceof SaleCancellationError) {
            res
              .status(err.status)
              .json({ error: err.message, dependencySaleId: err.dependencySaleId });
            return;
          }
          throw err;
        }
      })().catch(next);
    },
  );
}

export default router;
