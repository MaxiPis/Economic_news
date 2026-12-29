// Base de datos de prueba: cada archivo de tests usa su propio esquema y lo borra al terminar.
import { randomUUID } from 'node:crypto';
import { conectar } from '../src/db/conexion.ts';
import { migrar } from '../src/db/migrar.ts';
import { LOCAL } from '../src/config.ts';

export async function baseDePrueba() {
  // Nunca usa DATABASE_URL, que podría apuntar a los datos publicados.
  const url = process.env.TEST_DATABASE_URL || LOCAL;
  const esquema = `prueba_${randomUUID().replaceAll('-', '')}`;
  const admin = conectar(url);
  await admin.query(`create schema ${esquema}`);
  const conEsquema = new URL(url);
  conEsquema.searchParams.set('options', `-c search_path=${esquema}`);
  const pool = conectar(conEsquema.href);
  await migrar(pool);
  return {
    pool,
    async cerrar() {
      await pool.end();
      await admin.query(`drop schema ${esquema} cascade`);
      await admin.end();
    },
  };
}
