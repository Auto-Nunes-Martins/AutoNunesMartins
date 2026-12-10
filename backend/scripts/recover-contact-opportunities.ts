import { PrismaClient } from '@prisma/client';
import { recoverContactOpportunities } from '../src/lib/server/recoverContactOpportunities.js';

const url = process.env.OPPORTUNITY_RECOVERY_DATABASE_URL;
const args = process.argv.slice(2);
if (!url || (args.length && (args.length !== 1 || args[0] !== '--apply'))) {
  throw new Error(
    'Provide OPPORTUNITY_RECOVERY_DATABASE_URL. Omit --apply for a read-only preview.',
  );
}
const prisma = new PrismaClient({ datasourceUrl: url, errorFormat: 'minimal' });
try {
  const stats = await recoverContactOpportunities(
    {
      transaction: (work) =>
        prisma.$transaction(
          (tx) => work({ query: (sql, values = []) => tx.$queryRawUnsafe(sql, ...values) }),
          { maxWait: 5000, timeout: 60000 },
        ),
    },
    args[0] === '--apply',
  );
  console.log(JSON.stringify({ mode: args.length ? 'apply' : 'preview', ...stats }));
} catch {
  // Prisma errors can contain private values. Keep diagnostics aggregated.
  console.error('Contact recovery failed. The transaction did not commit.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
