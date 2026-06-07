// Busca una foto con licencia libre. Parte del artículo de Wikipedia de la persona o el lugar
// y toma su imagen principal, que está en Wikimedia Commons junto a su autor y su licencia.
import { limpiar } from '../noticias/feeds.ts';
import { nombra, normalizar } from '../noticias/seleccion.ts';
import { pedir } from '../red.ts';

export interface Imagen {
  url: string;
  pagina: string;
  descripcion: string;
  autor: string;
  licencia: string;
  licenciaUrl: string | null;
}

export interface Candidato {
  nombre: string;
  tipo: 'persona' | 'lugar';
}

export type Buscador = (candidato: Candidato) => Promise<Imagen | null>;

const LIBRE = /^(cc0|cc[- ]by(-sa)?[- ]\d|public domain|pdm|dominio p)/i;
const FOTO = /\.(jpe?g|png|webp|tiff?)$/i;
// Los PNG y montajes pesan varios MB. Mapas y escudos no sirven como foto de portada, y las de guerra pueden ser muy crudas.
const DESCARTAR = /\.png$|montage|montaje|collage|flag|bandera|escudo|coat[_ ]of|logo|firma|signature|locator|locati|orthographic|\bmap|mapa|(?<![a-z])war(?![a-z])|guerra|dead|victim|bomb|kill|massacre/i;
// La descripción del artículo debe corresponder a una figura pública, para no confundirla con un homónimo.
const FIGURA_PUBLICA = /pol[ií]tic|president|ministr|canciller|diplom|econom|militar|general|empresari|banquer|secretari|senador|gobernador|papa|pont[ií]fice|monarca|\brey\b|reina|jurista|abogad/i;

let ultima = 0;

async function consultar(sitio: string, parametros: Record<string, string>) {
  const url = `https://${sitio}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...parametros })}`;
  // Wikimedia pide no hacer muchas consultas seguidas.
  await new Promise((listo) => setTimeout(listo, Math.max(0, ultima + 1200 - Date.now())));
  ultima = Date.now();
  const respuesta = await pedir(url, { agente: 'lector-noticias/1.0 (proyecto educativo)', limite: 15_000 });
  return (await respuesta.json()) as { query?: { pages?: any[] } };
}

export const buscarImagen: Buscador = async ({ nombre, tipo }) => {
  const wiki = await consultar('es.wikipedia.org', {
    titles: nombre, redirects: '1', prop: 'pageimages|pageprops|description|coordinates', piprop: 'name', ppprop: 'disambiguation',
  });
  const articulo = wiki.query?.pages?.[0];
  const archivo: string | undefined = articulo?.pageimage;
  if (!archivo || articulo.pageprops?.disambiguation !== undefined || !FOTO.test(archivo) || DESCARTAR.test(archivo)) return null;

  // Wikipedia puede llevar a otro artículo: "Casa Blanca" termina en Casablanca.
  const partes = normalizar(nombre).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !/^(del|los|las)$/.test(p));
  if (!partes.some((p) => nombra(articulo.title ?? '', p))) return null;
  const corresponde = tipo === 'persona' ? FIGURA_PUBLICA.test(articulo.description ?? '') : !!articulo.coordinates?.length;
  if (!corresponde) return null;

  const commons = await consultar('commons.wikimedia.org', { titles: `File:${archivo}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960' });
  const info = commons.query?.pages?.[0]?.imageinfo?.[0];
  const datos = info?.extmetadata;
  const licencia = limpiar(datos?.LicenseShortName?.value);
  if (!info?.thumburl || !LIBRE.test(licencia)) return null;
  return {
    url: info.thumburl.split('?')[0],
    pagina: info.descriptionurl,
    descripcion: articulo.title,
    autor: limpiar(datos.Artist?.value).replace(/^(.+?) \1$/, '$1').replace(/^unknown author$/i, '').slice(0, 120) || 'Autor desconocido',
    licencia: licencia.replace(/^public domain$/i, 'dominio público'),
    licenciaUrl: datos.LicenseUrl?.value ?? null,
  };
};

/** Prueba los candidatos en orden. Omite las imágenes que ya usó otra noticia del día. */
export async function primeraImagen(candidatos: Candidato[], usadas: Set<string>, buscar: Buscador): Promise<Imagen | null> {
  for (const candidato of candidatos.slice(0, 5)) {
    const imagen = await buscar(candidato);
    if (imagen && !usadas.has(imagen.url)) {
      usadas.add(imagen.url);
      return imagen;
    }
  }
  return null;
}
