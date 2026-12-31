import { createHash } from 'node:crypto';
import type { OpportunityEmailStatus, PrismaClient } from '@prisma/client';
import type { OpportunityEmailDraft } from '@anm/types';
import {
  lockOpportunity,
  OpportunityError,
  registerCustomerContact,
  requireOpen,
} from '../opportunityService.js';
import { refreshReplyFlag } from './pending.js';
import { reconcileSent } from './reconcile.js';
import { MailboxError, type ResendInbox, safeReply, type MailUpload } from './resend.js';

export async function sendInboxMail(
  db: PrismaClient,
  client: ResendInbox,
  opportunityId: string,
  actorId: string,
  draft: OpportunityEmailDraft,
  files: MailUpload[],
) {
  const inboxId = client.config.id;
  const digest = createHash('sha256')
    .update(JSON.stringify([inboxId, draft.subject, draft.body, draft.replyToEventId, files]))
    .digest('hex');
  const reservation = await db.$transaction(async (tx) => {
    const item = await lockOpportunity(tx, opportunityId);
    const existing = await tx.opportunityEvent.findUnique({ where: { id: draft.id } });
    if (existing) {
      if (
        existing.opportunityId !== opportunityId ||
        existing.actorId !== actorId ||
        existing.kind !== 'OUTBOUND_EMAIL' ||
        existing.mailDigest !== digest
      )
        throw new OpportunityError(409, 'Esta referência de envio já foi utilizada.');
      const stale =
        existing.emailStatus === 'PENDING' && Date.now() - existing.createdAt.getTime() > 60000;
      return {
        result: {
          status: stale ? ('UNCERTAIN' as const) : (existing.emailStatus ?? ('UNCERTAIN' as const)),
        },
      };
    }
    requireOpen(item);
    const to = item.buyerEmail;
    if (!to || to.toLowerCase() === client.config.address.toLowerCase())
      throw new OpportunityError(409, 'Verifique o endereço do destinatário.');
    const parent = draft.replyToEventId
      ? await tx.opportunityEvent.findFirst({
          where: {
            opportunityId,
            id: draft.replyToEventId,
            kind: { in: ['WEB', 'INBOUND_EMAIL', 'OUTBOUND_EMAIL'] },
          },
          select: { id: true, kind: true, inboxId: true, messageId: true, thread: true },
        })
      : null;
    if (draft.replyToEventId && !parent)
      throw new OpportunityError(400, 'A mensagem não pertence a esta oportunidade.');
    if (
      parent?.inboxId &&
      (parent.inboxId !== inboxId ||
        parent.thread?.opportunityId !== opportunityId ||
        parent.thread.inboxId !== inboxId ||
        !parent.messageId)
    )
      throw new OpportunityError(409, 'A mensagem ainda não está disponível. Atualize a conversa.');
    const other = await tx.opportunityEvent.findFirst({
      where: {
        opportunityId,
        kind: 'OUTBOUND_EMAIL',
        OR: [
          { emailStatus: 'PENDING', createdAt: { gt: new Date(Date.now() - 60000) } },
          { mailDigest: digest, emailStatus: { in: ['PENDING', 'UNCERTAIN'] } },
          {
            mailDigest: digest,
            emailStatus: { in: ['ACCEPTED', 'DELIVERED'] },
            createdAt: { gt: new Date(Date.now() - 60000) },
          },
        ],
      },
    });
    if (other)
      throw new OpportunityError(
        409,
        'Já existe um envio recente ou por confirmar. Consulte a conversa antes de repetir.',
      );
    const entry = await tx.opportunityEvent.create({
      data: {
        id: draft.id,
        actorId,
        opportunityId,
        inboxId,
        kind: 'OUTBOUND_EMAIL',
        replyToEventId: parent?.id,
        threadRef: parent?.thread?.id,
        subject: draft.subject,
        mailDigest: digest,
        emailStatus: 'PENDING',
      },
    });
    return { entry, to, parent };
  });
  if (reservation.result) return reservation.result;
  const { entry, parent, to } = reservation;
  let sending = false;
  let status: OpportunityEmailStatus = 'FAILED';
  let providerId: string | undefined;
  let unsafe = false;
  try {
    if (parent?.thread && parent.messageId) {
      const thread = parent.thread.threadId;
      const previous = await client.message(thread, parent.messageId);
      if (!safeReply(previous, to)) {
        unsafe = true;
      } else {
        sending = true;
        providerId = await client.reply(thread, parent.messageId, draft, files);
      }
    } else {
      const remote = await client.createDraft(to, draft, files);
      sending = true;
      providerId = await client.sendDraft(remote, draft.id);
    }
    if (providerId) status = 'ACCEPTED';
  } catch (error) {
    // Creating a draft cannot send mail. A timeout *after* submission can.
    if (
      sending &&
      !(error instanceof MailboxError && [400, 401, 403, 404, 422, 429].includes(error.status))
    )
      status = 'UNCERTAIN';
  }

  await db.$transaction(async (tx) => {
    const item = await lockOpportunity(tx, opportunityId);
    const changed = await tx.opportunityEvent.updateMany({
      where: { id: draft.id, emailStatus: 'PENDING' },
      data: { emailStatus: status, providerId },
    });
    if (changed.count && status === 'ACCEPTED') {
      await registerCustomerContact(tx, item.customerId, entry.createdAt);
      await refreshReplyFlag(tx, opportunityId);
      await tx.opportunity.updateMany({
        where: { id: opportunityId, lastActivity: { lt: entry.createdAt } },
        data: { lastActivity: entry.createdAt },
      });
    }
  });
  if (unsafe)
    throw new OpportunityError(
      409,
      'O endereço de resposta é diferente. Escreva um novo email para o contacto confirmado.',
    );
  if (providerId) {
    // A provider can index the new thread later. Never turn a display failure
    // into an apparent send failure, or send a second time to obtain its id.
    await reconcileSent(
      db,
      client.within(3500),
      draft.id,
      providerId,
      to,
      parent?.thread?.threadId,
    ).catch(() => {});
  }
  return { status };
}
