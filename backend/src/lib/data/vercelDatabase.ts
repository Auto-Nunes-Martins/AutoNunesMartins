// Deliberately narrow override for the V2 alias only. Never write back to
// process.env. Prisma CLI, DIRECT_URL, Fly and preview deployments stay as-is.
export function v2TransactionUrl(raw: string, env: NodeJS.ProcessEnv): string | undefined {
  if (
    env.VERCEL !== '1' ||
    env.VERCEL_ENV !== 'production' ||
    (env.VERCEL_TARGET_ENV && env.VERCEL_TARGET_ENV !== 'production') ||
    env.VERCEL_PROJECT_NAME !== 'autonunesmartins-dev' ||
    env.VERCEL_PROJECT_PRODUCTION_URL !== 'autonunesmartins-dev.vercel.app' ||
    env.VERCEL_GIT_COMMIT_REF !== 'V2'
  ) return;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return;
  }
  // Accept only the legacy shared session pooler profile. An operator's
  // explicit mode, new port, limits, or a different provider take precedence.
  if (
    !/^postgres(ql)?:$/i.test(url.protocol) ||
    !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) ||
    url.port !== '5432' ||
    url.pathname !== '/postgres' ||
    !url.username ||
    !url.password ||
    url.hash ||
    url.searchParams.has('pgbouncer') ||
    url.searchParams.has('host') ||
    url.searchParams.has('port') ||
    url.searchParams.getAll('connection_limit').length !== 1
  ) return;
  // Do not reserialize the password or opaque SSL/query options.
  const split = raw.indexOf('?');
  const endpoint = raw.slice(0, split);
  const fields = raw.slice(split + 1).split('&');
  const limit = fields.indexOf('connection_limit=4');
  if (limit === -1 || !endpoint.endsWith(':5432/postgres')) return;
  fields[limit] = 'connection_limit=1';
  fields.push('pgbouncer=true');
  return endpoint.replace(/:5432\/postgres$/, ':6543/postgres') + '?' + fields.join('&');
}

// Each Vercel worker has its own Prisma pool, including workers from a previous
// deployment. Do not retain a CPU-sized pool per worker between short bursts.
export function vercelDatabaseOptions(
  databaseUrl: string,
  vercel: string | undefined,
): { datasourceUrl?: string } {
  if (vercel !== '1' || !/^postgres(ql)?:\/\//i.test(databaseUrl)) return {};
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    // Let Prisma handle validation. A URL conversion error could expose credentials.
    return {};
  }
  // Respect explicit operator settings, including a stricter one-connection limit.
  const defaults = new URLSearchParams();
  if (!url.searchParams.has('connection_limit')) defaults.set('connection_limit', '2');
  if (!url.searchParams.has('max_idle_connection_lifetime')) {
    defaults.set('max_idle_connection_lifetime', '20');
  }
  if (!defaults.size) return {};
  // Keep the original credentials, SSL, pooler and schema options byte-for-byte.
  const [base = '', ...fragment] = databaseUrl.split('#');
  const separator = base.includes('?') ? '&' : '?';
  return { datasourceUrl: [base + separator + defaults, ...fragment].join('#') };
}
