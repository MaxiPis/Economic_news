// Busca noticias de un día pasado. Los RSS solo traen lo reciente, así que aquí se usan los
// archivos públicos de cada medio: sitemaps mensuales, la API de WordPress o un RSS por páginas.
// La Tercera y Cooperativa no tienen un archivo utilizable: las reemplazan BioBioChile y CNN Chile.
import { gunzipSync } from 'node:zlib';
import { interpretarRss, limpiar, type Nota, type ResultadoFeed } from './feeds.ts';
import { horaChile } from './proceso.ts';

/** Último segundo de un día en Chile. Prueba los dos horarios del país (invierno y verano). */
export function finDelDia(dia: string): Date {
  const opciones = ['-04:00', '-03:00'].map((zona) => new Date(`${dia}T23:59:59${zona}`));
  const fin = opciones.find((f) => !Number.isNaN(f.getTime()) && horaChile(f) === `${dia} 23:59`);
  if (!fin) throw new Error(`"${dia}" no es una fecha válida. Usa el formato AAAA-MM-DD.`);
  return fin;
}

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

async function bajar(url: string): Promise<Buffer> {
  const respuesta = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; lector-rss/1.0)' },
    signal: AbortSignal.timeout(40_000),
  });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} (${url})`);
  return Buffer.from(await respuesta.arrayBuffer());
}

/** Meses ("2026-05") que toca el período. "sumar" sirve para archivos nombrados con otro mes. */
function meses(desde: Date, hasta: Date, sumar = 0): string[] {
  const mes = (fecha: Date) => {
    const [a, m] = horaChile(fecha).split('-').map(Number);
    return new Date(Date.UTC(a!, m! - 1 + sumar, 1)).toISOString().slice(0, 7);
  };
  return [...new Set([mes(desde), mes(hasta)])];
}

interface Entrada {
  enlace: string;
  modificada: Date;
  xml: string;
}

/** Lee las direcciones de un sitemap. */
export function leerSitemap(xml: string): Entrada[] {
  return [...xml.matchAll(/<url>.*?<\/url>/gs)].map(([url]) => ({
    enlace: limpiar(url.match(/<loc>(.*?)<\/loc>/s)?.[1]),
    modificada: new Date(url.match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? NaN),
    xml: url,
  }));
}

/** ".../trump-llama-a-iran.shtml" -> "Trump llama a iran". Se pierden tildes y mayúsculas. */
export function tituloDesdeEnlace(enlace: string): string {
  const texto = enlace.replace(/\/$/, '').split('/').pop()!.replace(/\.\w+$/, '').replace(/-/g, ' ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** El sitemap guarda la última modificación. Si fue otro día, se usa el mediodía del día de publicación. */
function fechaPublicada(dia: string, modificada: Date): Date {
  return horaChile(modificada).startsWith(dia) ? modificada : new Date(`${dia}T16:00:00Z`);
}

/** El título viene en la imagen, y la carpeta de la imagen indica el día. */
export function notasDF(xml: string): Nota[] {
  return leerSitemap(xml).flatMap(({ enlace, modificada, xml: url }) => {
    const titulo = limpiar(url.match(/<image:title><!\[CDATA\[(.*?)\]\]>/s)?.[1]);
    const dia = url.match(/\/artic\/(\d{4})(\d{2})(\d{2})\//)?.slice(1).join('-');
    if (!titulo || !dia) return [];
    return [{ medio: 'Diario Financiero', titulo, enlace, fecha: fechaPublicada(dia, modificada), descripcion: '' }];
  });
}

/** La dirección trae el día y el título. */
export function notasBioBio(xml: string): Nota[] {
  return leerSitemap(xml).flatMap(({ enlace, modificada }) => {
    const dia = enlace.match(/\/noticias\/.*\/(\d{4})\/(\d{2})\/(\d{2})\//)?.slice(1).join('-');
    if (!dia) return [];
    return [{ medio: 'BioBioChile', titulo: tituloDesdeEnlace(enlace), enlace, fecha: fechaPublicada(dia, modificada), descripcion: '' }];
  });
}

/** Solo se conoce la última modificación, así que la fecha es aproximada. */
export function notasCNN(xml: string): Nota[] {
  return leerSitemap(xml).map(({ enlace, modificada }) => ({
    medio: 'CNN Chile', titulo: tituloDesdeEnlace(enlace), enlace, fecha: modificada, descripcion: '',
  }));
}

async function laNacion(desde: Date, hasta: Date): Promise<Nota[]> {
  const local = (f: Date) => horaChile(f).replace(' ', 'T') + ':00';
  const url = `https://www.lanacion.cl/wp-json/wp/v2/posts?after=${local(desde)}&before=${local(hasta)}&per_page=100&_fields=date_gmt,link,title,excerpt`;
  const posts = JSON.parse((await bajar(url)).toString()) as
    { date_gmt: string; link: string; title: { rendered: string }; excerpt: { rendered: string } }[];
  return posts.map((p) => ({
    medio: 'La Nación', titulo: limpiar(p.title.rendered), enlace: p.link,
    fecha: new Date(`${p.date_gmt}Z`), descripcion: limpiar(p.excerpt.rendered).slice(0, 500),
  }));
}

