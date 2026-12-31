import { createHmac, timingSafeEqual } from 'node:crypto';
import type { OpportunityEmailStatus, Prisma, PrismaClient } from '@prisma/client';
import type { OpportunityEmailDraft } from '@anm/types';
import { descriptionText, RICH_DESCRIPTION_PREFIX } from '@anm/types';
import { z } from 'zod';
import { buyerAddress } from './opportunityIntake.js';
import type { InboxConfig } from './opportunityMailbox/resend.js';
import { refreshReplyFlag } from './opportunityMailbox/pending.js';
import {
  correspondenceKinds,
  lockOpportunity,
  OpportunityError,
  requireOpen,
} from './opportunityService.js';

export interface OpportunityMailConfig {
  inbox?: InboxConfig;
  enabled: boolean;
  sendKey?: string;
  receivingKey?: string;
  from?: string;
  standMailbox?: string;
  inboundDomain?: string;
  replySecret?: string;
  webhookSecret?: string;
}

export const mailCapabilities = (config: OpportunityMailConfig) =>
  config.inbox
    ? {
        inbox: true,
        outgoing: config.enabled,
        inboundConfigured: true,
        standMailbox: config.inbox.address,
      }
    : {
        outgoing: Boolean(config.enabled && config.sendKey && config.from && config.standMailbox),
        inboundConfigured: Boolean(
          config.inboundDomain && config.receivingKey && config.replySecret && config.webhookSecret,
        ),
        standMailbox: config.standMailbox ?? null,
      };

const resendId = z.string().uuid();
const api = 'https://api.resend.com/emails';
const internetId = z
  .string()
  .max(500)
  .regex(/^<[!-~]+>$/)
  .refine((value) => !/[<>]/.test(value.slice(1, -1)));
const address = z.string().email().max(254);
const messageOrder = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.OpportunityEventOrderByWithRelationInput[];
const threadParentFields = {
  id: true,
  kind: true,
  providerId: true,
  internetId: true,
  internetReferences: true,
} satisfies Prisma.OpportunityEventSelect;

function messageIds(value: unknown) {
  if (typeof value !== 'string') return [];
  return [...value.slice(0, 16000).matchAll(/<[^<>]+>/g)]
    .map(([id]) => id)
    .filter((id) => internetId.safeParse(id).success);
}

function references(ids: string[]) {
  const distinct = [...new Set(ids.reverse())];
  const kept: string[] = [];
  let length = 0;
  for (const id of distinct) {
    if (length + id.length + 1 > 900) break;
    kept.unshift(id);
    length += id.length + 1;
  }
  return kept.join(' ');
}

