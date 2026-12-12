import { requireCapability } from '../../middleware/roleAccess.js';
import { Router } from 'express';
import { z } from 'zod';
import { facebookSelectionSchema } from '@anm/types';
import { requireUser, type AuthedRequest } from '../../middleware/clerk.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { facebookConfig, graphPublisher } from '../../lib/server/facebookPublisher.js';
import { FacebookConflict } from '../../lib/server/facebookQueue.js';
import { facebookJobs, wakeFacebookWorker } from '../../lib/server/facebookService.js';
import { vehicleIdSchema } from '../../lib/domain/publicVehicle.js';

const router = Router();
const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('enqueue'), selection: facebookSelectionSchema }),
  z.object({ action: z.literal('cancel'), pageId: z.string() }),
  z.object({
    action: z.literal('reconcile'),
    pageId: z.string(),
    kind: z.enum(['arrival', 'gallery']),
  }),
  z.object({
    action: z.literal('retry'),
    pageId: z.string(),
    kind: z.enum(['arrival', 'gallery', 'link']),
  }),
]);
router
  .route('/:id/facebook')
  .all(requireUser, requireCapability('socialPublishing'), (req: AuthedRequest, res, next) => {
    if (!req.user) {
      res.sendStatus(403);
      return;
    }
    if (!vehicleIdSchema.safeParse(req.params.id).success) {
      res.sendStatus(400);
      return;
    }
    next();
  })
  .get(
    asyncHandler(async (req, res) => {
      const config = facebookConfig();
      if (!config) {
        res.json({ page: null, posts: [] });
        return;
      }
      res.json(
        await facebookJobs.history(String(req.params.id), { id: config.id, name: config.name }),
      );
    }),
  )
  .post(
    asyncHandler(async (req, res) => {
      const config = facebookConfig();
      if (!config) {
        res.status(409).json({ error: 'A Página de Facebook ainda não está configurada.' });
        return;
      }
      const parsed = command.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Reveja os posts e as descrições selecionados.' });
        return;
      }
      const value = parsed.data,
        id = String(req.params.id);
      if ((value.action === 'enqueue' ? value.selection.pageId : value.pageId) !== config.id) {
        res.status(409).json({ error: 'A Página de destino mudou. Atualize a pré-visualização.' });
        return;
      }
      try {
        if (value.action === 'enqueue') await facebookJobs.enqueue(id, value.selection);
        else if (value.action === 'cancel') await facebookJobs.cancel(id, config.id);
        else if (value.action === 'reconcile')
          await facebookJobs.reconcile(id, config.id, value.kind, graphPublisher(config));
        else await facebookJobs.retry(id, config.id, value.kind);
        const history = await facebookJobs.history(id, { id: config.id, name: config.name });
        wakeFacebookWorker();
        res.json(history);
      } catch (error) {
        if (!(error instanceof FacebookConflict)) throw error;
        res.status(409).json({ error: error.message });
      }
    }),
  );
export default router;