/** El RSS va de lo nuevo a lo viejo: se busca la página por mitades, como en un diccionario. */
async function exAnte(desde: Date, hasta: Date): Promise<Nota[]> {
  const pagina = async (n: number) => {
    await esperar(1000); // para no recargar el sitio
    return interpretarRss((await bajar(`https://www.ex-ante.cl/feed/?paged=${n}`)).toString(), 'Ex-Ante');
  };
  const masVieja = (notas: Nota[]) => Math.min(...notas.map((n) => n.fecha.getTime()));
  const diasAtras = (Date.now() - hasta.getTime()) / 86_400_000;
  let [baja, alta] = [1, Math.ceil(diasAtras * 3) + 2]; // el medio publica menos de 30 notas al día
  while (baja < alta) {
    const mitad = Math.floor((baja + alta) / 2);
    let notas: Nota[] = [];
    try {
      notas = await pagina(mitad);
    } catch (error) {
      if (!String(error).includes('HTTP 404')) throw error; // 404 = después de la última página
    }
    if (notas.length && masVieja(notas) > hasta.getTime()) baja = mitad + 1;
    else alta = mitad;
  }
  const todas: Nota[] = [];
  for (let n = baja; n < baja + 12; n++) {
    const notas = await pagina(n);
    todas.push(...notas);
    if (!notas.length || masVieja(notas) < desde.getTime()) break;
  }
  return todas;
}

async function desdeSitemaps(urls: string[], leer: (xml: string) => Nota[]): Promise<Nota[]> {
  const notas: Nota[] = [];
  for (const url of urls) {
    const datos = await bajar(url);
    notas.push(...leer((datos[0] === 0x1f ? gunzipSync(datos) : datos).toString())); // 0x1f = comprimido
  }
  return notas;
}

/** Lee los 5 archivos a la vez. Si uno falla, se anota el error y los demás siguen. */
export function leerArchivos(hasta: Date, horas: number): Promise<ResultadoFeed[]> {
  const desde = new Date(hasta.getTime() - horas * 3_600_000);
  const df = meses(desde, hasta).map((m) => `https://www.df.cl/noticias/site/sitemap/sitemap_pags_${m.replace('-', '')}.xml.gz`);
  // BioBioChile guarda las notas de mayo en el archivo de junio.
  const bio = meses(desde, hasta, 1).map((m) => `https://www.biobiochile.cl/static/sitemap-${m}.xml`);
  const cnn = meses(desde, hasta).map((m) => `https://www.cnnchile.com/_files/sitemaps/${m.replace('-', '/')}.xml`);
  const archivos: [string, string, () => Promise<Nota[]>][] = [
    ['Diario Financiero', df[0]!, () => desdeSitemaps(df, notasDF)],
    ['La Nación', 'https://www.lanacion.cl/wp-json/', () => laNacion(desde, hasta)],
    ['Ex-Ante', 'https://www.ex-ante.cl/feed/', () => exAnte(desde, hasta)],
    ['BioBioChile', bio[0]!, () => desdeSitemaps(bio, notasBioBio)],
    ['CNN Chile', cnn[0]!, () => desdeSitemaps(cnn, notasCNN)],
  ];
  return Promise.all(
    archivos.map(async ([medio, url, leer]) => {
      const fuente = { medio, url };
      try {
        const notas = (await leer()).filter((n) => n.fecha >= desde && n.fecha <= hasta);
        return notas.length ? { fuente, notas } : { fuente, notas, error: 'no hay notas de ese día' };
      } catch (error) {
        return { fuente, notas: [], error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}
