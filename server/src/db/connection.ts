import pg from 'pg';
import { config } from '../config.ts';

// A date without a time is returned as YYYY-MM-DD text, without converting it to another time zone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export function connect(url = config.databaseUrl): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 15_000 });
  // Neon closes idle connections: the pool opens another one when needed.
  pool.on('error', (error) => console.error('Database connection closed:', error.message));
  return pool;
}

/** All or nothing: if something fails, the database stays as it was. */
export async function transaction<T>(pool: pg.Pool, action: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await action(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
