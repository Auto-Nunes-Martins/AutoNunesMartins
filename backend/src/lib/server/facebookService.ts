import type { Prisma } from '@prisma/client';
import { prisma } from '../../db.js';
import { logger } from '../../logger.js';
import { facebookQueue, type FacebookConnection } from './facebookQueue.js';
import { facebookConfig, graphPublisher } from './facebookPublisher.js';

const connection = (
  client: Pick<Prisma.TransactionClient, '$queryRawUnsafe'>,
): FacebookConnection => ({
  query: (sql, values = []) => client.$queryRawUnsafe(sql, ...values),
});
export const facebookJobs = facebookQueue({
  ...connection(prisma),
  transaction: (work) => prisma.$transaction((tx) => work(connection(tx))),
});
let active: Promise<void> | undefined;
let stopping = false;
export function wakeFacebookWorker() {
  const config = facebookConfig();
  if (!config || active || stopping) return;
  const publisher = graphPublisher(config);
  active = (async () => {
    // A single sequential consumer per process bounds downloads and JPEG decoding.
    for (let count = 0; count < 20 && !stopping; count++) {
      if (!(await facebookJobs.runOne(config.id, publisher))) break;
    }
  })()
    .catch(() => logger.error('Facebook publication queue unavailable'))
    .finally(() => {
      active = undefined;
    });
}
export function startFacebookWorker() {
  if (!facebookConfig()) return async () => {};
  const timer = setInterval(wakeFacebookWorker, 15_000);
  timer.unref();
  wakeFacebookWorker();
  return async () => {
    stopping = true;
    clearInterval(timer);
    await active;
  };
}
