import { z } from 'zod';
import { customerCreateSchema } from './customer.js';
import { taskCreateFields, taskTimeSchema, validateTaskRecurrence } from './task.js';

export const opportunityFilters = [
  'abertas',
  'por-responder',
  'minhas',
  'sem-responsavel',
  'atrasadas',
  'encerradas',
  'hoje',
  'todas',
] as const;
export type OpportunityFilter = (typeof opportunityFilters)[number];
export type OpportunityState = 'OPEN' | 'LOST' | 'WON' | 'VOID';
export type OpportunityEmailStatus = 'PENDING' | 'ACCEPTED' | 'DELIVERED' | 'FAILED' | 'UNCERTAIN';

export const opportunityListSchema = z.object({
  order: z.enum(['priority', 'recent']).default('priority'),
  owner: z.string().max(100).optional(),
  filter: z.enum(opportunityFilters).default('abertas'),
  q: z.string().trim().max(100).default(''),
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

// In-person and telephone intake stays within the signed-in CRM. It never
// implies an email address, an unanswered message or a complete buyer file.
export const manualOpportunitySchema = z
  .object({
    requestId: z.string().uuid(),
    origin: z.enum(['PHONE', 'VISIT']),
    phone: customerCreateSchema.shape.phone,
    name: text(120).optional(),
    subject: text(120),
    vehicleId: id.optional(),
    customerId: id.optional(),
    reviewed: z.string().max(64).optional(),
    followUp: z
      .object({
        action: z.enum(['call', 'visit']),
        date: z.string().date(),
        time: taskTimeSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ManualOpportunity = z.infer<typeof manualOpportunitySchema>;
export interface IntakeMatches {
  customers: OpportunityCustomer[];
  requests: { id: string; buyerName: string; vehicleLabel: string | null; subject: string }[];
  reviewed: string;
}
export type IntakeResult = { id: string } | { matches: IntakeMatches };

export const opportunityActionSchema = z
  .discriminatedUnion('action', [
    z.object({ action: z.literal('note'), revision, body: text(5000) }),
    z.object({ action: z.literal('claim'), revision }),
    z.object({
      action: z.literal('follow-up'),
      revision,
      taskId: id,
      version: z.number().int().nonnegative(),
      operation: z.enum(['complete', 'postpone']),
      deadline: z.string().date().optional(),
    }),
    z.object({ action: z.literal('customer'), revision, customerId: id.nullable() }),
    z.object({
      action: z.literal('create-customer'),
      revision,
      customer: customerCreateSchema.pick({ name: true, phone: true, nif: true }),
    }),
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
  id: z.string().uuid().optional(),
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
  conversa: z.string().uuid().optional(),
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
  origin?: 'WEBSITE' | 'EMAIL' | 'PHONE' | 'VISIT';
  buyerName: string;
  hasEmail: boolean;
  subject: string;
  owner: (OpportunityUser & { imageUrl: string | null }) | null;
  stage: OpportunityStage;
  vehicleLabel: string | null;
  stock?: {
    id: string;
    status: string;
    plate: string | null;
    price: string | null;
    photo: string | null;
    mileage: number | null;
    year: number;
  };
  dueToday?: boolean;
  needsReply: boolean;
  overdue: boolean;
  /** Own and general tasks only. Omitted for private tasks. Null means no open follow-up. */
  followUp?: { id?: string; title: string; dueDate: string | null; dueTime?: string | null } | null;
  state: OpportunityState;
  lastActivity: string;
}
export interface OpportunityWorkload {
  open: number;
  reply: number;
  unassigned: number;
  late: number;
}
export interface OpportunityPreview {
  id: string;
  contactPhone?: string;
  /** A local website message only. Opening an email conversation is explicit. */
  message: { receivedAt: string; excerpt: string | null; channel: 'website' | 'email' } | null;
  customer: { name: string; phone: string | null } | null;
}
export interface OpportunityList {
  preview?: OpportunityPreview;
  /** Team totals across all pages, independent of the selected queue. Omitted on search. */
  workload?: OpportunityWorkload;
  items: OpportunitySummary[];
  total: number;
  page: number;
  pageSize: number;
  mailbox?: MailboxStatus;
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
    | 'NOTE'
    | 'CUSTOMER'
    | 'THREAD'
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
  threadRef?: string;
  unavailable?: boolean;
  syncPending?: boolean;
  replyRestricted?: boolean;
}
export interface OpportunityDetail extends OpportunitySummary {
  buyerEmail: string | null;
  contactPhone?: string;
  revision: number;
  vehicle: { id: string; status: string } | null;
  suggestedCustomerId: string | null;
  customer?: OpportunityCustomer | null;
  customers?: OpportunityCustomer[];
  related?: RelatedOpportunity[];
  threadCount?: number;
  threads?: { id: string; subject: string; lastActivity: string; needsReply?: boolean }[];
  nextTask: {
    /** Present only for tasks visible to this user on the task board. */
    id?: string;
    title: string;
    status: string;
    dueDate: string | null;
    dueTime?: string | null;
    assignee: OpportunityUser | null;
    version?: number;
    editable: boolean;
  } | null;
  sale: { id: string; cancelledAt: string | null } | null;
  events: OpportunityEvent[];
  historyBefore: string | null;
  latestReceived: OpportunityMessageReference | null;
  stageProgress: { reachedIds: string[]; earlierNames: string[] };
}
export interface OpportunitySaleMatch {
  manualOrigin?: 'PHONE' | 'VISIT';
  websiteEnquiry?: boolean;
  id: string;
  subject: string;
  stage: OpportunityStage;
  lastActivity: string;
}
export interface OpportunityOptions {
  intake?: { appointments: boolean };
  viewerId: string;
  users: OpportunityUser[];
  stages: OpportunityStage[];
  email: {
    outgoing: boolean;
    inboundConfigured: boolean;
    standMailbox: string | null;
    inbox?: boolean;
  };
}
export type OpportunityRouting = Omit<OpportunityRoutingChange, 'stages'> & {
  stages: OpportunityStage[];
  users: OpportunityUser[];
};

export interface OpportunityCustomer {
  id: string;
  name: string;
  phone: string;
}

export interface RelatedOpportunity {
  id: string;
  subject: string;
  vehicleLabel: string | null;
  state: OpportunityState;
  lastActivity: string;
}

export interface MailboxStatus {
  waiting: number;
  archived: number;
  checkedAt: string | null;
  partial: boolean;
  unavailable: boolean;
}

export interface InboxThreadSummary {
  id: string;
  revision: number;
  name: string;
  sender: string;
  subject: string;
  messageCount: number;
  hasFiles: boolean;
  lastActivity: string;
  archived: boolean;
}

export interface InboxThread extends InboxThreadSummary {
  opportunityId: string | null;
  suggestions: Pick<
    OpportunitySummary,
    'id' | 'buyerName' | 'subject' | 'vehicleLabel' | 'owner' | 'lastActivity'
  >[];
  messages: OpportunityEvent[];
  unavailable: boolean;
}

export interface InboxPage {
  items: InboxThreadSummary[];
  page: number;
  pageSize: number;
  total: number;
  mailbox: MailboxStatus;
  selected: InboxThread | null;
}

export const inboxQuerySchema = opportunityListSchema.omit({ filter: true }).extend({
  folder: z.enum(['pending', 'archived']).default('pending'),
  thread: z.string().uuid().optional(),
});
export const inboxDecisionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('link'), revision, opportunityId: z.string().uuid() }),
  z.object({ action: z.literal('create'), revision, name: text(120), subject: text(120) }),
  z.object({ action: z.literal('archive'), revision }),
  z.object({ action: z.literal('restore'), revision }),
]);
export type InboxDecision = z.infer<typeof inboxDecisionSchema>;
export type InboxQuery = z.infer<typeof inboxQuerySchema>;
