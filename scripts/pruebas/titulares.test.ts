// Pruebas con noticias inventadas: no usan internet ni tocan data/titulares.xlsx.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import ExcelJS from 'exceljs';
import { interpretarRss, leerFeeds, type Nota } from '../../server/src/noticias/feeds.ts';
import { procesar } from '../proceso.ts';
import { agrupar, elegirTop, filtrar, palabrasClave } from '../../server/src/noticias/seleccion.ts';
import { REVISION, TITULARES, TOP, abrirLibro, leerFilas, texto } from '../excel.ts';

const carpeta = mkdtempSync(join(tmpdir(), 'titulares-'));
after(() => rmSync(carpeta, { recursive: true, force: true }));

const DIA_1 = new Date('2026-03-10T15:00:00Z');
const DIA_2 = new Date('2026-03-11T15:00:00Z');

let contador = 0;
const nota = (medio: string, titulo: string, descripcion = '', fecha = DIA_1): Nota => ({
  medio, titulo, descripcion, fecha, enlace: `https://ejemplo.cl/mundo/${++contador}?a=1&b=2`,
});

const fed = [
  nota('A', 'Trump critica a Powell por no bajar las tasas de la Fed', 'El presidente insiste en un recorte de tasas de interés'),
  nota('B', 'Fed mantiene tasas y Powell responde a Trump', 'La Reserva Federal descarta un recorte de tasas'),
  nota('C', 'Powell defiende independencia de la Fed tras mantener tasas', 'Sin recorte de tasas de interés'),
];
const iran = [
  nota('A', 'Trump amenaza a Irán con cerrar el estrecho de Ormuz', 'Los petroleros evitan Ormuz'),
  nota('B', 'Petroleros evitan estrecho de Ormuz por amenaza de Trump a Irán', 'Sube el petróleo'),
];
const sueltas = [
  nota('A', 'Trump firma decreto sobre migrantes en la frontera con México'),
  nota('D', 'Japón aprueba presupuesto récord de defensa'),
];

const grupoDe = (grupos: ReturnType<typeof agrupar>, n: Nota) => grupos.find((g) => g.notas.includes(n))!;

test('agrupa el mismo hecho y no une notas que solo comparten "Trump"', () => {
  const grupos = agrupar([...fed, ...iran, ...sueltas]);
  assert.deepEqual(new Set(grupoDe(grupos, fed[0]!).notas), new Set(fed));
  assert.deepEqual(new Set(grupoDe(grupos, iran[0]!).notas), new Set(iran));
  assert.equal(grupoDe(grupos, sueltas[0]!).notas.length, 1);
  assert.equal(grupoDe(grupos, sueltas[1]!).notas.length, 1);
  assert.equal(grupos[0]!.medios.length, 3); // primero el hecho con más medios
});

test('no encadena: A se parece a B y B a C, pero A y C no quedan juntas', () => {
  const a = nota('A', 'Huelga portuaria paraliza Rotterdam');
  const b = nota('B', 'Huelga portuaria en Rotterdam coincide con cumbre climática de Ginebra');
  const c = nota('C', 'Cumbre climática de Ginebra termina con tratado');
  const grupos = agrupar([a, b, c, ...sueltas, ...iran]);
  assert.notEqual(grupoDe(grupos, a), grupoDe(grupos, c));
});

test('las palabras se ordenan por medios distintos, no por repeticiones', () => {
  const notas = [
    ...Array.from({ length: 6 }, () => nota('A', 'Volcán activo')),
    nota('B', 'Volcán y litio'), nota('C', 'Litio sube'), nota('D', 'Litio baja'),
    nota('A', 'Gobierno de Chile'), nota('B', 'Gobierno de Chile'), nota('C', 'Gobierno de Chile'), nota('D', 'Gobierno de Chile'),
  ];
  const palabras = palabrasClave(notas);
  assert.deepEqual(palabras.map((p) => [normal(p.palabra), p.medios.length]), [['litio', 3], ['volcán', 2]]);
});
const normal = (s: string) => s.toLowerCase();

