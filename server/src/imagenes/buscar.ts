// Busca una foto con licencia libre. Parte del artículo de Wikipedia de la persona o el lugar
// y toma su imagen principal, que está en Wikimedia Commons junto a su autor y su licencia.
import { limpiar } from '../noticias/feeds.ts';
import { pedir } from '../red.ts';

export interface Imagen {
  url: string;
  pagina: string;
  descripcion: string;
  autor: string;
  licencia: string;
  licenciaUrl: string | null;
}

export type Buscador = (nombre: string) => Promise<Imagen | null>;

const LIBRE = /^(cc0|cc[- ]by(-sa)?[- ]\d|public domain|pdm|dominio p)/i;
const FOTO = /\.(jpe?g|png|webp|tiff?)$/i;
// Mapas y escudos no sirven como foto de portada.
const DESCARTAR = /flag|bandera|escudo|coat[_ ]of|logo|firma|signature|locator|locati|orthographic/i;

async function consultar(sitio: string, parametros: Record<string, string>) {
  const url = `https://${sitio}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...parametros })}`;
  const respuesta = await pedir(url, { agente: 'lector-noticias/1.0 (proyecto educativo)', limite: 15_000 });
  return (await respuesta.json()) as { query?: { pages?: any[] } };
}

export const buscarImagen: Buscador = async (nombre) => {
  const wiki = await consultar('es.wikipedia.org', { titles: nombre, redirects: '1', prop: 'pageimages|pageprops', piprop: 'name', ppprop: 'disambiguation' });
  const articulo = wiki.query?.pages?.[0];
  const archivo: string | undefined = articulo?.pageimage;
  if (!archivo || articulo.pageprops?.disambiguation !== undefined || !FOTO.test(archivo) || DESCARTAR.test(archivo)) return null;

  const commons = await consultar('commons.wikimedia.org', { titles: `File:${archivo}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960' });
  const info = commons.query?.pages?.[0]?.imageinfo?.[0];
  const datos = info?.extmetadata;
  const licencia = limpiar(datos?.LicenseShortName?.value);
  if (!info?.thumburl || !LIBRE.test(licencia)) return null;
  return {
    url: info.thumburl,
    pagina: info.descriptionurl,
    descripcion: articulo.title,
    autor: limpiar(datos.Artist?.value).slice(0, 120) || 'Autor no indicado',
    licencia,
    licenciaUrl: datos.LicenseUrl?.value ?? null,
  };
};

/** Prueba los nombres en orden. Omite las imágenes que ya usó otra noticia del día. */
export async function primeraImagen(nombres: string[], usadas: Set<string>, buscar: Buscador): Promise<Imagen | null> {
  for (const nombre of nombres.slice(0, 5)) {
    const imagen = await buscar(nombre);
    if (imagen && !usadas.has(imagen.url)) {
      usadas.add(imagen.url);
      return imagen;
    }
  }
  return null;
}