async function outboundMessageId(
  config: OpportunityMailConfig,
  request: typeof fetch,
  parent: Prisma.OpportunityEventGetPayload<{ select: typeof threadParentFields }>,
  recipient: string,
) {
  const known = internetId.safeParse(parent.internetId);
  if (known.success) return known.data;
  const providerId = resendId.safeParse(parent.providerId);
  if (parent.kind !== 'OUTBOUND_EMAIL' || !providerId.success) return;
  try {
    const response = await request(`${api}/${providerId.data}`, {
      headers: { Authorization: 'Bearer ' + (config.receivingKey ?? config.sendKey) },
      redirect: 'error',
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return;
    const retrieved = z
      .object({ id: resendId, to: z.array(address), message_id: internetId })
      .safeParse(await response.json());
    if (
      retrieved.success &&
      retrieved.data.id === providerId.data &&
      retrieved.data.to.some((email) => buyerAddress(email) === recipient)
    )
      return retrieved.data.message_id;
  } catch {
    // Older sent messages can still have a local reference if the provider ID is unavailable.
  }
}

// Use the complete UUID as a lookup key and MAC to authenticate the mailbox alias.
export function opportunityReplyAddress(config: OpportunityMailConfig, id: string) {
  const mac = createHmac('sha256', config.replySecret!).update(id).digest('hex').slice(0, 24);
  return `o-${id}-${mac}@${config.inboundDomain!.toLowerCase()}`;
}

function matchReplyAddress(config: OpportunityMailConfig, recipients: string[]) {
  const matching = new Set<string>();
  for (const recipient of recipients) {
    const email = buyerAddress(recipient);
    const match = /^o-([0-9a-f-]{36})-[0-9a-f]{24}@/.exec(email);
    if (!match || !resendId.safeParse(match[1]).success) continue;
    const id = match[1]!;
    const expected = opportunityReplyAddress(config, id);
    if (expected.length !== email.length) continue;
    const actualBytes = Buffer.from(email);
    const expectedBytes = Buffer.from(expected);
    if (actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes))
      matching.add(id);
  }
  return matching.size === 1 ? [...matching][0] : undefined;
}

export async function clearReplyFlag(
  tx: Prisma.TransactionClient,
  opportunityId: string,
  since: Date,
  replyToEventId: string | null,
) {
  const target =
    replyToEventId &&
    (await tx.opportunityEvent.findFirst({
      where: { id: replyToEventId, opportunityId },
      select: { id: true, createdAt: true },
    }));
  await tx.opportunity.updateMany({
    where: {
      id: opportunityId,
      state: 'OPEN',
      events: {
        none: {
          kind: { in: ['WEB', 'INBOUND_EMAIL'] },
          ...(target
            ? {
                OR: [
                  { createdAt: { gt: target.createdAt } },
                  { createdAt: target.createdAt, id: { gt: target.id } },
                ],
              }
            : { createdAt: { gte: since } }),
        },
      },
    },
    data: { needsReply: false },
  });
}

export async function sendOpportunityEmail(
  db: PrismaClient,
  config: OpportunityMailConfig,
  opportunityId: string,
  actorId: string,
  draft: OpportunityEmailDraft,
  request: typeof fetch = fetch,
) {
  const capabilities = mailCapabilities(config);
  if (!capabilities.outgoing)
    throw new OpportunityError(503, 'O envio pelo CRM ainda não está configurado.');
  const reserved = await db.$transaction(async (tx) => {
    const item = await lockOpportunity(tx, opportunityId);
    const existing = await tx.opportunityEvent.findUnique({ where: { id: draft.id } });
    if (existing) {
      if (
        existing.opportunityId !== opportunityId ||
        existing.actorId !== actorId ||
        existing.kind !== 'OUTBOUND_EMAIL' ||
        (existing.emailAttachments !== null &&
          !(Array.isArray(existing.emailAttachments) && !existing.emailAttachments.length)) ||
        existing.replyToEventId !== (draft.replyToEventId ?? null) ||
        existing.body !== draft.body ||
        existing.subject !== draft.subject
      )
        throw new OpportunityError(409, 'Esta referência de envio já foi utilizada.');
      const status =
        existing.emailStatus === 'PENDING' && Date.now() - existing.createdAt.getTime() > 60_000
          ? 'UNCERTAIN'
          : existing.emailStatus;
      return { status: status ?? 'UNCERTAIN' } as const;
    }
    requireOpen(item);
    if (!item.buyerEmail)
      throw new OpportunityError(409, 'Este pedido não tem endereço de email disponível.');
    const explicitParent = draft.replyToEventId
      ? await tx.opportunityEvent.findFirst({
          where: {
            id: draft.replyToEventId,
            opportunityId,
            kind: { in: [...correspondenceKinds] },
          },
          select: threadParentFields,
        })
      : null;
    if (draft.replyToEventId && !explicitParent)
      throw new OpportunityError(400, 'A mensagem de referência não pertence a esta conversa.');
    const previous = await tx.opportunityEvent.findFirst({
      where: {
        opportunityId,
        kind: 'OUTBOUND_EMAIL',
        OR: [
          { emailStatus: 'PENDING', createdAt: { gt: new Date(Date.now() - 60_000) } },
          {
            emailStatus: { in: ['PENDING', 'UNCERTAIN'] },
            body: draft.body,
            subject: draft.subject,
          },
        ],
      },
      select: { id: true },
    });
    if (previous)
      throw new OpportunityError(
        409,
        'Existe um envio por confirmar. Consulte o histórico antes de tentar novamente.',
      );
    const parent =
      explicitParent ??
      (await tx.opportunityEvent.findFirst({
        where: {
          opportunityId,
          internetId: { not: null },
          kind: { in: ['INBOUND_EMAIL', 'OUTBOUND_EMAIL'] },
        },
        orderBy: messageOrder,
        select: threadParentFields,
      }));
    const entry = await tx.opportunityEvent.create({
      data: {
        id: draft.id,
        opportunityId,
        actorId,
        kind: 'OUTBOUND_EMAIL',
        subject: draft.subject,
        body: draft.body,
        emailStatus: 'PENDING',
        replyToEventId: explicitParent?.id,
      },
    });
    await tx.opportunity.update({
      where: { id: opportunityId },
      data: { lastActivity: entry.createdAt },
    });
    return { entry, to: item.buyerEmail, parent } as const;
  });
  if ('status' in reserved) return { status: reserved.status };

  let status: OpportunityEmailStatus = 'UNCERTAIN';
  let providerId: string | undefined;
  let referenceChain: string | undefined;
  try {
    const parentId =
      reserved.parent && (await outboundMessageId(config, request, reserved.parent, reserved.to));
    if (parentId) {
      referenceChain = references([
        ...messageIds(reserved.parent?.internetReferences).filter((id) => id !== parentId),
        parentId,
      ]);
    }
    const response = await request(api, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + config.sendKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'opportunity/' + draft.id,
      },
      body: JSON.stringify({
        from: config.from,
        to: [reserved.to],
        subject: draft.subject,
        text: draft.body,
        reply_to: capabilities.inboundConfigured
          ? opportunityReplyAddress(config, opportunityId)
          : config.standMailbox,
        tags: [{ name: 'crm_opportunity_message', value: draft.id }],
        ...(parentId && { headers: { 'In-Reply-To': parentId, References: referenceChain } }),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      const result = z.object({ id: resendId }).safeParse(await response.json());
      if (result.success) {
        providerId = result.data.id;
        status = 'ACCEPTED';
      }
    } else if ([400, 401, 403, 404, 422, 429].includes(response.status)) status = 'FAILED';
  } catch {
    // Network failure can happen after acceptance. Never replay a send automatically.
  }

  return db.$transaction(async (tx) => {
    await lockOpportunity(tx, opportunityId);
    const changed = await tx.opportunityEvent.updateMany({
      where: { id: draft.id, emailStatus: 'PENDING' },
      data: { emailStatus: status, providerId, internetReferences: referenceChain },
    });
    if (!changed.count && referenceChain)
      await tx.opportunityEvent.update({
        where: { id: draft.id },
        data: { internetReferences: referenceChain },
      });
    if (changed.count && status === 'ACCEPTED')
      await clearReplyFlag(
        tx,
        opportunityId,
        reserved.entry.createdAt,
        reserved.entry.replyToEventId,
      );
    const entry = await tx.opportunityEvent.findUniqueOrThrow({
      where: { id: draft.id },
      select: { emailStatus: true },
    });
    return { status: entry.emailStatus ?? 'UNCERTAIN' };
  });
}

export const resendEventSchema = z.object({
  type: z.string(),
  created_at: z.string().datetime({ offset: true }),
  data: z.object({
    email_id: resendId,
    inbox_id: z.string().uuid().optional(),
    to: z.array(z.string().max(320)).max(100).default([]),
    from: z.string().max(320).optional(),
    subject: z.string().optional(),
    message_id: z.string().nullish(),
    tags: z.record(z.string()).nullish(),
  }),
});
type ResendEvent = z.infer<typeof resendEventSchema>;

const outboundEvents = new Map<string, OpportunityEmailStatus>([
  ['email.sent', 'ACCEPTED'],
  ['email.delivered', 'DELIVERED'],
  ['email.failed', 'FAILED'],
  ['email.bounced', 'FAILED'],
  ['email.suppressed', 'FAILED'],
]);

async function trackOutbound(db: PrismaClient, event: ResendEvent, inbox?: InboxConfig) {
  const status = outboundEvents.get(event.type);
  if (!status) return;
  const data = event.data;
  const tagged = resendId.safeParse(data.tags?.crm_opportunity_message);
  const recipient = data.to.length === 1 ? emailSender(data.to[0])?.email : null;
  const from = emailSender(data.from)?.email;
  // Only legacy sends support the CRM tag. Inboxes sends require the exact
  // provider ID returned by the draft or reply endpoint.
  const known = await db.opportunityEvent.findFirst({
    where: {
      kind: 'OUTBOUND_EMAIL',
      OR: [
        { providerId: data.email_id },
        ...(tagged.success ? [{ id: tagged.data, inboxId: null }] : []),
      ],
    },
    select: { id: true, opportunityId: true },
  });
  if (!known) {
    // A delivery or bounce can precede the HTTP send acknowledgement. A
    // pending send to this address only warrants a retry, never a match.
    if (
      inbox &&
      recipient &&
      (from === inbox.address || (!data.from && data.inbox_id === inbox.id))
    ) {
      const inFlight = await db.opportunityEvent.findFirst({
        where: {
          inboxId: inbox.id,
          kind: 'OUTBOUND_EMAIL',
          opportunity: { buyerEmail: recipient },
          OR: [
            { providerId: data.email_id },
            {
              emailStatus: 'PENDING',
              providerId: null,
              createdAt: { gt: new Date(Date.now() - 60000) },
            },
          ],
        },
        select: { id: true },
      });
      if (inFlight) throw new Error('Pending inbox acknowledgement');
    }
    return;
  }

  await db.$transaction(async (tx) => {
    const item = await lockOpportunity(tx, known.opportunityId);
    const entry = await tx.opportunityEvent.findUniqueOrThrow({ where: { id: known.id } });
    if (
      (entry.inboxId &&
        (entry.inboxId !== inbox?.id ||
          !recipient ||
          recipient !== item.buyerEmail ||
          (data.from && from !== inbox.address))) ||
      (!entry.inboxId && !data.to.some((email) => buyerAddress(email) === item.buyerEmail)) ||
      (entry.providerId && entry.providerId !== data.email_id)
    )
      return;
    const occurred = new Date(event.created_at);
    const messageId = internetId.safeParse(data.message_id);
    if (
      (entry.statusAt &&
        (entry.statusAt > occurred ||
          (entry.statusAt.getTime() === occurred.getTime() &&
            (entry.emailStatus !== 'ACCEPTED' || status === 'ACCEPTED')))) ||
      (status === 'ACCEPTED' && ['DELIVERED', 'FAILED'].includes(entry.emailStatus ?? ''))
    ) {
      if (!entry.internetId && messageId.success)
        await tx.opportunityEvent.update({
          where: { id: entry.id },
          data: { internetId: messageId.data },
        });
      return;
    }
    await tx.opportunityEvent.update({
      where: { id: entry.id },
      data: {
        providerId: data.email_id,
        emailStatus: status,
        statusAt: occurred,
        internetId: !entry.internetId && messageId.success ? messageId.data : undefined,
      },
    });
    if (entry.inboxId) {
      await refreshReplyFlag(tx, item.id);
      if (status === 'FAILED' && item.state === 'OPEN')
        await tx.opportunity.updateMany({
          where: { id: item.id, needsReply: true, lastActivity: { lt: occurred } },
          data: { lastActivity: occurred },
        });
    } else if (status !== 'FAILED')
      await clearReplyFlag(tx, item.id, entry.createdAt, entry.replyToEventId);
    else if (
      item.state === 'OPEN' &&
      !(await tx.opportunityEvent.findFirst({
        where: {
          opportunityId: item.id,
          createdAt: { gt: entry.createdAt },
          OR: [
            { kind: 'CONTACT' },
            { kind: 'OUTBOUND_EMAIL', emailStatus: { in: ['DELIVERED', 'ACCEPTED'] } },
          ],
        },
        select: { id: true },
      }))
    ) {
      await tx.opportunity.update({
        where: { id: item.id },
        data: { needsReply: true, lastActivity: new Date() },
      });
    }
  });
}

const receivedBody = z.object({
  id: resendId,
  from: z.string().max(320),
  text: z.string().nullish(),
  html: z.string().nullish(),
  headers: z.record(z.unknown()).nullish(),
  message_id: z.string().nullish(),
  created_at: z.string().datetime({ offset: true }).nullish(),
});

function emailSender(value: string | undefined) {
  const parsed = /^([^<>\r\n]*)<([^<>\r\n]+)>$/.exec(value?.trim() ?? '');
  const email = address.safeParse((parsed?.[2] ?? value)?.trim());
  if (!email.success) return null;
  return {
    email: buyerAddress(email.data),
    name: parsed?.[1]?.replaceAll('\0', '').trim().replace(/^"|"$/g, '').slice(0, 120) || null,
  };
}

export async function processOpportunityEmailEvent(
  db: PrismaClient,
  config: OpportunityMailConfig,
  event: ResendEvent,
  request: typeof fetch = fetch,
) {
  if (event.type !== 'email.received') return trackOutbound(db, event, config.inbox);
  if (config.inbox) return;
  if (!mailCapabilities(config).inboundConfigured) return;
  const data = event.data;
  const id = matchReplyAddress(config, data.to);
  const sender = emailSender(data.from);
  if (!id || !sender) return;
  const matching = await db.opportunity.findFirst({
    where: {
      id,
      buyerEmail: sender.email,
      events: { some: { kind: 'OUTBOUND_EMAIL' } },
    },
    select: { id: true },
  });
  if (
    !matching ||
    (await db.opportunityEvent.findUnique({
      where: { providerId: data.email_id },
      select: { id: true },
    }))
  )
    return;

  const response = await request(`${api}/receiving/${data.email_id}?html_format=cid`, {
    headers: { Authorization: 'Bearer ' + config.receivingKey, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error('Received email could not be loaded');
  const message = receivedBody.parse(await response.json());
  if (message.id !== data.email_id || emailSender(message.from)?.email !== sender.email) return;
  const body = (
    message.text?.trim()
      ? message.text
      : descriptionText(message.html && RICH_DESCRIPTION_PREFIX + message.html)
  ).replaceAll('\0', '');
  const messageId = [message.message_id, data.message_id]
    .map((value) => internetId.safeParse(value))
    .find((parsed) => parsed.success)?.data;
  const headers = new Map(
    Object.entries(message.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]),
  );
  const from = headers.get('from');
  const senderDetails = emailSender(typeof from === 'string' ? from : undefined);
  const inReplyTo = messageIds(headers.get('in-reply-to')).filter((id) => id !== messageId);
  const knownReferences = messageIds(headers.get('references')).filter((id) => id !== messageId);
  const parents = [...new Set([...inReplyTo, ...[...knownReferences].reverse()])].slice(0, 30);
  await db.$transaction(async (tx) => {
    const item = await lockOpportunity(tx, id);
    if (item.buyerEmail !== sender.email) return;
    const previous = await tx.opportunityEvent.findFirst({
      where: {
        opportunityId: id,
        kind: 'INBOUND_EMAIL',
        OR: [{ providerId: data.email_id }, ...(messageId ? [{ internetId: messageId }] : [])],
      },
      select: { id: true },
    });
    if (previous) return;
    const candidates = parents.length
      ? await tx.opportunityEvent.findMany({
          where: {
            opportunityId: id,
            kind: { in: ['INBOUND_EMAIL', 'OUTBOUND_EMAIL'] },
            internetId: { in: parents },
          },
          select: { id: true, internetId: true },
        })
      : [];
    const replyTo = parents
      .map((parent) => candidates.filter((candidate) => candidate.internetId === parent))
      .find((matching) => matching.length === 1)?.[0];
    await tx.opportunityEvent.create({
      data: {
        opportunityId: id,
        providerId: data.email_id,
        kind: 'INBOUND_EMAIL',
        senderName:
          sender.name ?? (senderDetails?.email === sender.email ? senderDetails.name : undefined),
        subject: data.subject?.replaceAll('\0', '').slice(0, 254),
        body: body.trim() ? body : null,
        internetId: messageId,
        internetReferences:
          references(knownReferences.length ? knownReferences : inReplyTo) || null,
        replyToEventId: replyTo?.id,
        createdAt: new Date(message.created_at ?? event.created_at),
      },
    });
    await tx.opportunity.update({
      where: { id },
      data: {
        lastActivity: new Date(),
        ...(item.state === 'OPEN' && { needsReply: true, revision: { increment: 1 } }),
      },
    });
  });
}
