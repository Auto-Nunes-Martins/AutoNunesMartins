import { fiscalDateSchema } from './expense.js';
import { registeredBrandSchema } from './brands.js';
import { z } from 'zod';
import { BuyerTypeEnum, DeliveryStatusEnum, FuelEnum, TradeInDispositionEnum } from './enums.js';
import { moneySchema } from './decimal.js';
import { openingReceiptsSchema } from './saleReceipts.js';
import {
  knownMileageSchema,
  licensePlatePtSchema,
  pendingDocFlagsSchema,
  vehicleCreateSchema,
} from './vehicle.js';

/** Handover fields encode a calendar date, not the time the keys changed hands.
 * The CRM stores the selected day at UTC midnight. Compare it to today's
 * business date in Lisbon, including the summer offset. */
export function deliveryDateError(
  status: string,
  date: string | Date | null | undefined,
  now = new Date(),
): string | null {
  if (status !== 'DELIVERED' || !date) return null;
  const day = (typeof date === 'string' ? date : date.toISOString()).slice(0, 10);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(now);
  return day > today ? 'A data de uma entrega concluída não pode ser futura.' : null;
}

export function pendingSaleDocuments(flags: unknown): string[] {
  const labels = { financing: 'Financiamento', imt: 'IMT', registration: 'Registo', docs: 'Documentação' };
  if (!flags || typeof flags !== 'object') return [];
  return Object.entries(labels).filter(([key]) => (flags as Record<string, unknown>)[key] === true).map(([, label]) => label);
}

export const saleDocumentTaskSchema = z.object({
  dueDate: z.string().date('Escolha um prazo válido.'),
  reminderDate: z.string().date('Escolha uma data de lembrete válida.').optional(),
}).strict().refine(dates => !dates.reminderDate || dates.reminderDate <= dates.dueDate, {
  path: ['reminderDate'], message: 'O lembrete deve ser no prazo ou antes dele.',
});
export type SaleDocumentTaskDates = z.infer<typeof saleDocumentTaskSchema>;

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/**
 * A car the customer hands over as partial payment, recorded inline on the
 * sale-creation request. The backend persists it as a `TradeIn` row tied to
 * the new `Sale` as a separate acquisition and (when `disposition === 'STOCK'`)
 * creates a fresh `Vehicle` row in inventory so the car can be re-sold later.
 *
 * Stock identification follows the main vehicle form: plate required, VIN
 * optional. SCRAP does not create inventory and may omit both identifiers.
 */
export const tradeInCreateSchema = z
  .object({
    brand: registeredBrandSchema,
    model: z.string().trim().min(1, 'Modelo obrigatório').max(80),
    year: vehicleCreateSchema.shape.year,
    fuel: vehicleCreateSchema.shape.fuel,
    mileage: z.preprocess(emptyToUndefined, knownMileageSchema),
    licensePlate: z.preprocess(emptyToUndefined, licensePlatePtSchema.optional()),
    vin: vehicleCreateSchema.shape.vin,
    allowanceValue: moneySchema.refine(
      (value) => Number(value) >= 0,
      'O valor da retoma não pode ser negativo.',
    ),
    disposition: TradeInDispositionEnum,
    notes: z.preprocess(emptyToUndefined, z.string().max(2000).optional()),
    pendingDocFlags: pendingDocFlagsSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.disposition === 'STOCK' && !val.licensePlate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['licensePlate'],
        message: 'Matrícula obrigatória quando a viatura entra no stock.',
      });
    }
  });
export type TradeInCreate = z.infer<typeof tradeInCreateSchema>;

export const saleCommissionSchema = moneySchema.refine(
  (value) => Number(value) >= 0 && Number(value) <= 9999999999.99,
  'A comissão deve ser entre 0 e 9 999 999 999,99 €.',
);

export const saleOriginSchema = z.enum([
  'UNKNOWN',
  'WEBSITE',
  'WALK_IN',
  'STANDVIRTUAL',
  'OLX',
  'SOCIAL_MEDIA',
  'REFERRAL',
  'RETURNING_CUSTOMER',
  'OTHER',
]);
export type SaleOrigin = z.infer<typeof saleOriginSchema>;
export const saleOriginLabels: Record<SaleOrigin, string> = {
  UNKNOWN: 'Por identificar',
  WEBSITE: 'Website do stand',
  WALK_IN: 'Visita ao stand',
  STANDVIRTUAL: 'Standvirtual',
  OLX: 'OLX',
  SOCIAL_MEDIA: 'Redes sociais',
  REFERRAL: 'Recomendação',
  RETURNING_CUSTOMER: 'Cliente habitual',
  OTHER: 'Outra origem',
};

export const saleAttributionSchema = z
  .object({
    origin: saleOriginSchema.optional(),
    opportunityId: z.string().uuid().optional(),
    expectedOrigin: saleOriginSchema,
    expectedOpportunityId: z.string().uuid().nullable(),
  })
  .strict();
