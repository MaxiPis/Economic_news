// Applies, in order, the missing files in migrations/. It can be run many times.
import { readFileSync, readdirSync } from 'node:fs';
import type pg from 'pg';
import { connect, transaction } from './connection.ts';

const FOLDER = new URL('./migrations/', import.meta.url);

export async function migrar(pool: pg.Pool): Promise<string[]> {
  return transaction(pool, async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext('migrations'))"); // one run at a time
    await client.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())');
    const { rows } = await client.query<{ name: string }>('select name from migrations');
    const applied = new Set(rows.map((r) => r.name));
    const pending = readdirSync(FOLDER).filter((n) => n.endsWith('.sql') && !applied.has(n)).sort();
    for (const name of pending) {
      await client.query(readFileSync(new URL(name, FOLDER), 'utf8'));
      await client.query('insert into migrations (name) values ($1)', [name]);
    }
    return pending;
  });
}

if (import.meta.main) {
  const pool = connect();
  try {
    const added = await migrar(pool);
    console.log(added.length ? `Migrations applied: ${added.join(', ')}` : 'The database was already up to date.');
  } finally {
    await pool.end();
  }
}
