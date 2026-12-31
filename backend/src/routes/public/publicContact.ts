import { cache } from '../../lib/data/cache.js';
import type { ContactBudgetStore } from '../../lib/server/contactBudget.js';
import { contactEmailHtml } from '../../lib/server/contactEmail.js';
import {
  contactEmailLogoAttachment,
  contactEmailArrowAttachment,
} from '../../lib/server/contactEmailLogo.js';
import { contactEmailSubject } from '../../lib/server/contactEmailSubject.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { Router } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const contactSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine((v) => !/[\r\n]/.test(v) && !v.includes('\0')),
    email: z.string().trim().email().max(254),
    subject: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine((v) => !/[\r\n]/.test(v) && !v.includes('\0')),
    message: z.string().trim().min(1).max(5000).refine((v) => !v.includes('\0')),
    page: z
      .string()
      .max(300)
      .regex(/^\/[a-zA-Z0-9/_-]*$/),
    website: z.string().max(200).default(''),
    requestId: z.string().uuid(),
  })
  .strict();

export interface ContactConfig {
  enabled: boolean;
  crmBaseUrl?: string;
  apiKey?: string;
  from?: string;
  to?: string;
  relaySecret?: string;
}

// Keep provider delivery and the optional CRM follow-up independent.
export function createPublicContactRouter(
  config: ContactConfig,
  send: typeof fetch = fetch,
  budget?: ContactBudgetStore,
) {
  const router = Router();
  const ready = () =>
    config.enabled && config.relaySecret && budget && (budget.crmOnly || (config.apiKey && config.from && config.to));
  const authorised = (token: string | undefined) => {
    const expected = Buffer.from(config.relaySecret ?? '');
    const actual = Buffer.from(token ?? '');
    return (
      expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  };
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      if (!ready()) {
        res.status(503).json({ error: 'O envio de pedidos ainda não está disponível.' });
        return;
      }
      if (!authorised(req.header('x-contact-relay'))) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Formato inválido.' });
        return;
      }
      const parsed = contactSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Verifique os campos do formulário.' });
        return;
      }
      const data = parsed.data;
      if (data.website) {
        res.status(400).json({ error: 'Não foi possível enviar o pedido.' });
        return;
      }
      const text = `Pedido de contacto — Auto Nunes Martins\n\nNome: ${data.name}\nEmail: ${data.email}\nAssunto: ${data.subject}\nPágina: ${data.page}\n\n${data.message}\n\nUm pedido de visita não constitui um agendamento confirmado. Responda ao cliente para combinar o horário.`;
      const email = budget!.crmOnly ? null : {
        from: config.from,
        to: [config.to],
        reply_to: data.email,
        subject: contactEmailSubject(data),
        text,
        html: contactEmailHtml(data),
        attachments: [contactEmailLogoAttachment(), contactEmailArrowAttachment()],
      };
      let reservation;
      try {
        reservation = await budget!.reserve(
          req.header('x-contact-client') ?? req.ip ?? 'unknown',
          data.requestId,
          JSON.stringify(email ?? [data.name, data.email, data.subject, data.message, data.page]),
          data,
        );
      } catch {
        res.status(503).json({ error: 'O envio de pedidos está temporariamente indisponível.' });
        return;
      }
      if (reservation.kind === 'sent') {
        if (budget!.crmOnly) {
          cache.clearPrefix('notifications:');
          cache.clearPrefix('dashboard:');
        }
        res.status(202).json({ ok: true });
        return;
      }
      if (reservation.kind === 'limited') {
        res
          .set('Retry-After', String(reservation.retryAfter))
          .status(429)
          .json({ error: 'Limite de envios atingido. Tente mais tarde.' });
        return;
      }
      if (reservation.kind === 'conflict') {
        res
          .status(409)
          .json({ error: 'Este pedido já não pode ser repetido. Abra um novo formulário.' });
        return;
      }
      cache.clearPrefix('notifications:');
      cache.clearPrefix('dashboard:');
      try {
        const taskUrl =
          config.crmBaseUrl &&
          new URL('tarefas/nova?contacto=' + reservation.key, config.crmBaseUrl).href;
        const response = await send('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': `contact/${data.requestId}/${createHash('sha256').update(text).digest('hex')}`,
          },
          body: JSON.stringify(
            taskUrl
              ? {
                  ...email,
                  text: text + '\n\nCriar tarefa: ' + taskUrl,
                  html: contactEmailHtml(data, { taskUrl }),
                }
              : email,
          ),
          signal: AbortSignal.timeout(12_000),
        });
        if (!response.ok) throw new Error('Provider rejected send');
        const result = (await response.json()) as { id?: string };
        if (!result.id) throw new Error('Missing provider acknowledgement');
        await budget!.finish(reservation.key, reservation.token, true, {
          name: data.name,
          subject: data.subject,
          ...(taskUrl && {
            draft: {
              name: data.name,
              subject: data.subject,
              email: data.email,
              message: data.message,
              page: data.page,
            },
          }),
        });
        cache.clearPrefix('notifications:');
        cache.clearPrefix('dashboard:');
        res.status(202).json({ ok: true });
      } catch {
        try {
          await budget!.finish(reservation.key, reservation.token, false);
        } catch {
          /* Fail closed on the next reservation. */
        }
        // Never log provider errors, request bodies, customer addresses or credentials.
        res.status(502).json({
          error: 'Não foi possível confirmar o envio. Tente novamente dentro de alguns instantes.',
        });
      }
    }),
  );
  return router;
}
