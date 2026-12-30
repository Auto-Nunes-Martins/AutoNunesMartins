import { Router } from 'express';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import type { BudgetQuery, ContactBudgetDatabase } from '../../lib/server/contactBudget.js';

const schema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  action: z.enum(['subscribe', 'unsubscribe']),
  code: z.string().regex(/^\d{6}$/).optional(),
  website: z.literal('').optional(),
}).strict();

interface Config {
  enabled: boolean;
  secret?: string;
  apiKey?: string;
  from?: string;
  daily: number;
}
const consentVersion = 'homepage-vehicles-campaigns-v1';
class Limited extends Error {}

async function charge(tx: BudgetQuery, key: string, limit: number, seconds: number) {
  const rows = await tx.query(
    `INSERT INTO "ContactBudgetCounter" ("key","count","expiresAt")
     VALUES ($1,1,now()+$2::int * interval '1 second')
     ON CONFLICT ("key") DO UPDATE SET
       "count"=CASE WHEN "ContactBudgetCounter"."expiresAt"<=now()
         THEN 1 ELSE "ContactBudgetCounter"."count"+1 END,
       "expiresAt"=CASE WHEN "ContactBudgetCounter"."expiresAt"<=now()
         THEN EXCLUDED."expiresAt" ELSE "ContactBudgetCounter"."expiresAt" END
     WHERE "ContactBudgetCounter"."count"<$3 OR "ContactBudgetCounter"."expiresAt"<=now()
     RETURNING "key"`,
    [key, seconds, limit],
  );
  if (!rows.length) throw new Limited();
}

export function createNewsletterRouter(config: Config, db: ContactBudgetDatabase, send = fetch) {
  const router = Router();
  router.post('/', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { enabled, secret, apiKey, from } = config;
    if (!enabled || !secret || !apiKey || !from) return res.status(503).json({ ok: false });
    const provided = Buffer.from(req.header('x-contact-relay') ?? '');
    const expected = Buffer.from(secret);
    const client = req.header('x-contact-client') ?? '';
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected) ||
        !/^[0-9a-f]{64}$/.test(client)) return res.status(403).json({ ok: false });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ ok: false });
    const { action, email, code } = parsed.data;
    const sign = (value: string) => createHmac('sha256', secret)
      .update('newsletter:' + value).digest('hex');
    const key = sign(email);
    const digest = (value: string) => sign([key, action, consentVersion, value].join(':'));

    if (code) {
      // A single row per address prevents replay, including after a later cancellation.
      const confirmed = await db.transaction(async tx => {
        const [attempt] = await tx.query<{ digest: string }>(
          `UPDATE "NewsletterChallenge" SET "remaining"="remaining"-1
           WHERE "key"=$1 AND "remaining">0 AND "expiresAt">now() RETURNING "digest"`,
          [key],
        );
        if (!attempt || !timingSafeEqual(Buffer.from(attempt.digest), Buffer.from(digest(code))))
          return false;
        await tx.query('DELETE FROM "NewsletterChallenge" WHERE "key"=$1', [key]);
        if (action === 'subscribe') {
          await tx.query(
            `INSERT INTO "NewsletterSubscription" ("email","consentVersion")
             VALUES ($1,$2) ON CONFLICT ("email") DO NOTHING`, [email, consentVersion],
          );
        } else {
          await tx.query('DELETE FROM "NewsletterSubscription" WHERE "email"=$1', [email]);
        }
        return true;
      });
      return res.status(confirmed ? 200 : 400).json({ ok: confirmed });
    }

    const pin = String(randomInt(1_000_000)).padStart(6, '0');
    try {
      await db.transaction(async tx => {
        await tx.query(`DELETE FROM "NewsletterChallenge" WHERE "expiresAt"<=now()`);
        await tx.query(`DELETE FROM "ContactBudgetCounter"
          WHERE "key" LIKE 'news:%' AND "expiresAt"<=now()`);
        await charge(tx, 'news:day', config.daily, 86400);
        await charge(tx, 'news:ip:' + client, 5, 600);
        await charge(tx, 'news:email:' + key, 3, 3600);
        await tx.query(
          `INSERT INTO "NewsletterChallenge" ("key","digest","expiresAt","remaining")
           VALUES ($1,$2,now()+interval '10 minutes',5)
           ON CONFLICT ("key") DO UPDATE SET "digest"=EXCLUDED."digest",
             "expiresAt"=EXCLUDED."expiresAt", "remaining"=5`, [key, digest(pin)],
        );
      });
    } catch (error) {
      if (error instanceof Limited) return res.status(429).json({ ok: false });
      throw error;
    }
    const purpose = action === 'subscribe' ? 'confirmar a subscrição' : 'cancelar a subscrição';
    try {
      const result = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to: [email],
          subject: 'Código para ' + purpose + ' da newsletter | Auto Nunes Martins',
          text: 'Para ' + purpose + ' da newsletter da Auto Nunes Martins, introduza este código no site: ' +
            pin + '\n\nO código é válido durante 10 minutos. Se não fez este pedido, ignore esta mensagem.',
        }),
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
      });
      if (result.ok && (await result.json() as { id?: string }).id)
        return res.status(202).json({ ok: true });
    } catch {
      // Never log a recipient, confirmation code or provider response.
    }
    return res.status(502).json({ ok: false });
  }));
  return router;
}