export type SaleAttribution = z.infer<typeof saleAttributionSchema>;

export const saleCreateSchema = z.object({
  receivables: openingReceiptsSchema.optional(),
  reservationId: z.string().uuid().optional(),
  vehicleId: z.string().min(1),
  origin: saleOriginSchema.optional(),
  opportunityId: z.string().uuid().optional(),
  customerId: z.string().min(1),
  salePrice: moneySchema,
  saleDate: z.coerce.date(),
  deliveryDate: z.coerce.date().optional(),
  deliveryStatus: DeliveryStatusEnum.default('PENDING'),
  /** Legacy net input retained for older callers. New CRM uses commissionGross. */
  commission: saleCommissionSchema.optional().default('0'),
  commissionGross: saleCommissionSchema.optional(),
  commissionDate: fiscalDateSchema.optional(),
  vatDate: fiscalDateSchema.optional(),
  /** Owner configuration: zero vehicle VAT for COMERCIANTE; other VAT unaffected. */
  buyerType: BuyerTypeEnum.default('PARTICULAR'),
  /**
   * Optional trade-in, recorded as a separate acquisition without changing
   * this sale's margin/VAT. STOCK creates a new draft Vehicle linked to it.
   */
  tradeIn: tradeInCreateSchema.optional(),
});
export type SaleCreate = z.infer<typeof saleCreateSchema>;

export const saleCancellationDecisionSchema = z
  .object({
    reason: z.string().trim().min(3, 'Indique o motivo (3 a 500 caracteres).').max(500),
    operation: z.enum(['CANCEL', 'DELETE']).optional(),
    tradeInAction: z.enum(['RETURN', 'KEEP', 'DELETE']).optional(),
    independentAcquisitionDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Indique a data de aquisição.')
      .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
      }, 'Data de aquisição inválida.')
      .optional(),
    independentPurchasePrice: moneySchema
      .refine(
        (value) => Number(value) >= 0 && Number(value) <= 9999999999.99,
        'O valor deve ser entre 0 e 9 999 999 999,99 €.',
      )
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.tradeInAction === 'KEEP' && value.independentPurchasePrice === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['independentPurchasePrice'],
        message: 'Confirme o valor de aquisição independente da retoma.',
      });
    }
    if (value.tradeInAction !== 'KEEP' && value.independentPurchasePrice !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['independentPurchasePrice'],
        message: 'O valor de aquisição aplica-se apenas à retoma mantida.',
      });
    }
    if (value.tradeInAction !== 'KEEP' && value.independentAcquisitionDate !== undefined)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['independentAcquisitionDate'],
        message: 'A data de aquisição aplica-se à retoma mantida.',
      });
    if (value.tradeInAction === 'DELETE' && value.operation !== 'DELETE')
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tradeInAction'],
        message: 'Só pode eliminar uma retoma criada por engano ao corrigir o registo da venda.',
      });
  });
export const saleCancellationSchema = z
  .object({
    decision: saleCancellationDecisionSchema,
    confirmed: z.literal(true),
    reviewToken: z.string().min(1),
    deletionConfirmation: z.literal('ELIMINAR').optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.decision.operation === 'DELETE' && value.deletionConfirmation !== 'ELIMINAR')
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deletionConfirmation'],
        message: 'Confirme a eliminação na revisão final.',
      });
  });
export type SaleCancellationDecision = z.infer<typeof saleCancellationDecisionSchema>;
export type SaleCancellation = z.infer<typeof saleCancellationSchema>;

/** Shape returned by the API for an existing trade-in on a sale. */
export const tradeInSchema = z.object({
  id: z.string(),
  saleId: z.string(),
  brand: z.string(),
  model: z.string(),
  year: z.number().int(),
  fuel: FuelEnum,
  mileage: z.number().int(),
  licensePlate: z.string().nullable(),
  vin: z.string().nullable(),
  allowanceValue: moneySchema,
  disposition: TradeInDispositionEnum,
  resultingVehicleId: z.string().nullable(),
  notes: z.string().nullable(),
});
export type TradeIn = z.infer<typeof tradeInSchema>;

export const saleUpdateSchema = saleCreateSchema.omit({receivables: true}).partial().extend({
  id: z.string().min(1),
});
export type SaleUpdate = z.infer<typeof saleUpdateSchema>;

export const saleFiguresSchema = z.object({
  salePrice: moneySchema,
  purchasePrice: moneySchema,
  expensesTotal: moneySchema,
  margin: moneySchema,
  vatAmount: moneySchema,
  /**
   * Same `commission` value persisted on the Sale row, surfaced in figures
   * so callers can render it as its own line in the profit breakdown.
   */
  commission: moneySchema,
  realProfit: moneySchema,
});
export type SaleFigures = z.infer<typeof saleFiguresSchema>;
