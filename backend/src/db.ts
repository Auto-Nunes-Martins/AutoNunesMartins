import { PrismaClient } from '@prisma/client';
import { getEnv } from './env.js';
import { logger } from './logger.js';
import { v2TransactionUrl, vercelDatabaseOptions } from './lib/data/vercelDatabase.js';

const env = getEnv();
const transactionUrl = v2TransactionUrl(env.DATABASE_URL, process.env);
const runtimeUrl = transactionUrl ?? env.DATABASE_URL;
const options = vercelDatabaseOptions(runtimeUrl, process.env.VERCEL);

export const prisma = new PrismaClient({
  // The defaults helper returns {} if the URL already sets its idle timeout.
  ...(transactionUrl ? { datasourceUrl: transactionUrl } : {}),
  ...options,
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

if (transactionUrl) logger.info('V2 Prisma configured for transaction pooling (limit 1)');
