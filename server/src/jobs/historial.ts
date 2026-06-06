// npm run history -- 2026-05-25 [2026-05-31]: procesa uno o varios días pasados.
import { conectar } from '../db/conexion.ts';
import { migrar } from '../db/migrar.ts';
import { buscarImagen } from '../imagenes/buscar.ts';
import { modeloConfigurado } from '../llm/modelo.ts';
import { diaChile, finDelDia, sumarDias } from '../noticias/fechas.ts';
import { leerArchivos } from '../noticias/historico.ts';
import { AJUSTES } from '../noticias/palabras.ts';
import { procesarDia } from './procesar.ts';

const [desde, hasta = desde] = process.argv.slice(2).filter((a) => a !== '--neon');
if (!desde || !hasta || desde > hasta || hasta >= diaChile(new Date())) {
  console.error('Uso: npm run history -- 2026-05-25 [2026-05-31]. Las fechas deben ser anteriores a hoy.');
  process.exit(1);
}
finDelDia(desde);
finDelDia(hasta);

const pool = conectar();
try {
  await migrar(pool);
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    console.log(`\n${dia}`);
    try {
      const ahora = finDelDia(dia);
      await procesarDia(await leerArchivos(ahora, AJUSTES.horas), ahora, { pool, modelo: modeloConfigurado(), buscar: buscarImagen });
    } catch (error) {
      console.error(`  Error en ${dia}: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1; // los demás días siguen
    }
  }
} finally {
  await pool.end();
}
