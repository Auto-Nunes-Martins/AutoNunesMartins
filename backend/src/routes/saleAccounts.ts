import { Router, raw, type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { saleReceiptSchema, saleFinanceSchema } from '@anm/types';
import { requireUser, type AuthedRequest } from '../middleware/clerk.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { param } from '../lib/http.js';
import { prisma } from '../db.js';
import {
  recordReceipt,
  setExpectedFinance,
  voidReceipt,
  SaleAccountError,
} from '../lib/server/saleAccounts.js';
import { invoiceLimit, saveOfficialInvoice } from '../lib/server/saleInvoice.js';

const router = Router();
router.post(
  '/:id/receipts',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res) => {
    const input = saleReceiptSchema.safeParse(req.body);
    if (!input.success)
      throw new SaleAccountError(400, 'Reveja o montante, a data e os dados do pagamento.');
    await recordReceipt(param(req, 'id'), input.data, req.user!);
    res.sendStatus(204);
  }),
);
router.post(
  '/:id/finance-expected',
  requireUser,
  asyncHandler(async (req, res) => {
    const input = saleFinanceSchema.safeParse(req.body);
    if (!input.success)
      throw new SaleAccountError(400, 'Indique um montante de financiamento válido.');
    await setExpectedFinance(param(req, 'id'), input.data.amount, input.data.previous);
    res.sendStatus(204);
  }),
);
router.post(
  '/:id/receipts/:receipt/void',
  requireUser,
  asyncHandler(async (req: AuthedRequest, res) => {
    const reason = z.string().trim().min(1).max(200).safeParse(req.body?.reason);
    if (!reason.success) throw new SaleAccountError(400, 'Indique o motivo da anulação.');
    await voidReceipt(param(req, 'id'), param(req, 'receipt'), reason.data, req.user!.id);
    res.sendStatus(204);
  }),
);
router.post(
  '/:id/invoice',
  requireUser,
  raw({ type: 'application/pdf', limit: invoiceLimit }),
  asyncHandler(async (req: AuthedRequest, res) => {
    let number: string;
    try {
      number = decodeURIComponent(req.get('x-invoice-number') ?? '');
    } catch {
      throw new SaleAccountError(400, 'Número de fatura inválido.');
    }
    await saveOfficialInvoice(param(req, 'id'), { number, pdf: req.body }, 'manual', req.user!.id);
    res.sendStatus(204);
  }),
);
router.get(
  '/:id/invoice',
  requireUser,
  asyncHandler(async (req, res) => {
    const file = await prisma.saleInvoice.findUnique({
      where: { saleId: param(req, 'id') },
      select: { pdf: true },
    });
    if (!file?.pdf) {
      res.sendStatus(404);
      return;
    }
    res
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="fatura.pdf"',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': 'sandbox',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(file.pdf);
  }),
);
const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof SaleAccountError) res.status(error.status).json({ error: error.message });
  else next(error);
};
router.use(handleError);
export default router;
