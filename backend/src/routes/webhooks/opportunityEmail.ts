import express, { Router } from 'express';
import { Webhook } from 'svix';
import type { PrismaClient } from '@prisma/client';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import {
  inboxMailType,
  inboxMailEvent,
  syncInboxEvent,
} from '../../lib/server/opportunityMailbox/webhook.js';
import { scanMailbox } from '../../lib/server/opportunityMailbox/sync.js';
import { addressOf, ResendInbox } from '../../lib/server/opportunityMailbox/resend.js';
import {
  processOpportunityEmailEvent,
  resendEventSchema,
  type OpportunityMailConfig,
} from '../../lib/server/opportunityEmail.js';

export function createOpportunityWebhook(
  db: PrismaClient,
  config: OpportunityMailConfig,
  request: typeof fetch = fetch,
) {
  const router = Router();
  router.post(
    '/',
    express.raw({ type: 'application/json', limit: '128kb' }),
    asyncHandler(async (req, res) => {
      if (!config.webhookSecret) {
        res.sendStatus(503);
        return;
      }
      let payload: unknown;
      try {
        if (!Buffer.isBuffer(req.body)) {
          res.sendStatus(400);
          return;
        }
        payload = new Webhook(config.webhookSecret).verify(req.body.toString('utf8'), {
          'svix-id': req.get('svix-id') ?? '',
          'svix-timestamp': req.get('svix-timestamp') ?? '',
          'svix-signature': req.get('svix-signature') ?? '',
        });
      } catch {
        res.sendStatus(400);
        return;
      }
      try {
        if (inboxMailType.safeParse(payload).success) {
          const event = inboxMailEvent.safeParse(payload);
          if (!event.success) {
            res.sendStatus(400);
            return;
          }
          if (config.inbox && event.data.data.inbox_id === config.inbox.id) {
            await syncInboxEvent(db, new ResendInbox(config.inbox, request), event.data);
          }
          res.sendStatus(200);
          return;
        }
        const event = resendEventSchema.safeParse(payload);
        if (!event.success) {
          res.sendStatus(400);
          return;
        }
        if (event.data.data.inbox_id && event.data.data.inbox_id !== config.inbox?.id) {
          res.sendStatus(200);
          return;
        }
        if (config.inbox && event.data.type === 'email.received') {
          // The signed envelope is only a wake-up. The configured inbox itself
          // is the authority for membership, message ids and conversation ids.
          if (event.data.data.to.some((to) => addressOf(to)?.email === config.inbox!.address))
            await scanMailbox(db, new ResendInbox(config.inbox, request), true);
        } else {
          await processOpportunityEmailEvent(db, config, event.data, request);
        }
        res.sendStatus(200);
      } catch {
        // The provider can redeliver the signed event after a transient failure.
        res.sendStatus(503);
      }
    }),
  );
  return router;
}
