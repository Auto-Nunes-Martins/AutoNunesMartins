import { readPolicy } from './middleware/roleAccess.js';
import { asyncHandler } from './middleware/asyncHandler.js';
import { createContactBudgetStore } from './lib/server/contactBudget.js';
import reviewsRouter, { publicReviewsRouter } from './routes/website/reviews.js';
import { contactBudgetDatabase } from './lib/server/contactBudgetDatabase.js';
import { buyerAddress, recordWebOpportunity } from './lib/server/opportunityIntake.js';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { createPublicContactRouter } from './routes/public/publicContact.js';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { getEnv } from './env.js';
import { logger } from './logger.js';
import { clerkMiddleware, requireUser, type AuthedRequest } from './middleware/clerk.js';
import clerkWebhookRouter from './routes/webhooks/clerk.js';
import vehiclesRouter from './routes/inventory/vehicles.js';
import publicVehiclesRouter from './routes/public/publicVehicles.js';
import homepageHighlightsRouter from './routes/website/homepageHighlights.js';
import vehicleCampaignsRouter from './routes/inventory/vehicleCampaigns.js';
import vehicleWebPublicationRouter from './routes/inventory/vehicleWebPublication.js';
import vehicleFacebookRouter from './routes/inventory/vehicleFacebook.js';
import vehicleStatsRouter from './routes/inventory/vehicleStats.js';
import vehicleExpensesRouter from './routes/inventory/vehicleExpenses.js';
import vehiclePhotosRouter from './routes/inventory/vehiclePhotos.js';
import customersRouter from './routes/customers.js';
import salesRouter from './routes/sales.js';
import tasksRouter from './routes/tasks/tasks.js';
import taskStatsRouter from './routes/tasks/taskStats.js';
import teamRouter from './routes/team.js';
import usersRouter from './routes/users.js';
import dashboardRouter from './routes/dashboard/dashboard.js';
import dashboardTasksRouter from './routes/dashboard/dashboardTasks.js';
import featuredVehicleRouter from './routes/website/featuredVehicle.js';
import operationalExpensesRouter from './routes/operationalExpenses.js';
import settingsRouter from './routes/settings.js';
import notificationsRouter from './routes/notifications.js';
import activityRouter from './routes/activity.js';
import searchRouter from './routes/search.js';
import { contactErrorHandler, errorHandler } from './middleware/errorHandler.js';
import { prisma } from './db.js';
import { createOpportunityRouter } from './routes/opportunities.js';
import { createOpportunityWebhook } from './routes/webhooks/opportunityEmail.js';

const env = getEnv();
const opportunityMail = {
  inbox: env.OPPORTUNITY_RESEND_INBOX_ID ? {
    id: env.OPPORTUNITY_RESEND_INBOX_ID,
    address: buyerAddress(env.OPPORTUNITY_RESEND_INBOX_ADDRESS!),
    key: env.OPPORTUNITY_RESEND_INBOX_KEY!,
  } : undefined,
  enabled: env.OPPORTUNITY_EMAIL_ENABLED === 'true',
  sendKey: env.RESEND_API_KEY,
  from: env.CONTACT_FROM_EMAIL,
  standMailbox: env.CONTACT_TO_EMAIL,
  inboundDomain: env.OPPORTUNITY_REPLY_DOMAIN,
  receivingKey: env.OPPORTUNITY_RESEND_RECEIVING_KEY,
  replySecret: env.OPPORTUNITY_REPLY_SECRET,
  webhookSecret: env.OPPORTUNITY_RESEND_WEBHOOK_SECRET,
};
export const app = express();

app.use(helmet());
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
  });
});
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});
// No request logger on this route: contact payloads and relay headers remain private.
app.use(
  '/api/public/contact',
  express.json({ limit: '16kb' }),
  createPublicContactRouter(
    {
      enabled: env.CONTACT_ENABLED === 'true',
      crmBaseUrl: new URL(
        (process.env.CRM_BASE_PATH || '').replace(/\/$/, '') + '/',
        process.env.CRM_ORIGIN || env.FRONTEND_ORIGIN,
      ).href,
      apiKey: env.RESEND_API_KEY,
      from: env.CONTACT_FROM_EMAIL,
      to: env.CONTACT_TO_EMAIL,
      relaySecret: env.CONTACT_RELAY_SECRET,
    },
    fetch,
    createContactBudgetStore(contactBudgetDatabase(prisma), env.CONTACT_RELAY_SECRET ?? '', {
      daily: env.CONTACT_DAILY_LIMIT,
      monthly: env.CONTACT_MONTHLY_LIMIT,
    }, recordWebOpportunity, Boolean(opportunityMail.inbox)),
  ),
);
app.use('/api/public/contact', contactErrorHandler);
app.use('/webhooks/opportunities/resend', createOpportunityWebhook(prisma, opportunityMail));
app.use('/webhooks/opportunities/resend', contactErrorHandler);
app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }));
app.use(pinoHttp({ logger }));
app.use(
  '/webhooks/clerk',
  express.raw({ type: 'application/json' }),
  (req, _res, next) => {
    (req as Request & { rawBody?: Buffer }).rawBody = req.body as Buffer;
    next();
  },
  clerkWebhookRouter,
);
const jsonBody = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/api\/opportunities\/[^/]+\/email\/?$/.test(req.path)) return next();
  if (req.method === 'POST' && (/^\/api\/vehicles\/[^/]+\/photos\/?$/.test(req.path) || /^\/api\/sales(?:\/files\/sale\/[^/]+)?\/?$/.test(req.path))) next();
  else jsonBody(req, res, next);
});
// Public read-only projection bypasses authenticated CRM auto-provisioning.
app.use('/api/public/vehicles', publicVehiclesRouter);
app.use('/api/public/reviews', publicReviewsRouter);
app.use(clerkMiddleware);
app.get('/api/me', requireUser, asyncHandler(async (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  res.json({ user, access: user.role === 'ADMIN' ? { createVehicle: true, editCatalog: true, socialPublishing: true, dashboard: 'full' } : (await readPolicy(user.role)).access });
}));

// Stats router is mounted first so its /stats route resolves before
// vehiclesRouter would treat "stats" as an :id path param.
app.use('/api/vehicles', vehicleStatsRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/vehicles', vehicleWebPublicationRouter);
app.use('/api/vehicles', vehicleFacebookRouter);
app.use('/api/vehicles/:vehicleId/photos', vehiclePhotosRouter);
app.use('/api/vehicle-expenses', vehicleExpensesRouter);
app.use('/api/customers', customersRouter);
app.use('/api/sales', salesRouter);
app.use('/api/opportunities', createOpportunityRouter(opportunityMail));
// Stats first so /stats resolves before tasks router's /:id route.
app.use('/api/tasks', taskStatsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/team', teamRouter);
app.use('/api/users', usersRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/dashboard', dashboardTasksRouter);
app.use('/api/dashboard', featuredVehicleRouter);
app.use('/api/operational-expenses', operationalExpensesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/homepage-highlights', homepageHighlightsRouter);
app.use('/api/vehicle-campaigns', vehicleCampaignsRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/notifications', (req, res, next) => {
  if (req.method === 'GET') res.locals.opportunityInbox = opportunityMail.inbox;
  next();
}, notificationsRouter);
app.use('/api/activity', activityRouter);
app.use('/api/search', searchRouter);

app.use(errorHandler);
