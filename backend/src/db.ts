import { PrismaClient } from '@prisma/client';
import { getEnv } from './env.js';
import { vercelDatabaseOptions } from './lib/data/vercelDatabase.js';

const env = getEnv();
export const prisma = new PrismaClient({
  ...vercelDatabaseOptions(env.DATABASE_URL, process.env.VERCEL),
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
