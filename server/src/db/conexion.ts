import pg from 'pg';
import { config } from '../config.ts';

// Una fecha sin hora se entrega como texto AAAA-MM-DD, sin convertirla a otra zona horaria.
pg.types.setTypeParser(pg.types.builtins.DATE, (valor) => valor);

export function conectar(url = config.baseDeDatos): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 15_000 });
  // Neon cierra las conexiones inactivas: el pool abre otra cuando haga falta.
  pool.on('error', (error) => console.error('Conexión a la base de datos cerrada:', error.message));
  return pool;
}

/** Ejecuta todo o nada: si algo falla, la base de datos queda como estaba. */
export async function transaccion<T>(pool: pg.Pool, accion: (cliente: pg.PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query('begin');
    const resultado = await accion(cliente);
    await cliente.query('commit');
    return resultado;
  } catch (error) {
    await cliente.query('rollback').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}
