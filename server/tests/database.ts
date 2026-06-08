// Test database: each test file uses its own schema and drops it at the end.
import { randomUUID } from 'node:crypto';
import { connect } from '../src/db/connection.ts';
import { migrar } from '../src/db/migrate.ts';
import { LOCAL } from '../src/config.ts';

export async function testDatabase() {
  // Never uses DATABASE_URL, which could point to the published data.
  const url = process.env.TEST_DATABASE_URL || LOCAL;
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  const admin = connect(url);
  await admin.query(`create schema ${schema}`);
  const withSchema = new URL(url);
  withSchema.searchParams.set('options', `-c search_path=${schema}`);
  const pool = connect(withSchema.href);
  await migrar(pool);
  return {
    pool,
    async close() {
      await pool.end();
      await admin.query(`drop schema ${schema} cascade`);
      await admin.end();
    },
  };
}
