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
