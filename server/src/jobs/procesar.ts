// El proceso de un día: elegir las noticias, resumirlas, buscar imágenes y guardar.
import type pg from 'pg';
import { type Noticia, guardarDia, hechosDeAyer, iniciarEjecucion, terminarEjecucion } from '../db/guardar.ts';
import { type Buscador, type Candidato, type Imagen, primeraImagen } from '../imagenes/buscar.ts';
import type { Modelo } from '../llm/modelo.ts';
import { type Analisis, analizar } from '../llm/resumir.ts';
import { analizarSinModelo } from '../llm/sin-modelo.ts';
import type { Nota, ResultadoFeed } from '../noticias/feeds.ts';
import { recientesSinRepetir } from '../noticias/feeds.ts';
import { diaChile } from '../noticias/fechas.ts';
import { AJUSTES } from '../noticias/palabras.ts';
import { type Grupo, agrupar, elegirTop, esRepetido, filtrar, nombra } from '../noticias/seleccion.ts';

export interface Dependencias {
  pool: pg.Pool;
  modelo: Modelo | null;
  buscar: Buscador;
  avisar?: (mensaje: string) => void;
}

/** Primero una nota con su título original; los reconstruidos desde el enlace quedan al final. */
const ordenarNotas = (grupo: Grupo) =>
  [...grupo.notas].sort((a, b) => Number(!!a.tituloReconstruido) - Number(!!b.tituloReconstruido));

/**
 * Personas y lugares para buscar la foto, solo si están en el título principal o en otros dos titulares.
 * Así no se ilustra una noticia con alguien que apenas se menciona.
 */
export function candidatosDeImagen(a: Analisis, notas: Nota[]): Candidato[] {
  const destacado = (nombre: string) =>
    nombra(a.titulo, nombre) || notas.filter((n) => nombra(n.titulo, nombre)).length >= 2;
  return [
    ...a.personas.filter((p) => destacado(p) || destacado(p.split(' ').at(-1)!)).map((nombre): Candidato => ({ nombre, tipo: 'persona' })),
    ...a.lugares.filter(destacado).map((nombre): Candidato => ({ nombre, tipo: 'lugar' })),
  ];
}

export async function procesarDia(feeds: ResultadoFeed[], ahora: Date, { pool, modelo, buscar, avisar = console.log }: Dependencias) {
  const dia = diaChile(ahora);
  const ejecucion = await iniciarEjecucion(pool, dia, modelo?.nombre ?? 'ninguno');
  const avisos: string[] = [];
  const anotar = (mensaje: string) => {
    avisos.push(mensaje);
    avisar(`  Aviso: ${mensaje}`);
  };
  try {
    for (const f of feeds) if (f.error) anotar(`${f.fuente.medio}: ${f.error}`);
    const recientes = recientesSinRepetir(feeds.flatMap((f) => f.notas), ahora, AJUSTES.horas);
    const usadas = recientes.filter((n) => filtrar(n).usar);
    // Un título reconstruido desde el enlace se entiende mal: solo sirve si otro medio cuenta lo mismo.
    const grupos = agrupar(usadas).filter((g) => g.medios.length > 1 || g.notas.some((n) => !n.tituloReconstruido));
    const top = elegirTop(grupos);
    // Sin noticias no se guarda nada, para no borrar un día que ya estaba bien.
    if (!top.length) throw new Error('No encontré noticias internacionales. No cambié la base de datos.');

    const ayer = await hechosDeAyer(pool, dia);
    const noticias: Noticia[] = [];
    const fotosUsadas = new Set<string>();
    for (const grupo of top) {
      const notas = ordenarNotas(grupo);
      let analisis: Analisis | null = null;
      // Con un solo titular, sin descripción, el modelo tendría que inventar.
      if (modelo && (notas.length > 1 || notas[0]!.descripcion)) {
        try {
          analisis = await analizar(modelo, notas);
        } catch (error) {
          anotar(`sin resumen del modelo para "${notas[0]!.titulo}": ${error instanceof Error ? error.message : error}`);
        }
      }
      analisis ??= analizarSinModelo(notas, grupo.palabras);
      let imagen: Imagen | null = null;
      try {
        imagen = await primeraImagen(candidatosDeImagen(analisis, notas), fotosUsadas, buscar);
      } catch (error) {
        anotar(`sin foto para "${notas[0]!.titulo}": ${error instanceof Error ? error.message : error}`);
      }
      const continua = ayer.find((h) => esRepetido(grupo, [h.notas]) && !noticias.some((n) => n.eventoId === h.eventoId));
      noticias.push({
        eventoId: continua?.eventoId ?? null,
        titulo: analisis.titulo,
        resumen: analisis.resumen || null,
        tema: analisis.tema,
        paises: analisis.paises,
        palabras: analisis.palabras.length ? analisis.palabras : grupo.palabras.slice(0, 4),
        imagen,
        medios: grupo.medios,
        notas,
      });
      avisar(`  ${noticias.length}. ${noticias.at(-1)!.titulo} (${grupo.medios.length} medios)`);
    }
    await guardarDia(pool, dia, noticias);
    await terminarEjecucion(pool, ejecucion, { estado: avisos.length ? 'con avisos' : 'completo', avisos, titulares: recientes.length, usados: usadas.length });
    return { dia, noticias, avisos };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    await terminarEjecucion(pool, ejecucion, { estado: 'fallido', avisos: [...avisos, mensaje] }).catch(() => {});
    throw error;
  }
}
