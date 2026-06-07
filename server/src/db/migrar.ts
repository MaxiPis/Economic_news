// Aplica, en orden, los archivos de migraciones/ que falten. Se puede ejecutar muchas veces.
import { readFileSync, readdirSync } from 'node:fs';
import type pg from 'pg';
import { conectar, transaccion } from './conexion.ts';

const CARPETA = new URL('./migraciones/', import.meta.url);

export async function migrar(pool: pg.Pool): Promise<string[]> {
  return transaccion(pool, async (cliente) => {
    await cliente.query("select pg_advisory_xact_lock(hashtext('migraciones'))"); // de a una ejecución
    await cliente.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())');
    const { rows } = await cliente.query<{ name: string }>('select name from migrations');
    const hechas = new Set(rows.map((r) => r.name));
    const faltan = readdirSync(CARPETA).filter((n) => n.endsWith('.sql') && !hechas.has(n)).sort();
    for (const nombre of faltan) {
      await cliente.query(readFileSync(new URL(nombre, CARPETA), 'utf8'));
      await cliente.query('insert into migrations (name) values ($1)', [nombre]);
    }
    return faltan;
  });
}

if (import.meta.main) {
  const pool = conectar();
  try {
    const nuevas = await migrar(pool);
    console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(', ')}` : 'La base de datos ya estaba al día.');
  } finally {
    await pool.end();
  }
}