test('un megatema se reúne en un grupo y no ocupa todo el Top 5', () => {
  const medios = ['A', 'B', 'C', 'D'];
  const detalles = ['hospital dañado', 'puente cortado', 'precios suben', 'aliados callan', 'vuelos suspendidos', 'escuelas cerradas', 'tropas avanzan', 'radares apagados'];
  const guerra = detalles.map((d, i) => nota(medios[i % 4]!, `Invasión de Taiwán: ${d}`));
  const grupos = agrupar([...guerra, ...fed, ...iran, ...sueltas]);
  assert.equal(grupos[0]!.notas.length, 8);
  assert.equal(elegirTop(grupos).length, 5);
  assert.ok(grupoDe(grupos, fed[0]!) !== grupos[0]);
});

test('el filtro explica por qué usa o descarta', () => {
  assert.equal(filtrar(fed[0]!).usar, true);
  const local = { ...nota('A', 'Municipalidad de Pucón celebra Año Nuevo'), enlace: 'https://ejemplo.cl/regiones/1' };
  assert.equal(filtrar(local).usar, false);
  assert.match(filtrar(local).motivo, /sin señales/);
});

test('lee RSS con CDATA, HTML y entidades', () => {
  const xml = `<rss><channel><item><title><![CDATA[EE.UU. &amp; China]]></title><link>https://x.cl/a?b=1&amp;c=2</link>
    <pubDate>Tue, 10 Mar 2026 12:00:00 -0300</pubDate><description>&lt;p&gt;Hola &amp;#8220;mundo&amp;#8221;&lt;/p&gt;</description></item></channel></rss>`;
  const [n] = interpretarRss(xml, 'A');
  assert.equal(n!.titulo, 'EE.UU. & China');
  assert.equal(n!.enlace, 'https://x.cl/a?b=1&c=2');
  assert.equal(n!.descripcion, 'Hola “mundo”');
  assert.equal(n!.fecha.toISOString(), '2026-03-10T15:00:00.000Z');
  assert.throws(() => interpretarRss('<html></html>', 'A'), /no es un RSS/);
});

test('un feed caído no detiene a los demás', async (t) => {
  const rss = '<rss><channel><item><title>Hola</title><link>https://x.cl/1</link><pubDate>Tue, 10 Mar 2026 12:00:00 GMT</pubDate></item></channel></rss>';
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.includes('malo') ? new Response('', { status: 503 }) : new Response(rss));
  const [malo, bueno] = await leerFeeds([{ medio: 'M', url: 'https://malo.cl' }, { medio: 'B', url: 'https://bueno.cl' }]);
  assert.equal(malo!.error, 'HTTP 503');
  assert.equal(bueno!.notas.length, 1);
});

test('día siguiente: marca lo repetido, no fuerza lo ausente y conserva el día anterior', async () => {
  const archivo = join(carpeta, 'dias.xlsx');
  await procesar([...fed, ...iran, ...sueltas], DIA_1, archivo);
  const continua = [
    nota('A', 'Powell insiste: la Fed no hará un recorte de tasas', 'Trump pide bajar las tasas', DIA_2),
    nota('B', 'Nueva Zelanda y Australia firman tratado comercial', '', DIA_2),
  ];
  const { top } = await procesar(continua, DIA_2, archivo);
  assert.equal(top.length, 2); // Ormuz no está hoy: no se agrega
  assert.deepEqual(new Map(top.map((g) => [g.notas[0], g.repetido])), new Map([[continua[0], true], [continua[1], false]]));

  const libro = await abrirLibro(archivo);
  const fechas = leerFilas(libro, TITULARES).map((f) => texto(f.Fecha));
  assert.equal(fechas.filter((f) => f === '2026-03-10').length, 7);
  assert.equal(fechas.filter((f) => f === '2026-03-11').length, 2);
});

