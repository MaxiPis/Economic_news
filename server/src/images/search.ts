// Finds a photo with a free license. It starts from the Wikipedia article of the person or place
// and takes its main image, which is on Wikimedia Commons with its author and license.
import { clean } from '../news/feeds.ts';
import { mentions, normalize } from '../news/selection.ts';
import { fetchWithRetry } from '../http.ts';

export interface Image {
  url: string;
  pageUrl: string;
  description: string;
  author: string;
  license: string;
  licenseUrl: string | null;
}

export interface Candidate {
  name: string;
  type: 'person' | 'place';
}

export type ImageFinder = (candidate: Candidate) => Promise<Image | null>;

const FREE = /^(cc0|cc[- ]by(-sa)?[- ]\d|public domain|pdm|dominio p)/i;
const PHOTO = /\.(jpe?g|png|webp|tiff?)$/i;
// PNG files and montages weigh several MB. Maps and coats of arms do not work as cover photos, and war photos can be too graphic.
const DISCARD = /\.png$|montage|montaje|collage|flag|bandera|escudo|coat[_ ]of|logo|firma|signature|locator|locati|orthographic|\bmap|mapa|(?<![a-z])war(?![a-z])|guerra|dead|victim|bomb|kill|massacre/i;
// The article's description must match a public figure, to avoid confusing them with a namesake.
const PUBLIC_FIGURE = /pol[ií]tic|president|ministr|canciller|diplom|econom|militar|general|empresari|banquer|secretari|senador|gobernador|papa|pont[ií]fice|monarca|\brey\b|reina|jurista|abogad/i;

let latest = 0;

async function queryApi(site: string, params: Record<string, string>) {
  const url = `https://${site}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`;
  // Wikimedia asks not to send many requests in a row.
  await new Promise((done) => setTimeout(done, Math.max(0, latest + 1200 - Date.now())));
  latest = Date.now();
  const response = await fetchWithRetry(url, { userAgent: 'news-reader/1.0 (educational project)', timeout: 15_000 });
  return (await response.json()) as { query?: { pages?: any[] } };
}

export const findImage: ImageFinder = async ({ name, type }) => {
  const wiki = await queryApi('es.wikipedia.org', {
    titles: name, redirects: '1', prop: 'pageimages|pageprops|description|coordinates', piprop: 'name', ppprop: 'disambiguation',
  });
  const page = wiki.query?.pages?.[0];
  const file: string | undefined = page?.pageimage;
  if (!file || page.pageprops?.disambiguation !== undefined || !PHOTO.test(file) || DISCARD.test(file)) return null;

  // Wikipedia can lead to a different article: "Casa Blanca" ends up at Casablanca.
  const parts = normalize(name).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !/^(del|los|las)$/.test(p));
  if (!parts.some((p) => mentions(page.title ?? '', p))) return null;
  const matches = type === 'person' ? PUBLIC_FIGURE.test(page.description ?? '') : !!page.coordinates?.length;
  if (!matches) return null;

  const commons = await queryApi('commons.wikimedia.org', { titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960' });
  const info = commons.query?.pages?.[0]?.imageinfo?.[0];
  const data = info?.extmetadata;
  const license = clean(data?.LicenseShortName?.value);
  if (!info?.thumburl || !FREE.test(license)) return null;
  return {
    url: info.thumburl.split('?')[0],
    pageUrl: info.descriptionurl,
    description: page.title,
    author: clean(data.Artist?.value).replace(/^(.+?) \1$/, '$1').replace(/^unknown author$/i, '').slice(0, 120) || 'Autor desconocido',
    license: license.replace(/^public domain$/i, 'dominio público'),
    licenseUrl: data.LicenseUrl?.value ?? null,
  };
};

/** Tries the candidates in order. Skips images already used by another story of the day. */
export async function firstImage(candidates: Candidate[], used: Set<string>, search: ImageFinder): Promise<Image | null> {
  for (const candidate of candidates.slice(0, 5)) {
    const image = await search(candidate);
    if (image && !used.has(image.url)) {
      used.add(image.url);
      return image;
    }
  }
  return null;
}
