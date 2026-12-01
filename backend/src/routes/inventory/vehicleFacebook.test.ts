import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
const jobs = vi.hoisted(() => ({
  history: vi.fn(),
  enqueue: vi.fn(),
  cancel: vi.fn(),
  retry: vi.fn(),
  reconcile: vi.fn(),
}));
const wake = vi.hoisted(() => vi.fn());
vi.mock('../../lib/server/facebookService.js', () => ({
  facebookJobs: jobs,
  wakeFacebookWorker: wake,
}));
vi.mock('../../middleware/clerk.js', () => ({
  requireUser: (req: Request & { user?: object }, _: Response, next: NextFunction) => {
    if (req.headers.authorization === 'fixture') req.user = { role: 'ADMIN' };
    next();
  },
}));
import router from './vehicleFacebook.js';
let server: Server, url: string;
const id = 'c000000000000000000000001';
const selection = {
  pageId: '123',
  requestId: '90dccd85-c6ab-4fb4-afa4-6a0e4ffb84ff',
  gallery: null,
};
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/vehicles', router);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  url =
    'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/vehicles/' + id + '/facebook';
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('FACEBOOK_ENABLED', 'false');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
function send(value: unknown) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'fixture' },
    body: JSON.stringify(value),
  });
}
it('requires admin and leaves the unconfigured integration idle', async () => {
  expect((await fetch(url)).status).toBe(403);
  expect(await (await fetch(url, { headers: { authorization: 'fixture' } })).json()).toEqual({
    page: null,
    posts: [],
  });
  expect((await send({ action: 'enqueue', selection })).status).toBe(409);
  expect(jobs.history).not.toHaveBeenCalled();
  expect(jobs.enqueue).not.toHaveBeenCalled();
  expect(wake).not.toHaveBeenCalled();
});
it('pins the confirmed Page, rejects empty selection and queues valid requests', async () => {
  for (const [key, value] of Object.entries({
    ENABLED: 'true',
    PAGE_ID: '123',
    PAGE_NAME: 'Página de teste',
    PAGE_TOKEN: 'fixture-only',
    GRAPH_VERSION: 'v23.0',
  }))
    vi.stubEnv('FACEBOOK_' + key, value);
  expect(
    (await send({ action: 'enqueue', selection: { ...selection, pageId: '321' } })).status,
  ).toBe(409);
  expect(
    (await send({ action: 'enqueue', selection: { ...selection, gallery: undefined } })).status,
  ).toBe(400);
  expect(jobs.enqueue).not.toHaveBeenCalled();
  jobs.history.mockResolvedValue({ page: { id: '123', name: 'Página de teste' }, posts: [] });
  const result = await send({ action: 'enqueue', selection });
  expect(result.status).toBe(200);
  expect(jobs.enqueue).toHaveBeenCalledWith(id, selection);
  expect(JSON.stringify(await result.json())).not.toContain('fixture-only');
  expect(wake).toHaveBeenCalledTimes(1);
  expect((await send({ action: 'cancel', pageId: '123' })).status).toBe(200);
  expect(jobs.cancel).toHaveBeenCalledWith(id, '123');
});
