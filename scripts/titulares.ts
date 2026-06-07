// Punto de entrada: npm run titulares
// Para un día pasado: npm run titulares -- 2026-05-25
import { fileURLToPath } from 'node:url';
import { FUENTES, leerFeeds } from '../server/src/noticias/feeds.ts';
import { diaChile, finDelDia } from '../server/src/noticias/fechas.ts';
import { leerArchivos } from '../server/src/noticias/historico.ts';
import { AJUSTES } from '../server/src/noticias/palabras.ts';
import { procesar } from './proceso.ts';

const ARCHIVO = fileURLToPath(new URL('./data/titulares.xlsx', import.meta.url));

async function main() {
  const dia = process.argv[2];
  const hoy = diaChile(new Date());
  if (dia && dia >= hoy) throw new Error('La fecha debe ser anterior a hoy. Para hoy, no escribas fecha.');
  const ahora = dia ? finDelDia(dia) : new Date();
  console.log(dia ? `Buscando noticias del ${dia} en los archivos de 5 medios...` : `Leyendo ${FUENTES.length} feeds...`);
  const feeds = dia ? await leerArchivos(ahora, AJUSTES.horas) : await leerFeeds();
  for (const { fuente, notas, error } of feeds) {
    console.log(error ? `  ✗ ${fuente.medio}: ${error} (${fuente.url})` : `  ✓ ${fuente.medio}: ${notas.length} notas`);
  }
  const notas = feeds.flatMap((f) => f.notas);
  if (!notas.length) throw new Error('Ninguna fuente respondió. No modifiqué el Excel.');

  const r = await procesar(notas, ahora, ARCHIVO);

  console.log('\nMedio: notas recientes / notas usadas');
  for (const medio of new Set(feeds.map((f) => f.fuente.medio))) {
    const contar = (lista: typeof notas) => lista.filter((n) => n.medio === medio).length;
    console.log(`  ${medio}: ${contar(r.recientes)} / ${contar(r.usadas)}`);
  }
  console.log('\nPalabras más repetidas entre medios:');
  console.log('  ' + r.palabras.slice(0, 15).map((p) => `${p.palabra} (${p.medios.length})`).join(', '));

  console.log(`\nTop 5 del ${r.hoy}:`);
  r.top.forEach((g, i) => {
    console.log(`  ${i + 1}. ${g.notas[0]!.titulo}${g.repetido ? ' [repetida de ayer]' : ''}`);
    console.log(`     ${g.medios.length} medio(s), ${g.notas.length} nota(s): ${g.medios.join(', ')}`);
  });
  if (r.top.length < 5) console.log(`  Solo encontré ${r.top.length} hechos.`);
  if (r.perdidas) console.log(`\nAviso: ${r.perdidas} fila(s) de ese día con anotaciones tuyas ya no aparecen y se quitaron.`);
  console.log(`\nGuardado en ${ARCHIVO}`);
}

main().catch((error) => {
  console.error(`\nError: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
