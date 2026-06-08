// Finds the news of a past day. RSS feeds only carry recent items, so this uses the public
// archives of each outlet: monthly sitemaps, the WordPress API or a paginated RSS feed.
// La Tercera and Cooperativa have no usable archive: BioBioChile and CNN Chile replace them.
import { gunzipSync } from 'node:zlib';
import { parseRss, clean, cleanTitle, type Article, type FeedResult } from './feeds.ts';
import { fetchWithRetry } from '../http.ts';
import { chileTime } from './dates.ts';

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const download = async (url: string) => Buffer.from(await (await fetchWithRetry(url, { timeout: 40_000 })).arrayBuffer());

/** Months ("2026-05") covered by the period. "offset" is for files named after another month. */
function months(from: Date, to: Date, offset = 0): string[] {
  const month = (date: Date) => {
    const [a, m] = chileTime(date).split('-').map(Number);
    return new Date(Date.UTC(a!, m! - 1 + offset, 1)).toISOString().slice(0, 7);
  };
  return [...new Set([month(from), month(to)])];
}

interface Entry {
  link: string;
  modified: Date;
  xml: string;
}

/** Reads the addresses in a sitemap. */
export function readSitemap(xml: string): Entry[] {
  return [...xml.matchAll(/<url>.*?<\/url>/gs)].map(([url]) => ({
    link: clean(url.match(/<loc>(.*?)<\/loc>/s)?.[1]),
    modified: new Date(url.match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? NaN),
    xml: url,
  }));
}

/** ".../trump-llama-a-iran.shtml" -> "Trump llama a iran". Accents and capital letters are lost. */
export function titleFromLink(link: string): string {
  const text = link.replace(/\/$/, '').split('/').pop()!.replace(/\.\w+$/, '').replace(/-/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The sitemap stores the last edit. If that was another day, noon of the publication day is used. */
function publishedDate(day: string, modified: Date): Date {
  return chileTime(modified).startsWith(day) ? modified : new Date(`${day}T16:00:00Z`);
}

/** The title comes in the image, and the image's folder tells the day. */
export function dfArticles(xml: string): Article[] {
  return readSitemap(xml).flatMap(({ link, modified, xml: url }) => {
    const title = cleanTitle(url.match(/<image:title><!\[CDATA\[(.*?)\]\]>/s)?.[1]);
    const day = url.match(/\/artic\/(\d{4})(\d{2})(\d{2})\//)?.slice(1).join('-');
    if (!title || !day) return [];
    return [{ outlet: 'Diario Financiero', title, link, date: publishedDate(day, modified), description: '' }];
  });
}

/** The address carries the day and the title. */
export function bioBioArticles(xml: string): Article[] {
  return readSitemap(xml).flatMap(({ link, modified }) => {
    const day = link.match(/\/noticias\/.*\/(\d{4})\/(\d{2})\/(\d{2})\//)?.slice(1).join('-');
    if (!day) return [];
    return [{ outlet: 'BioBioChile', title: titleFromLink(link), rebuiltTitle: true, link, date: publishedDate(day, modified), description: '' }];
  });
}

/** Only the last edit is known, so the date is approximate. */
export function cnnArticles(xml: string): Article[] {
  return readSitemap(xml).map(({ link, modified }) => ({
    outlet: 'CNN Chile', title: titleFromLink(link), rebuiltTitle: true, link, date: modified, description: '',
  }));
}

async function laNacion(from: Date, to: Date): Promise<Article[]> {
  const local = (f: Date) => chileTime(f).replace(' ', 'T') + ':00';
  const url = `https://www.lanacion.cl/wp-json/wp/v2/posts?after=${local(from)}&before=${local(to)}&per_page=100&_fields=date_gmt,link,title,excerpt`;
  const posts = JSON.parse((await download(url)).toString()) as
    { date_gmt: string; link: string; title: { rendered: string }; excerpt: { rendered: string } }[];
  return posts.map((p) => ({
    outlet: 'La Nación', title: cleanTitle(p.title.rendered), link: p.link,
    date: new Date(`${p.date_gmt}Z`), description: clean(p.excerpt.rendered).slice(0, 500),
  }));
}

/** The feed goes from new to old: the page is found by halving the range, as in a dictionary. */
async function exAnte(from: Date, to: Date): Promise<Article[]> {
  const page = async (n: number) => {
    await sleep(1000); // to avoid overloading the site
    return parseRss((await download(`https://www.ex-ante.cl/feed/?paged=${n}`)).toString(), 'Ex-Ante');
  };
  const oldest = (articles: Article[]) => Math.min(...articles.map((n) => n.date.getTime()));
  const daysAgo = (Date.now() - to.getTime()) / 86_400_000;
  let [low, high] = [1, Math.ceil(daysAgo * 3) + 2]; // the outlet publishes fewer than 30 articles a day
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    let articles: Article[] = [];
    try {
      articles = await page(middle);
    } catch (error) {
      if (!String(error).includes('HTTP 404')) throw error; // 404 = past the last page
    }
    if (articles.length && oldest(articles) > to.getTime()) low = middle + 1;
    else high = middle;
  }
  const all: Article[] = [];
  for (let n = low; n < low + 12; n++) {
    const articles = await page(n);
    all.push(...articles);
    if (!articles.length || oldest(articles) < from.getTime()) break;
  }
  return all;
}

// A monthly sitemap covers several days: it is downloaded only once per run.
const sitemaps = new Map<string, Promise<string>>();

function downloadSitemap(url: string): Promise<string> {
  const cached = sitemaps.get(url);
  if (cached) return cached;
  const fresh = download(url).then((data) => (data[0] === 0x1f ? gunzipSync(data) : data).toString()); // 0x1f = compressed
  sitemaps.set(url, fresh);
  return fresh;
}

async function fromSitemaps(urls: string[], read: (xml: string) => Article[]): Promise<Article[]> {
  return (await Promise.all(urls.map(downloadSitemap))).flatMap(read);
}

/** Reads the 5 archives at once. If one fails, the error is recorded and the others continue. */
export function readArchives(to: Date, hours: number): Promise<FeedResult[]> {
  const from = new Date(to.getTime() - hours * 3_600_000);
  const df = months(from, to).map((m) => `https://www.df.cl/noticias/site/sitemap/sitemap_pags_${m.replace('-', '')}.xml.gz`);
  // BioBioChile keeps May's articles in the June file.
  const bio = months(from, to, 1).map((m) => `https://www.biobiochile.cl/static/sitemap-${m}.xml`);
  const cnn = months(from, to).map((m) => `https://www.cnnchile.com/_files/sitemaps/${m.replace('-', '/')}.xml`);
  const archives: [string, string, () => Promise<Article[]>][] = [
    ['Diario Financiero', df[0]!, () => fromSitemaps(df, dfArticles)],
    ['La Nación', 'https://www.lanacion.cl/wp-json/', () => laNacion(from, to)],
    ['Ex-Ante', 'https://www.ex-ante.cl/feed/', () => exAnte(from, to)],
    ['BioBioChile', bio[0]!, () => fromSitemaps(bio, bioBioArticles)],
    ['CNN Chile', cnn[0]!, () => fromSitemaps(cnn, cnnArticles)],
  ];
  return Promise.all(
    archives.map(async ([outlet, url, read]) => {
      const source = { outlet, url };
      try {
        const articles = (await read()).filter((n) => n.date >= from && n.date <= to);
        return articles.length ? { source, articles } : { source, articles, error: 'no articles for that day' };
      } catch (error) {
        return { source, articles: [], error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}
