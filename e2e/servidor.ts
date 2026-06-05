// Servidor para los tests de navegador: datos fijos en un esquema temporal de la base de datos local.
import { fileURLToPath } from 'node:url';
import { crearApp } from '../server/src/api/app.ts';
import { guardarDia, type Noticia } from '../server/src/db/guardar.ts';
import { baseDePrueba } from '../server/pruebas/base.ts';

const TITULOS = ['Acuerdo por Ormuz', 'Elecciones en Colombia', 'Ataque contra Kiev', 'Protestas en Bolivia', 'El dólar cae'];
const TEMAS = ['diplomacia', 'elecciones', 'conflicto', 'protestas', 'mercados'];

const noticias = (dia: string): Noticia[] =>
  TITULOS.map((titulo, i) => ({
    eventoId: null,
    titulo: `${titulo} (${dia})`,
    resumen: `Resumen de ${titulo}.`,
    tema: TEMAS[i]!,
    paises: [],
    palabras: [titulo.split(' ').at(-1)!, 'Economía'],
    imagen: null,
    medios: ['La Tercera', 'La Nación'],
    notas: ['La Tercera', 'La Nación'].map((medio, k) => ({
      medio, titulo: `${titulo} según ${medio}`, enlace: `https://ejemplo.cl/${dia}/${i}/${k}`, descripcion: '', fecha: new Date(`${dia}T12:00:00Z`),
    })),
  }));

const base = await baseDePrueba();
await guardarDia(base.pool, '2026-05-24', noticias('2026-05-24'));
await guardarDia(base.pool, '2026-05-25', noticias('2026-05-25'));
const servidor = crearApp(base.pool, fileURLToPath(new URL('../client/dist', import.meta.url))).listen(4173, '127.0.0.1');

for (const aviso of ['SIGTERM', 'SIGINT'] as const) {
  process.once(aviso, () => {
    servidor.close();
    servidor.closeAllConnections();
    void base.cerrar().then(() => process.exit(0));
  });
}
