// Une los pasos: filtrar, agrupar, comparar con ayer y guardar. No usa internet, así se puede probar.
import type { Nota } from './feeds.ts';
import { recientesSinRepetir } from './feeds.ts';
import { AJUSTES } from './palabras.ts';
import { agrupar, elegirTop, esRepetido, filtrar, palabrasClave } from './seleccion.ts';
import type { Fila } from './excel.ts';
import { FECHA, PALABRAS, TITULARES, TOP, abrirLibro, enlace, guardarLibro, leerFilas, reemplazarDia, texto } from './excel.ts';

/** Fecha y hora de Chile, por ejemplo "2026-12-30 08:15". */
export const horaChile = (fecha: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }).format(fecha);

function diaAnterior(dia: string): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() - 1);
  return fecha.toISOString().slice(0, 10);
}

const filaANota = (fila: Fila): Nota => ({
  medio: texto(fila.Medio),
  titulo: texto(fila.Título),
  enlace: texto(fila.Enlace),
  fecha: new Date(0), // no se usa al comparar
  descripcion: texto(fila.Descripción),
});

export async function procesar(todas: Nota[], ahora: Date, archivo: string) {
  const hoy = horaChile(ahora).slice(0, 10);
  const libro = await abrirLibro(archivo);

  const recientes = recientesSinRepetir(todas, ahora, AJUSTES.horas);
  const revisadas = recientes.map((nota) => ({ nota, ...filtrar(nota) }));
  const usadas = revisadas.filter((r) => r.usar).map((r) => r.nota);
  const palabras = palabrasClave(usadas);
  const grupos = agrupar(usadas);
  const top = elegirTop(grupos);

  // Lo guardado antes: los grupos del Top 5 de un día, con sus notas.
  const titularesViejos = leerFilas(libro, TITULARES);
  const topViejo = leerFilas(libro, TOP);
  const notasDelGrupo = (dia: string, grupo: string) =>
    titularesViejos.filter((f) => texto(f[FECHA]) === dia && texto(f.Grupo) === grupo).map(filaANota);
  const ayer = diaAnterior(hoy);
  const gruposDeAyer = topViejo
    .filter((f) => texto(f[FECHA]) === ayer)
    .map((f) => notasDelGrupo(ayer, texto(f.Grupo)));

  const elegidos = top.map((grupo) => ({
    ...grupo,
    numero: grupos.indexOf(grupo) + 1,
    repetido: esRepetido(grupo, gruposDeAyer),
  }));

  const filasTitulares = revisadas.map(({ nota, usar, motivo }): Fila => ({
    [FECHA]: hoy,
    Medio: nota.medio,
    Título: nota.titulo,
    Enlace: enlace(nota.enlace),
    Publicada: horaChile(nota.fecha),
    Descripción: nota.descripcion,
    '¿Se usa?': usar ? 'Sí' : 'No',
    Motivo: motivo,
    Grupo: usar ? grupos.findIndex((g) => g.notas.includes(nota)) + 1 : null,
  }));
  const filasPalabras = palabras.map((p): Fila => ({
    [FECHA]: hoy,
    Palabra: p.palabra,
    'N° medios': p.medios.length,
    'N° notas': p.notas.length,
    Medios: p.medios.join(', '),
    Ejemplo: p.notas[0]!.titulo,
  }));
  const filasTop = elegidos.map((g, i): Fila => ({
    [FECHA]: hoy,
    Puesto: i + 1,
    Título: g.notas[0]!.titulo,
    Enlace: enlace(g.notas[0]!.enlace),
    'N° medios': g.medios.length,
    Medios: g.medios.join(', '),
    'N° notas': g.notas.length,
    'Palabras clave': g.palabras.join(', '),
    'Última nota': horaChile(g.ultima),
    'Repetida de ayer': g.repetido ? 'Sí' : 'No',
    Grupo: g.numero,
    'Titulares del grupo': g.notas.map((n) => `• ${n.medio}: ${n.titulo}`).join('\n'),
  }));

  const mismaColumna = (columna: string) => (nueva: Fila, viejas: Fila[]) =>
    viejas.find((v) => texto(v[columna]) === texto(nueva[columna]));

  // Un hecho del Top 5 "no cambió" si comparte al menos la mitad de las notas con el de antes.
  const mismoHecho = (nueva: Fila, viejas: Fila[]) => {
    const enlaces = grupos[Number(nueva.Grupo) - 1]!.notas.map((n) => n.enlace);
    return viejas.find((v) => {
      const antes = notasDelGrupo(hoy, texto(v.Grupo)).map((n) => n.enlace);
      const comunes = antes.filter((e) => enlaces.includes(e)).length;
      return comunes / new Set([...antes, ...enlaces]).size >= 0.5;
    });
  };

  const perdidas =
    reemplazarDia(libro, TITULARES, hoy, filasTitulares, mismaColumna('Enlace')) +
    reemplazarDia(libro, PALABRAS, hoy, filasPalabras, mismaColumna('Palabra')) +
    reemplazarDia(libro, TOP, hoy, filasTop, mismoHecho);
  await guardarLibro(libro, archivo);

  return { hoy, recientes, usadas, palabras, top: elegidos, perdidas };
}
