import { z } from 'zod';
import { taskCreateFields, validateTaskRecurrence } from './task.js';

export const opportunityFilters = [
  'abertas',
  'minhas',
  'sem-responsavel',
  'atrasadas',
  'encerradas',
] as const;
export type OpportunityFilter = (typeof opportunityFilters)[number];
export type OpportunityState = 'OPEN' | 'LOST' | 'WON' | 'VOID';
export type OpportunityEmailStatus = 'PENDING' | 'ACCEPTED' | 'DELIVERED' | 'FAILED' | 'UNCERTAIN';

export const opportunityListSchema = z.object({
  filter: z.enum(opportunityFilters).default('abertas'),
  page: z.coerce.number().int().min(1).max(5000).default(1),
});
const id = z.string().min(1).max(100);
const revision = z.number().int().nonnegative();
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes('\0'));
export const opportunityActionSchema = z
  .discriminatedUnion('action', [
    z.object({ action: z.literal('claim'), revision }),
    z.object({ action: z.literal('owner'), revision, ownerId: id.nullable() }),
    z.object({ action: z.literal('stage'), revision, stageId: id }),
    z.object({
      action: z.literal('contact'),
      revision,
      channel: z.enum(['Telefone', 'Email', 'Presencial', 'Outro']),
      body: text(5000),
    }),
    taskCreateFields.omit({ contactKey: true }).extend({
      action: z.literal('task'),
      revision,
      title: text(160),
      assigneeId: id.optional(),
    }),
    z.object({ action: z.literal('lost'), revision, body: text(500) }),
    z.object({ action: z.literal('vehicle'), revision, vehicleId: id }),
  ])
  .superRefine((change, ctx) => {
    if (change.action === 'task') validateTaskRecurrence(change, ctx);
  });
export type OpportunityAction = z.infer<typeof opportunityActionSchema>;

export const opportunityAttachmentInfo = z.object({
  filename: z.string().min(1).max(120),
  size: z.number().int().positive(),
});
export type OpportunityAttachmentInfo = z.infer<typeof opportunityAttachmentInfo>;
export const opportunityEmailSchema = z
  .object({
    id: z.string().uuid(),
    subject: text(180).refine((value) => !/[\r\n]/.test(value)),
    body: text(10000),
    replyToEventId: id.optional(),
  })
  .strict();
export type OpportunityEmailDraft = z.infer<typeof opportunityEmailSchema>;
export const opportunityHistoryQuerySchema = z.object({
  vista: z.enum(['conversa', 'atividade']).optional(),
  antes: id.optional(),
  mensagem: id.optional(),
});
export type OpportunityHistoryQuery = z.infer<typeof opportunityHistoryQuerySchema>;

export const opportunityRoutingSchema = z
  .object({
    revision,
    mode: z.enum(['manual', 'fixed', 'rotation']),
    sellers: z.array(id).max(50),
    paused: z.array(id).max(50),
    stages: z
      .array(z.object({ id: id.optional(), name: text(60) }))
      .min(1)
      .max(20),
  })
  .superRefine(({ mode, sellers, paused, stages }, ctx) => {
    const valid =
      new Set(sellers).size === sellers.length &&
      new Set(paused).size === paused.length &&
      paused.every((id) => sellers.includes(id)) &&
      (mode !== 'fixed' || sellers.length === 1) &&
      (mode !== 'rotation' || sellers.length >= 1) &&
      new Set(stages.map(({ name }) => name.toLocaleLowerCase('pt-PT'))).size === stages.length &&
      new Set(stages.flatMap(({ id }) => (id ? [id] : []))).size ===
        stages.filter(({ id }) => id).length;
    if (!valid)
      ctx.addIssue({
        code: 'custom',
        message: 'Reveja as etapas, os vendedores selecionados e as pausas.',
      });
  });
export type OpportunityRoutingChange = z.infer<typeof opportunityRoutingSchema>;

export interface OpportunityUser {
  id: string;
  name: string;
}
export interface OpportunityStage {
  id: string;
  name: string;
}
export interface OpportunitySummary {
  id: string;
  buyerName: string;
  hasEmail: boolean;
  subject: string;
  owner: (OpportunityUser & { imageUrl: string | null }) | null;
  stage: OpportunityStage;
  vehicleLabel: string | null;
  needsReply: boolean;
  overdue: boolean;
  state: OpportunityState;
  lastActivity: string;
}
export interface OpportunityList {
  items: OpportunitySummary[];
  total: number;
  page: number;
  pageSize: number;
}
export interface OpportunityMessageReference {
  id: string;
  name: string;
  subject: string | null;
  createdAt: string;
}

export interface OpportunityEvent {
  id: string;
  actor: OpportunityUser | null;
  senderName: string | null;
  kind:
    | 'WEB'
    | 'CONTACT'
    | 'OWNER'
    | 'STAGE'
    | 'TASK'
    | 'LOST'
    | 'WON'
    | 'VEHICLE'
    | 'INBOUND_EMAIL'
    | 'OUTBOUND_EMAIL';
  subject: string | null;
  body: string | null;
  source: string | null;
  emailStatus: OpportunityEmailStatus | null;
  createdAt: string;
  replyTo: OpportunityMessageReference | null;
  attachments: OpportunityAttachmentInfo[];
}
export interface OpportunityDetail extends OpportunitySummary {
  buyerEmail: string | null;
  revision: number;
  vehicle: { id: string; status: string } | null;
  suggestedCustomerId: string | null;
  nextTask: {
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
    assignee: OpportunityUser | null;
    editable: boolean;
  } | null;
  sale: { id: string; cancelledAt: string | null } | null;
  events: OpportunityEvent[];
  historyBefore: string | null;
  latestReceived: OpportunityMessageReference | null;
  stageProgress: { reachedIds: string[]; earlierNames: string[] };
}
export interface OpportunitySaleMatch {
  websiteEnquiry?: boolean;
  id: string;
  subject: string;
  stage: OpportunityStage;
  lastActivity: string;
}
export interface OpportunityOptions {
  viewerId: string;
  users: OpportunityUser[];
  stages: OpportunityStage[];
  email: { outgoing: boolean; inboundConfigured: boolean; standMailbox: string | null };
}
export type OpportunityRouting = Omit<OpportunityRoutingChange, 'stages'> & {
  stages: OpportunityStage[];
  users: OpportunityUser[];
};
