import { Router } from 'express';
import { z } from 'zod';
import { clerkClient } from '../middleware/clerk.js';
import type { AuthedRequest } from '../middleware/clerk.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { prisma } from '../db.js';
import { deactivateLocalUser, syncLocalUser } from '../lib/server/userLifecycle.js';

const router = Router();
const email = z.string().trim().email().max(254).toLowerCase();
const invite = z.object({ email, delivery: z.enum(['email', 'link']) }).strict();
const account = z.object({ email, name: z.string().trim().min(1).max(120) }).strict();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get(
  '/invitations',
  asyncHandler(async (req, res) => {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .safeParse(req.query.page ?? 1);
    if (!page.success) {
      res.sendStatus(400);
      return;
    }
    const { data, totalCount } = await clerkClient.invitations.getInvitationList({
      status: 'pending',
      limit: 20,
      offset: (page.data - 1) * 20,
    });
    res.json({
      items: data.map((i) => ({ id: i.id, email: i.emailAddress, createdAt: i.createdAt })),
      total: totalCount,
    });
  }),
);
router.post(
  '/invitations',
  asyncHandler(async (req, res) => {
    const input = invite.safeParse(req.body);
    if (!input.success) {
      res.sendStatus(400);
      return;
    }
    const notification = input.data.delivery === 'email';
    const result = await clerkClient.invitations.createInvitation({
      emailAddress: input.data.email,
      notify: notification,
      expiresInDays: 7,
    });
    if (!notification && !result.url) {
      res
        .status(502)
        .json({ error: 'Convite criado sem ligação disponível. Consulte os pendentes.' });
      return;
    }
    res.status(201).json({ link: notification ? null : result.url });
  }),
);
router.post(
  '/invitations/:id/revoke',
  asyncHandler(async (req, res) => {
    await clerkClient.invitations.revokeInvitation(String(req.params.id));
    res.sendStatus(204);
  }),
);
router.post(
  '/members',
  asyncHandler(async (req, res) => {
    const input = account.safeParse(req.body);
    if (!input.success) {
      res.sendStatus(400);
      return;
    }
    const [firstName, ...rest] = input.data.name.split(/\s+/);
    const user = await clerkClient.users.createUser({
      emailAddress: [input.data.email],
      firstName,
      lastName: rest.join(' ') || undefined,
      skipPasswordRequirement: true,
    });
    await syncLocalUser(user.id, {
      email: input.data.email,
      name: input.data.name,
      imageUrl: null,
    });
    res.sendStatus(204);
  }),
);
router.post(
  '/members/:id/remove',
  asyncHandler(async (req: AuthedRequest, res) => {
    const confirmed = email.safeParse(req.body?.email);
    if (!confirmed.success || req.params.id === req.user!.id) {
      res.sendStatus(400);
      return;
    }
    // Serialize deletion against promotion and recheck the administrator before contacting Clerk.
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(29314,1)`;
        const actor = await tx.user.findUnique({ where: { id: req.user!.id } });
        if (actor?.role !== 'ADMIN' || actor.deactivatedAt) return null;
        const target = await tx.user.findUnique({ where: { id: String(req.params.id) } });
        if (!target || target.role !== 'MANAGER' || target.email.toLowerCase() !== confirmed.data)
          return null;
        try {
          await clerkClient.users.deleteUser(target.clerkId);
        } catch (err) {
          if ((err as { status?: number }).status !== 404) throw err;
        }
        await tx.user.update({
          where: { id: target.id },
          data: { deactivatedAt: target.deactivatedAt ?? new Date() },
        });
        return target.clerkId;
      },
      { timeout: 15000 },
    );
    if (!result) {
      res.status(409).json({ error: 'Confirme o email e o perfil atual da pessoa.' });
      return;
    }
    // Idempotent with Clerk's user.deleted webhook.
    await deactivateLocalUser(result);
    res.sendStatus(204);
  }),
);
router.use(
  (
    err: unknown,
    _req: import('express').Request,
    res: import('express').Response,
    next: import('express').NextFunction,
  ) => {
    const status = (err as { status?: number })?.status;
    if (!status) {
      next(err);
      return;
    }
    if (status === 422 || status === 409) {
      res
        .status(409)
        .json({
          error: 'Verifique os dados e se já existe uma conta ou um convite para este email.',
        });
      return;
    }
    res
      .status(status === 429 ? 429 : 502)
      .json({
        error:
          status === 429
            ? 'Demasiados pedidos. Tente mais tarde.'
            : 'Não foi possível confirmar a operação no Clerk. Consulte a equipa e os convites antes de repetir.',
      });
  },
);
export default router;
