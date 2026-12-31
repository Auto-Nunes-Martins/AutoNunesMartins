import { describe, expect, it } from 'vitest';
import { v2TransactionUrl, vercelDatabaseOptions } from './vercelDatabase.js';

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

describe('V2 transaction pooling at runtime only', () => {
  const target = {
    VERCEL: '1',
    VERCEL_ENV: 'production',
    VERCEL_TARGET_ENV: 'production',
    VERCEL_PROJECT_NAME: 'autonunesmartins-dev',
    VERCEL_PROJECT_PRODUCTION_URL: 'autonunesmartins-dev.vercel.app',
    VERCEL_GIT_COMMIT_REF: 'V2',
  };
  const host = 'aws-0-test-region-1.pooler.supabase.com';
  const base = 'postgresql://test:p%40ss%2Fword%23x@' + host;
  const legacy = base + ':5432/postgres?connection_limit=4';

  it('only changes the port, pool mode and client limit, preserving raw options', () => {
    const input = legacy + '&sslmode=require&sslcert=a%2Fb%20c&schema=public';
    const expected = base + ':6543/postgres?connection_limit=1&sslmode=require&sslcert=a%2Fb%20c&schema=public&pgbouncer=true';
    const env = Object.freeze({ ...target, DIRECT_URL: 'untouched', DATABASE_URL: input });
    const output = v2TransactionUrl(input, env);
    expect(output).toBe(expected);
    expect(vercelDatabaseOptions(output!, '1')).toEqual({
      datasourceUrl: expected + '&max_idle_connection_lifetime=20',
    });
    expect(v2TransactionUrl(expected, env)).toBeUndefined();
    expect(env.DIRECT_URL).toBe('untouched');
    expect(env.DATABASE_URL).toBe(input);
    expect(v2TransactionUrl(base + ':5432/postgres?max_idle_connection_lifetime=5&connection_limit=4', target))
      .toBe(base + ':6543/postgres?max_idle_connection_lifetime=5&connection_limit=1&pgbouncer=true');
  });

  it.each([
    { VERCEL: undefined },
    { VERCEL_ENV: 'preview' },
    { VERCEL_TARGET_ENV: 'staging' },
    { VERCEL_PROJECT_NAME: 'another-project' },
    { VERCEL_PROJECT_PRODUCTION_URL: 'another.vercel.app' },
    { VERCEL_GIT_COMMIT_REF: 'main' },
    { VERCEL_GIT_COMMIT_REF: undefined },
  ])('does not apply outside the target (%j)', (other) => {
    expect(v2TransactionUrl(legacy, { ...target, ...other })).toBeUndefined();
    expect(v2TransactionUrl(legacy, {})).toBeUndefined();
  });

  it('leaves other modes, providers and future operator settings alone', () => {
    for (const input of [
      'not a URL',
      legacy.replace(host, 'db.invalid'),
      legacy.replace(host, host + '.invalid'),
      legacy.replace('5432', '6543'),
      legacy.replace('/postgres?', '/other?'),
      legacy.replace('limit=4', 'limit=1'),
      legacy.replace('limit=4', 'limit=40'),
      legacy.replace('connection_limit=4', 'sslmode=require'),
      legacy + '&connection_limit=4',
      legacy + '&pgbouncer=false',
      legacy + '&pgbouncer=true',
      legacy + '&host=other',
    ]) expect(v2TransactionUrl(input, target)).toBeUndefined();
  });
});
