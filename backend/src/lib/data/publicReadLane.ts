// A burst of public requests on one warm worker should not open the entire
// shared Prisma pool. Queue only database work, never transfers or CRM traffic.
// This bounds demand per worker, not across deployments.
export function createPublicReadLane() {
  let tail = Promise.resolve();
  let pending = 0;
  return async function run<T>(read: () => Promise<T>): Promise<T> {
    if (pending >= 32) throw new Error('Public read queue full');
    pending++;
    const queued = Date.now();
    const result = tail.then(() => {
      if (Date.now() - queued > 6000) throw new Error('Public read queue expired');
      return read();
    });
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    try {
      return await result;
    } finally {
      pending--;
    }
  };
}

const run = createPublicReadLane();
export function publicCatalogRead<T>(read: () => Promise<T>): Promise<T> {
  return process.env.VERCEL === '1' ? run(read) : read();
}
