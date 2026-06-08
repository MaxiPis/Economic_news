// Tests with made-up news: they use no internet and never touch data/titulares.xlsx.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import ExcelJS from 'exceljs';
import { parseRss, readFeeds, type Article } from '../../server/src/news/feeds.ts';
import { processHeadlines } from '../process.ts';
import { groupArticles, pickTop, filterArticle, repeatedKeywords } from '../../server/src/news/selection.ts';
import { REVIEW_COLUMN, HEADLINES, TOP, openWorkbook, readRows, text } from '../excel.ts';

const folder = mkdtempSync(join(tmpdir(), 'titulares-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const DAY_1 = new Date('2026-03-10T15:00:00Z');
const DAY_2 = new Date('2026-03-11T15:00:00Z');

let counter = 0;
const article = (outlet: string, title: string, description = '', date = DAY_1): Article => ({
  outlet, title, description, date, link: `https://ejemplo.cl/mundo/${++counter}?a=1&b=2`,
});

const fed = [
  article('A', 'Trump critica a Powell por no bajar las tasas de la Fed', 'El presidente insiste en un recorte de tasas de interés'),
  article('B', 'Fed mantiene tasas y Powell responde a Trump', 'La Reserva Federal descarta un recorte de tasas'),
  article('C', 'Powell defiende independencia de la Fed tras mantener tasas', 'Sin recorte de tasas de interés'),
];
const iran = [
  article('A', 'Trump amenaza a Irán con cerrar el estrecho de Ormuz', 'Los petroleros evitan Ormuz'),
  article('B', 'Petroleros evitan estrecho de Ormuz por amenaza de Trump a Irán', 'Sube el petróleo'),
];
const singles = [
  article('A', 'Trump firma decreto sobre migrantes en la frontera con México'),
  article('D', 'Japón aprueba presupuesto récord de defensa'),
];

const groupOf = (groups: ReturnType<typeof groupArticles>, n: Article) => groups.find((g) => g.articles.includes(n))!;

test('groups the same event and does not join articles that only share "Trump"', () => {
  const groups = groupArticles([...fed, ...iran, ...singles]);
  assert.deepEqual(new Set(groupOf(groups, fed[0]!).articles), new Set(fed));
  assert.deepEqual(new Set(groupOf(groups, iran[0]!).articles), new Set(iran));
  assert.equal(groupOf(groups, singles[0]!).articles.length, 1);
  assert.equal(groupOf(groups, singles[1]!).articles.length, 1);
  assert.equal(groups[0]!.outlets.length, 3); // the event with the most outlets comes first
});

test('does not chain: A resembles B and B resembles C, but A and C stay apart', () => {
  const a = article('A', 'Huelga portuaria paraliza Rotterdam');
  const b = article('B', 'Huelga portuaria en Rotterdam coincide con cumbre climática de Ginebra');
  const c = article('C', 'Cumbre climática de Ginebra termina con tratado');
  const groups = groupArticles([a, b, c, ...singles, ...iran]);
  assert.notEqual(groupOf(groups, a), groupOf(groups, c));
});

test('keywords are sorted by distinct outlets, not by repetitions', () => {
  const articles = [
    ...Array.from({ length: 6 }, () => article('A', 'Volcán activo')),
    article('B', 'Volcán y litio'), article('C', 'Litio sube'), article('D', 'Litio baja'),
    article('A', 'Gobierno de Chile'), article('B', 'Gobierno de Chile'), article('C', 'Gobierno de Chile'), article('D', 'Gobierno de Chile'),
  ];
  const keywords = repeatedKeywords(articles);
  assert.deepEqual(keywords.map((p) => [normal(p.keyword), p.outlets.length]), [['litio', 3], ['volcán', 2]]);
});
const normal = (s: string) => s.toLowerCase();

test('a megatopic is gathered in one group and does not fill the Top 5', () => {
  const outlets = ['A', 'B', 'C', 'D'];
  const details = ['hospital dañado', 'puente cortado', 'precios suben', 'aliados callan', 'vuelos suspendidos', 'escuelas cerradas', 'tropas avanzan', 'radares apagados'];
  const war = details.map((d, i) => article(outlets[i % 4]!, `Invasión de Taiwán: ${d}`));
  const groups = groupArticles([...war, ...fed, ...iran, ...singles]);
  assert.equal(groups[0]!.articles.length, 8);
  assert.equal(pickTop(groups).length, 5);
  assert.ok(groupOf(groups, fed[0]!) !== groups[0]);
});

test('the filter explains why it uses or discards', () => {
  assert.equal(filterArticle(fed[0]!).use, true);
  const local = { ...article('A', 'Municipalidad de Pucón celebra Año Nuevo'), link: 'https://ejemplo.cl/regiones/1' };
  assert.equal(filterArticle(local).use, false);
  assert.match(filterArticle(local).reason, /sin señales/);
});

test('reads RSS with CDATA, HTML and entities', () => {
  const xml = `<rss><channel><item><title><![CDATA[EE.UU. &amp; China]]></title><link>https://x.cl/a?b=1&amp;c=2</link>
    <pubDate>Tue, 10 Mar 2026 12:00:00 -0300</pubDate><description>&lt;p&gt;Hola &amp;#8220;mundo&amp;#8221;&lt;/p&gt;</description></item></channel></rss>`;
  const [n] = parseRss(xml, 'A');
  assert.equal(n!.title, 'EE.UU. & China');
  assert.equal(n!.link, 'https://x.cl/a?b=1&c=2');
  assert.equal(n!.description, 'Hola “mundo”');
  assert.equal(n!.date.toISOString(), '2026-03-10T15:00:00.000Z');
  assert.throws(() => parseRss('<html></html>', 'A'), /not an RSS feed/);
});

test('a feed that is down does not stop the others', async (t) => {
  const rss = '<rss><channel><item><title>Hola</title><link>https://x.cl/1</link><pubDate>Tue, 10 Mar 2026 12:00:00 GMT</pubDate></item></channel></rss>';
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.includes('malo') ? new Response('', { status: 503 }) : new Response(rss));
  const [bad, good] = await readFeeds([{ outlet: 'M', url: 'https://malo.cl' }, { outlet: 'B', url: 'https://bueno.cl' }]);
  assert.equal(bad!.error, 'HTTP 503');
  assert.equal(good!.articles.length, 1);
});

test('next day: marks what repeats, does not force what is missing and keeps the previous day', async () => {
  const file = join(folder, 'dias.xlsx');
  await processHeadlines([...fed, ...iran, ...singles], DAY_1, file);
  const continuing = [
    article('A', 'Powell insiste: la Fed no hará un recorte de tasas', 'Trump pide bajar las tasas', DAY_2),
    article('B', 'Nueva Zelanda y Australia firman tratado comercial', '', DAY_2),
  ];
  const { top } = await processHeadlines(continuing, DAY_2, file);
  assert.equal(top.length, 2); // Hormuz is not in today's news: it is not added
  assert.deepEqual(new Map(top.map((g) => [g.articles[0], g.repeated])), new Map([[continuing[0], true], [continuing[1], false]]));

  const workbook = await openWorkbook(file);
  const dates = readRows(workbook, HEADLINES).map((f) => text(f.Fecha));
  assert.equal(dates.filter((f) => f === '2026-03-10').length, 7);
  assert.equal(dates.filter((f) => f === '2026-03-11').length, 2);
});

test('same day: replaces without duplicating and keeps manual reviews, columns and sheets', async () => {
  const file = join(folder, 'mismo-dia.xlsx');
  await processHeadlines([...fed, ...iran], new Date(DAY_1.getTime() - 86_400_000), file); // a previous day
  await processHeadlines([...fed, ...iran, ...singles], DAY_1, file);

  // Simulates what you would write by hand in Excel.
  const manual = new ExcelJS.Workbook();
  await manual.xlsx.readFile(file);
  const ws = manual.getWorksheet(TOP.name)!;
  const columns = Object.keys(TOP.columns);
  const [col, outletsCol] = [columns.indexOf(REVIEW_COLUMN) + 1, columns.indexOf('Medios') + 1];
  ws.getRow(1).getCell(col + 1).value = 'My notes';
  ws.eachRow((row, i) => {
    if (i === 1) return;
    row.getCell(col).value = `rev ${text(row.getCell(1).value)} ${text(row.getCell(outletsCol).value)}`;
    row.getCell(col + 1).value = `nota ${i}`;
  });
  manual.addWorksheet('Mine').getCell('A1').value = 'do not delete';
  await manual.xlsx.writeFile(file);

  // Second run: Iran drops out, a new event with more outlets comes in and the positions change.
  const agreement = ['A', 'B', 'C', 'D'].map((m) => article(m, 'Mercosur y la Unión Europea ratifican acuerdo comercial en Asunción'));
  const { lost } = await processHeadlines([...fed, ...singles, ...agreement], DAY_1, file);
  assert.equal(lost, 1); // the review of Iran no longer has a place, and a warning is given

  const workbook = await openWorkbook(file);
  const today = readRows(workbook, TOP).filter((f) => text(f.Fecha) === '2026-03-10');
  const previousDay = readRows(workbook, TOP).filter((f) => text(f.Fecha) === '2026-03-09');
  assert.deepEqual(today.map((f) => f.Puesto), [1, 2, 3, 4]);
  assert.equal(text(today[0]![REVIEW_COLUMN]), ''); // the new event is left unreviewed
  assert.equal(today[1]![REVIEW_COLUMN], 'rev 2026-03-10 A, B, C'); // Fed dropped a position and keeps its own review
  assert.ok(text(today[1]!['My notes']).startsWith('nota'));
  assert.equal(previousDay.length, 2);
  assert.ok(previousDay.every((f) => text(f[REVIEW_COLUMN]).startsWith('rev 2026-03-09')));
  assert.equal(workbook.getWorksheet('Mine')?.getCell('A1').value, 'do not delete');

  const links = readRows(workbook, HEADLINES).filter((f) => text(f.Fecha) === '2026-03-10').map((f) => text(f.Enlace));
  assert.equal(links.length, 9);
  assert.equal(new Set(links).size, 9);
  assert.deepEqual(readdirSync(folder).filter((f) => f.endsWith('.tmp')), []);
});

test('if the existing Excel file is damaged, it fails and leaves it alone', async () => {
  const file = join(folder, 'malo.xlsx');
  writeFileSync(file, 'this is not an excel file');
  await assert.rejects(processHeadlines(fed, DAY_1, file), /Could not read/);
  assert.equal(readFileSync(file, 'utf8'), 'this is not an excel file');
  assert.ok(existsSync(file));
});

test('detects the dominant topic even if its second word is a frequent actor (Irán and EEUU)', () => {
  const dominant = [
    article('A', 'EE.UU. e Irán anuncian un pacto'), article('B', 'Mercados celebran diálogo entre Irán y Estados Unidos'),
    article('C', 'Irán advierte a EEUU que faltan detalles'), article('D', 'Senadores critican la oferta de EE.UU. a Irán'),
    article('A', 'Petróleo cae por negociación de Irán con EEUU'), article('B', 'Israel observa a Irán y EE.UU. con cautela'),
  ];
  const groups = groupArticles([...dominant, ...singles, ...fed]);
  assert.deepEqual(new Set(groupOf(groups, dominant[0]!).articles), new Set(dominant));
  assert.ok(!groupOf(groups, singles[0]!).articles.includes(dominant[0]!));
});
