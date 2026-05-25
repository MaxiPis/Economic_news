// Lee y escribe el Excel sin perder otros días ni las columnas que agregues a mano.
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import ExcelJS from 'exceljs';

export type Celda = ExcelJS.CellValue;
export type Fila = Record<string, Celda>; // nombre de columna -> valor

export interface Hoja {
  nombre: string;
  columnas: Record<string, number>; // nombre -> ancho
}

export const FECHA = 'Fecha';
export const REVISION = '¿Buena elección?';

export const TITULARES: Hoja = {
  nombre: 'Titulares',
  columnas: { [FECHA]: 12, Medio: 18, Título: 70, Enlace: 40, Publicada: 17, Descripción: 70, '¿Se usa?': 10, Motivo: 45, Grupo: 9 },
};
export const PALABRAS: Hoja = {
  nombre: 'Palabras clave',
  columnas: { [FECHA]: 12, Palabra: 28, 'N° medios': 12, 'N° notas': 11, Medios: 50, Ejemplo: 80 },
};
export const TOP: Hoja = {
  nombre: 'Top 5',
  columnas: {
    [FECHA]: 12, Puesto: 9, Título: 70, Enlace: 40, 'N° medios': 12, Medios: 40, 'N° notas': 11, 'Palabras clave': 45,
    'Última nota': 17, 'Repetida de ayer': 18, Grupo: 9, 'Titulares del grupo': 80, [REVISION]: 18,
  },
};

/** Texto visible de una celda, sea simple, enlace o texto con formato. */
export function texto(valor: Celda | undefined): string {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor !== 'object') return String(valor);
  if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
  if ('text' in valor) return texto(valor.text as Celda);
  if ('result' in valor) return texto(valor.result as Celda);
  return '';
}

export const enlace = (url: string): Celda => ({ text: url, hyperlink: url });

/** Abre el Excel, o crea uno vacío si no existe. Si existe y no se puede leer, se detiene. */
export async function abrirLibro(archivo: string): Promise<ExcelJS.Workbook> {
  const libro = new ExcelJS.Workbook();
  if (!existsSync(archivo)) return libro;
  try {
    await libro.xlsx.readFile(archivo);
  } catch (error) {
    throw new Error(`No pude leer ${archivo}. No lo modifiqué. Revisa si está dañado o muévelo a otra carpeta. Detalle: ${error}`);
  }
  for (const hoja of [TITULARES, PALABRAS, TOP]) {
    const cabeceras = libro.getWorksheet(hoja.nombre) && leerCabeceras(libro, hoja);
    const falta = cabeceras && Object.keys(hoja.columnas).find((c) => !cabeceras.includes(c));
    if (falta) {
      throw new Error(`En ${archivo}, a la hoja "${hoja.nombre}" le falta la columna "${falta}". No modifiqué el archivo. Restaura ese nombre.`);
    }
  }
  return libro;
}

function leerCabeceras(libro: ExcelJS.Workbook, hoja: Hoja): string[] {
  const ws = libro.getWorksheet(hoja.nombre);
  if (!ws) return Object.keys(hoja.columnas);
  // Una columna tuya sin título recibe un nombre, para no perder sus datos.
  return Array.from({ length: ws.columnCount }, (_, i) => texto(ws.getRow(1).getCell(i + 1).value) || `Columna ${i + 1}`);
}

export function leerFilas(libro: ExcelJS.Workbook, hoja: Hoja): Fila[] {
  const cabeceras = leerCabeceras(libro, hoja);
  const filas: Fila[] = [];
  libro.getWorksheet(hoja.nombre)?.eachRow((fila, numero) => {
    if (numero > 1) filas.push(Object.fromEntries(cabeceras.map((c, i) => [c, fila.getCell(i + 1).value])));
  });
  return filas;
}

/**
 * Cambia las filas de un día y deja los demás días como están.
 * "buscarAnterior" dice qué fila vieja de hoy corresponde a una nueva: de ahí se copian tus
 * columnas manuales. Devuelve cuántas filas con datos tuyos ya no tienen lugar.
 */
export function reemplazarDia(
  libro: ExcelJS.Workbook,
  hoja: Hoja,
  hoy: string,
  nuevas: Fila[],
  buscarAnterior: (nueva: Fila, viejasDeHoy: Fila[]) => Fila | undefined,
): number {
  const cabeceras = leerCabeceras(libro, hoja);
  const manuales = cabeceras.filter((c) => !(c in hoja.columnas) || c === REVISION);
  const todas = leerFilas(libro, hoja);
  const otrosDias = todas.filter((f) => texto(f[FECHA]) !== hoy);
  const sinUsar = todas.filter((f) => texto(f[FECHA]) === hoy);

  const combinadas = nuevas.map((nueva) => {
    const vieja = buscarAnterior(nueva, sinUsar);
    if (!vieja) return nueva;
    sinUsar.splice(sinUsar.indexOf(vieja), 1);
    return { ...nueva, ...Object.fromEntries(manuales.map((c) => [c, vieja[c] ?? null])) };
  });
  escribirFilas(libro, hoja, cabeceras, [...otrosDias, ...combinadas]);
  return sinUsar.filter((f) => manuales.some((c) => texto(f[c]))).length;
}

function escribirFilas(libro: ExcelJS.Workbook, hoja: Hoja, cabeceras: string[], filas: Fila[]) {
  let ws = libro.getWorksheet(hoja.nombre);
  if (!ws) {
    ws = libro.addWorksheet(hoja.nombre);
    Object.values(hoja.columnas).forEach((ancho, i) => (ws!.getColumn(i + 1).width = ancho));
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.getRow(1).values = cabeceras;
  ws.getRow(1).eachCell((celda) => {
    celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    celda.alignment = { vertical: 'middle' };
  });

  filas.forEach((datos, i) => {
    const fila = ws!.getRow(i + 2);
    fila.hidden = false; // por si dejaste un filtro puesto
    cabeceras.forEach((c, j) => {
      const celda = fila.getCell(j + 1);
      celda.value = datos[c] ?? null;
      if (!(c in hoja.columnas)) return; // no se toca el formato de tus columnas
      celda.alignment = { vertical: 'top', wrapText: c !== 'Enlace' };
      if (c === 'Enlace') celda.font = { color: { argb: 'FF0563C1' }, underline: true };
    });
  });
  const sobrantes = ws.rowCount - (filas.length + 1);
  if (sobrantes > 0) ws.spliceRows(filas.length + 2, sobrantes);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: filas.length + 1, column: cabeceras.length } };
}

/** Escribe en un archivo temporal y luego lo renombra: nunca queda un Excel a medias. */
export async function guardarLibro(libro: ExcelJS.Workbook, archivo: string) {
  mkdirSync(dirname(archivo), { recursive: true });
  const temporal = join(dirname(archivo), `.${basename(archivo)}.${process.pid}.tmp`);
  try {
    await libro.xlsx.writeFile(temporal);
    renameSync(temporal, archivo);
  } finally {
    rmSync(temporal, { force: true });
  }
}
