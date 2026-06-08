// Reads and writes the Excel file without losing other days or the columns you add by hand.
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import ExcelJS from 'exceljs';

export type Cell = ExcelJS.CellValue;
export type Row = Record<string, Cell>; // column name -> value

export interface Sheet {
  name: string;
  columns: Record<string, number>; // name -> width
}

export const DATE_COLUMN = 'Fecha';
export const REVIEW_COLUMN = '¿Buena elección?';

export const HEADLINES: Sheet = {
  name: 'Titulares',
  columns: { [DATE_COLUMN]: 12, Medio: 18, Título: 70, Enlace: 40, Publicada: 17, Descripción: 70, '¿Se usa?': 10, Motivo: 45, Grupo: 9 },
};
export const KEYWORDS: Sheet = {
  name: 'Palabras clave',
  columns: { [DATE_COLUMN]: 12, Palabra: 28, 'N° medios': 12, 'N° notas': 11, Medios: 50, Ejemplo: 80 },
};
export const TOP: Sheet = {
  name: 'Top 5',
  columns: {
    [DATE_COLUMN]: 12, Puesto: 9, Título: 70, Enlace: 40, 'N° medios': 12, Medios: 40, 'N° notas': 11, 'Palabras clave': 45,
    'Última nota': 17, 'Repetida de ayer': 18, Grupo: 9, 'Titulares del grupo': 80, [REVIEW_COLUMN]: 18,
  },
};

/** Visible text of a cell, whether plain, a link or rich text. */
export function text(value: Cell | undefined): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value !== 'object') return String(value);
  if ('richText' in value) return value.richText.map((t) => t.text).join('');
  if ('text' in value) return text(value.text as Cell);
  if ('result' in value) return text(value.result as Cell);
  return '';
}

export const link = (url: string): Cell => ({ text: url, hyperlink: url });

/** Opens the Excel file, or creates an empty one if it does not exist. Stops if it exists but cannot be read. */
export async function openWorkbook(file: string): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  if (!existsSync(file)) return workbook;
  try {
    await workbook.xlsx.readFile(file);
  } catch (error) {
    throw new Error(`Could not read ${file}. It was not changed. Check whether it is damaged or move it to another folder. Details: ${error}`);
  }
  for (const sheet of [HEADLINES, KEYWORDS, TOP]) {
    const headers = workbook.getWorksheet(sheet.name) && readHeaders(workbook, sheet);
    const missing = headers && Object.keys(sheet.columns).find((c) => !headers.includes(c));
    if (missing) {
      throw new Error(`In ${file}, the sheet "${sheet.name}" is missing the column "${missing}". The file was not changed. Restore that name.`);
    }
  }
  return workbook;
}

function readHeaders(workbook: ExcelJS.Workbook, sheet: Sheet): string[] {
  const ws = workbook.getWorksheet(sheet.name);
  if (!ws) return Object.keys(sheet.columns);
  // A column of yours without a header gets a name, so its data is not lost.
  return Array.from({ length: ws.columnCount }, (_, i) => text(ws.getRow(1).getCell(i + 1).value) || `Columna ${i + 1}`);
}

export function readRows(workbook: ExcelJS.Workbook, sheet: Sheet): Row[] {
  const headers = readHeaders(workbook, sheet);
  const rows: Row[] = [];
  workbook.getWorksheet(sheet.name)?.eachRow((row, number) => {
    if (number > 1) rows.push(Object.fromEntries(headers.map((c, i) => [c, row.getCell(i + 1).value])));
  });
  return rows;
}

/**
 * Replaces the rows of one day and leaves the other days untouched.
 * "findPrevious" says which of today's old rows matches a new one: your manual columns are
 * copied from it. Returns how many rows with your data no longer have a place.
 */
export function replaceDay(
  workbook: ExcelJS.Workbook,
  sheet: Sheet,
  today: string,
  newRows: Row[],
  findPrevious: (newRow: Row, todaysOldRows: Row[]) => Row | undefined,
): number {
  const headers = readHeaders(workbook, sheet);
  const manualColumns = headers.filter((c) => !(c in sheet.columns) || c === REVIEW_COLUMN);
  const all = readRows(workbook, sheet);
  const otherDays = all.filter((f) => text(f[DATE_COLUMN]) !== today);
  const unused = all.filter((f) => text(f[DATE_COLUMN]) === today);

  const merged = newRows.map((newRow) => {
    const oldRow = findPrevious(newRow, unused);
    if (!oldRow) return newRow;
    unused.splice(unused.indexOf(oldRow), 1);
    return { ...newRow, ...Object.fromEntries(manualColumns.map((c) => [c, oldRow[c] ?? null])) };
  });
  writeRows(workbook, sheet, headers, [...otherDays, ...merged]);
  return unused.filter((f) => manualColumns.some((c) => text(f[c]))).length;
}

function writeRows(workbook: ExcelJS.Workbook, sheet: Sheet, headers: string[], rows: Row[]) {
  let ws = workbook.getWorksheet(sheet.name);
  if (!ws) {
    ws = workbook.addWorksheet(sheet.name);
    Object.values(sheet.columns).forEach((width, i) => (ws!.getColumn(i + 1).width = width));
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.getRow(1).values = headers;
  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    cell.alignment = { vertical: 'middle' };
  });

  rows.forEach((data, i) => {
    const row = ws!.getRow(i + 2);
    row.hidden = false; // in case you left a filter on
    headers.forEach((c, j) => {
      const cell = row.getCell(j + 1);
      cell.value = data[c] ?? null;
      if (!(c in sheet.columns)) return; // the format of your columns is left alone
      cell.alignment = { vertical: 'top', wrapText: c !== 'Enlace' };
      if (c === 'Enlace') cell.font = { color: { argb: 'FF0563C1' }, underline: true };
    });
  });
  const leftover = ws.rowCount - (rows.length + 1);
  if (leftover > 0) ws.spliceRows(rows.length + 2, leftover);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
}

/** Writes to a temporary file and then renames it: the Excel file is never left half-written. */
export async function saveWorkbook(workbook: ExcelJS.Workbook, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = join(dirname(file), `.${basename(file)}.${process.pid}.tmp`);
  try {
    await workbook.xlsx.writeFile(temporary);
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}