test('mismo día: reemplaza sin duplicar y conserva revisiones, columnas y hojas manuales', async () => {
  const archivo = join(carpeta, 'mismo-dia.xlsx');
  await procesar([...fed, ...iran], new Date(DIA_1.getTime() - 86_400_000), archivo); // un día previo
  await procesar([...fed, ...iran, ...sueltas], DIA_1, archivo);

  // Simula lo que anotarías a mano en Excel.
  const manual = new ExcelJS.Workbook();
  await manual.xlsx.readFile(archivo);
  const ws = manual.getWorksheet(TOP.nombre)!;
  const columnas = Object.keys(TOP.columnas);
  const [col, colTitulo] = [columnas.indexOf(REVISION) + 1, columnas.indexOf('Medios') + 1];
  ws.getRow(1).getCell(col + 1).value = 'Mis notas';
  ws.eachRow((fila, i) => {
    if (i === 1) return;
    fila.getCell(col).value = `rev ${texto(fila.getCell(1).value)} ${texto(fila.getCell(colTitulo).value)}`;
    fila.getCell(col + 1).value = `nota ${i}`;
  });
  manual.addWorksheet('Mía').getCell('A1').value = 'no borrar';
  await manual.xlsx.writeFile(archivo);

  // Segunda ejecución: Irán sale, entra un hecho nuevo con más medios y cambian los puestos.
  const acuerdo = ['A', 'B', 'C', 'D'].map((m) => nota(m, 'Mercosur y la Unión Europea ratifican acuerdo comercial en Asunción'));
  const { perdidas } = await procesar([...fed, ...sueltas, ...acuerdo], DIA_1, archivo);
  assert.equal(perdidas, 1); // la revisión de Irán ya no tiene lugar, y se avisa

  const libro = await abrirLibro(archivo);
  const hoy = leerFilas(libro, TOP).filter((f) => texto(f.Fecha) === '2026-03-10');
  const previo = leerFilas(libro, TOP).filter((f) => texto(f.Fecha) === '2026-03-09');
  assert.deepEqual(hoy.map((f) => f.Puesto), [1, 2, 3, 4]);
  assert.equal(texto(hoy[0]![REVISION]), ''); // el hecho nuevo queda sin revisar
  assert.equal(hoy[1]![REVISION], 'rev 2026-03-10 A, B, C'); // Fed bajó de puesto y conserva la suya
  assert.ok(texto(hoy[1]!['Mis notas']).startsWith('nota'));
  assert.equal(previo.length, 2);
  assert.ok(previo.every((f) => texto(f[REVISION]).startsWith('rev 2026-03-09')));
  assert.equal(libro.getWorksheet('Mía')?.getCell('A1').value, 'no borrar');

  const enlaces = leerFilas(libro, TITULARES).filter((f) => texto(f.Fecha) === '2026-03-10').map((f) => texto(f.Enlace));
  assert.equal(enlaces.length, 9);
  assert.equal(new Set(enlaces).size, 9);
  assert.deepEqual(readdirSync(carpeta).filter((f) => f.endsWith('.tmp')), []);
});

test('si el Excel existente está dañado, falla y no lo toca', async () => {
  const archivo = join(carpeta, 'malo.xlsx');
  writeFileSync(archivo, 'esto no es un excel');
  await assert.rejects(procesar(fed, DIA_1, archivo), /No pude leer/);
  assert.equal(readFileSync(archivo, 'utf8'), 'esto no es un excel');
  assert.ok(existsSync(archivo));
});

test('detecta el tema dominante aunque su segunda palabra sea un actor frecuente (Irán y EEUU)', () => {
  const dominante = [
    nota('A', 'EE.UU. e Irán anuncian un pacto'), nota('B', 'Mercados celebran diálogo entre Irán y Estados Unidos'),
    nota('C', 'Irán advierte a EEUU que faltan detalles'), nota('D', 'Senadores critican la oferta de EE.UU. a Irán'),
    nota('A', 'Petróleo cae por negociación de Irán con EEUU'), nota('B', 'Israel observa a Irán y EE.UU. con cautela'),
  ];
  const grupos = agrupar([...dominante, ...sueltas, ...fed]);
  assert.deepEqual(new Set(grupoDe(grupos, dominante[0]!).notas), new Set(dominante));
  assert.ok(!grupoDe(grupos, sueltas[0]!).notas.includes(dominante[0]!));
});
