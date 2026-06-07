// npm run daily: procesa las noticias de hoy.
import { conectar } from '../db/conexion.ts';
import { migrar } from '../db/migrar.ts';
import { buscarImagen } from '../imagenes/buscar.ts';
import { modeloConfigurado } from '../llm/modelo.ts';
import { leerFeeds } from '../noticias/feeds.ts';
import { procesarDia } from './procesar.ts';

const pool = conectar();
try {
  await migrar(pool);
  const { dia, noticias } = await procesarDia(await leerFeeds(), new Date(), { pool, modelo: modeloConfigurado(), buscar: buscarImagen });
  console.log(`Listo: ${noticias.length} noticias guardadas para el ${dia}.`);
} catch (error) {
  console.error('Error:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
