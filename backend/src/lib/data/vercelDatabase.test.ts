import { describe, expect, it } from 'vitest';
import { vercelDatabaseOptions } from './vercelDatabase.js';

describe('Vercel Prisma pool', () => {
  const url =
    'postgresql://test:p%40ss%2Fword@db.invalid:6543/test?sslmode=require&pgbouncer=true&schema=crm';
  it('only supplies bounded defaults to a Vercel PostgreSQL runtime', () => {
    expect(vercelDatabaseOptions(url, '1')).toEqual({
      datasourceUrl: url + '&connection_limit=2&max_idle_connection_lifetime=20',
    });
    expect(vercelDatabaseOptions('postgres://db.invalid/crm', '1')).toEqual({
      datasourceUrl: 'postgres://db.invalid/crm?connection_limit=2&max_idle_connection_lifetime=20',
    });
    expect(vercelDatabaseOptions(url, undefined)).toEqual({});
    expect(vercelDatabaseOptions(url, '0')).toEqual({});
    expect(vercelDatabaseOptions('prisma://db.invalid/test', '1')).toEqual({});
    expect(vercelDatabaseOptions('postgres://[invalid', '1')).toEqual({});
  });

  it('retains explicit settings without duplicating query parameters', () => {
    const limited = url + '&connection_limit=1';
    expect(vercelDatabaseOptions(limited, '1')).toEqual({
      datasourceUrl: limited + '&max_idle_connection_lifetime=20',
    });
    expect(vercelDatabaseOptions(limited + '&max_idle_connection_lifetime=5', '1')).toEqual({});
    const idle = url + '&max_idle_connection_lifetime=10';
    expect(vercelDatabaseOptions(idle, '1')).toEqual({
      datasourceUrl: idle + '&connection_limit=2',
    });
  });
});
