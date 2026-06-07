// Descarga los RSS y convierte cada noticia a un formato común.
import { XMLParser } from 'fast-xml-parser';
import { decodeHTML } from 'entities';
import { pedir } from '../red.ts';

export interface Fuente {
  medio: string;
  url: string;
}

export interface Nota {
  medio: string;
  titulo: string;
  enlace: string;
  fecha: Date;
  descripcion: string;
  tituloReconstruido?: boolean; // el título salió del enlace: no tiene tildes ni mayúsculas
}

// Dos feeds con el mismo "medio" cuentan como un solo medio.
export const FUENTES: Fuente[] = [
  { medio: 'Diario Financiero', url: 'https://www.df.cl/noticias/site/list/port/rss.xml' },
  { medio: 'La Tercera', url: 'https://www.latercera.com/arc/outboundfeeds/rss/category/mundo/?outputType=xml' },
  { medio: 'La Tercera', url: 'https://www.latercera.com/arc/outboundfeeds/rss/category/pulso/?outputType=xml' },
  { medio: 'La Nación', url: 'https://www.lanacion.cl/feed/' },
  // rss_2 es la sección Mundo y rss_6 es Economía.
  { medio: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss_2___1.xml' },
  { medio: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss_6___1.xml' },
  { medio: 'Ex-Ante', url: 'https://www.ex-ante.cl/feed/' },
];

const LARGO_DESCRIPCION = 500;

// processEntities: false porque las entidades (&amp;, &#8230;) las traduce limpiar().
const lectorXml = new XMLParser({
  parseTagValue: false,
  processEntities: false,
  isArray: (nombre) => nombre === 'item',
});

/** Quita etiquetas HTML, entidades, caracteres invisibles y frases de relleno. */
export function limpiar(valor: unknown): string {
  const html = typeof valor === 'string' ? valor : '';
  return decodeHTML(decodeHTML(html).replace(/<[^>]+>/g, ' '))
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/Lee la nota completa en .*$/s, '')
    .replace(/(The post|La entrada) .* (appeared first|se publicó primero|aparece primero).*$/s, '')
    .replace(/\[…\]/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Quita rótulos del comienzo, como "VIDEO:" o "Ahora en DF |". */
export const limpiarTitulo = (valor: unknown) =>
  limpiar(valor).replace(/^(?:videos?|fotos?|audios?|en vivo|minuto a minuto|ahora en df|df am|punto aparte)\s*[:|]\s*/i, '');

function acortar(texto: string): string {
  if (texto.length <= LARGO_DESCRIPCION) return texto;
  return texto.slice(0, LARGO_DESCRIPCION).replace(/\s+\S*$/, '') + '…';
}

/** Convierte el XML de un RSS en notas. Omite las que no tienen título, enlace o fecha. */
export function interpretarRss(xml: string, medio: string): Nota[] {
  const canal = lectorXml.parse(xml)?.rss?.channel;
  if (!canal) throw new Error('la respuesta no es un RSS');
  const items: Record<string, unknown>[] = canal.item ?? [];
  return items
    .map((item) => ({
      medio,
      titulo: limpiarTitulo(item.title),
      enlace: limpiar(item.link),
      fecha: new Date(limpiar(item.pubDate)),
      // Cooperativa pone el artículo entero en "description" y la bajada en "descent".
      descripcion: acortar(limpiar(item.descent) || limpiar(item.description)),
    }))
    .filter((n) => n.titulo && /^https?:\/\//.test(n.enlace) && !Number.isNaN(n.fecha.getTime()));
}

async function descargar(fuente: Fuente): Promise<Nota[]> {
  return interpretarRss(await (await pedir(fuente.url)).text(), fuente.medio);
}

export interface ResultadoFeed {
  fuente: Fuente;
  notas: Nota[];
  error?: string;
}

/** Lee todos los feeds a la vez. Si uno falla, se anota el error y los demás siguen. */
export function leerFeeds(fuentes: Fuente[] = FUENTES): Promise<ResultadoFeed[]> {
  return Promise.all(
    fuentes.map(async (fuente) => {
      try {
        const notas = await descargar(fuente);
        return notas.length ? { fuente, notas } : { fuente, notas, error: 'el feed llegó vacío' };
      } catch (error) {
        return { fuente, notas: [], error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

/** Deja las notas recientes y elimina enlaces repetidos. */
export function recientesSinRepetir(notas: Nota[], ahora: Date, horas: number): Nota[] {
  const limite = ahora.getTime() - horas * 3_600_000;
  const porEnlace = new Map<string, Nota>();
  for (const nota of notas) {
    if (nota.fecha.getTime() >= limite && !porEnlace.has(nota.enlace)) porEnlace.set(nota.enlace, nota);
  }
  return [...porEnlace.values()];
}
