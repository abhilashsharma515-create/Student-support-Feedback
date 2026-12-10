import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function resolveSslConfig(connectionString?: string, host?: string): PoolConfig['ssl'] {
  if (process.env['SQL_SSL'] === 'false') {
    return false;
  }
  if (process.env['SQL_SSL'] === 'true') {
    return { rejectUnauthorized: false };
  }
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (connectionString?.includes('sslmode=require') || (process.env['VERCEL'] === '1' && !isLocalHost)) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL'] || process.env['POSTGRES_URL'];
    const host = process.env['SQL_HOST'];
    const ssl = resolveSslConfig(connectionString, host);
    const isServerless = process.env['VERCEL'] === '1';

    const config: PoolConfig = connectionString
      ? {
          connectionString,
          ssl,
          max: isServerless ? 5 : 10,
          idleTimeoutMillis: isServerless ? 10000 : 30000,
          connectionTimeoutMillis: 15000,
        }
      : {
          host,
          port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined,
          user: process.env['SQL_USER'],
          password: process.env['SQL_PASSWORD'],
          database: process.env['SQL_DB_NAME'],
          ssl,
          max: isServerless ? 5 : 10,
          idleTimeoutMillis: isServerless ? 10000 : 30000,
          connectionTimeoutMillis: 15000,
        };

    global._postgresPool = new Pool(config);

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
