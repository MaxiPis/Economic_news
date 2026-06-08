// Downloads the RSS feeds and converts each article to a common format.
import { XMLParser } from 'fast-xml-parser';
import { decodeHTML } from 'entities';
import { fetchWithRetry } from '../http.ts';

export interface Source {
  outlet: string;
  url: string;
}

export interface Article {
  outlet: string;
  title: string;
  link: string;
  date: Date;
  description: string;
  rebuiltTitle?: boolean; // the title came from the link: it has no accents or capital letters
}

// Two feeds with the same "outlet" count as a single outlet.
export const SOURCES: Source[] = [
  { outlet: 'Diario Financiero', url: 'https://www.df.cl/noticias/site/list/port/rss.xml' },
  { outlet: 'La Tercera', url: 'https://www.latercera.com/arc/outboundfeeds/rss/category/mundo/?outputType=xml' },
  { outlet: 'La Tercera', url: 'https://www.latercera.com/arc/outboundfeeds/rss/category/pulso/?outputType=xml' },
  { outlet: 'La Nación', url: 'https://www.lanacion.cl/feed/' },
  // rss_2 is the World section and rss_6 is Economy.
  { outlet: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss_2___1.xml' },
  { outlet: 'Cooperativa', url: 'https://www.cooperativa.cl/noticias/site/tax/port/all/rss_6___1.xml' },
  { outlet: 'Ex-Ante', url: 'https://www.ex-ante.cl/feed/' },
];

const DESCRIPTION_LENGTH = 500;

// processEntities: false because clean() translates the entities (&amp;, &#8230;).
const xmlParser = new XMLParser({
  parseTagValue: false,
  processEntities: false,
  isArray: (name) => name === 'item',
});

/** Removes HTML tags, entities, invisible characters and filler phrases. */
export function clean(value: unknown): string {
  const html = typeof value === 'string' ? value : '';
  return decodeHTML(decodeHTML(html).replace(/<[^>]+>/g, ' '))
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/Lee la nota completa en .*$/s, '')
    .replace(/(The post|La entrada) .* (appeared first|se publicó primero|aparece primero).*$/s, '')
    .replace(/\[…\]/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Removes labels at the start, such as "VIDEO:" or "Ahora en DF |". */
export const cleanTitle = (value: unknown) =>
  clean(value).replace(/^(?:videos?|fotos?|audios?|en vivo|minuto a minuto|ahora en df|df am|punto aparte)\s*[:|]\s*/i, '');

function shorten(text: string): string {
  if (text.length <= DESCRIPTION_LENGTH) return text;
  return text.slice(0, DESCRIPTION_LENGTH).replace(/\s+\S*$/, '') + '…';
}

/** Converts the XML of an RSS feed into articles. Skips those without a title, link or date. */
export function parseRss(xml: string, outlet: string): Article[] {
  const channel = xmlParser.parse(xml)?.rss?.channel;
  if (!channel) throw new Error('the response is not an RSS feed');
  const items: Record<string, unknown>[] = channel.item ?? [];
  return items
    .map((item) => ({
      outlet,
      title: cleanTitle(item.title),
      link: clean(item.link),
      date: new Date(clean(item.pubDate)),
      // Cooperativa puts the whole article in "description" and the standfirst in "descent".
      description: shorten(clean(item.descent) || clean(item.description)),
    }))
    .filter((n) => n.title && /^https?:\/\//.test(n.link) && !Number.isNaN(n.date.getTime()));
}

async function download(source: Source): Promise<Article[]> {
  return parseRss(await (await fetchWithRetry(source.url)).text(), source.outlet);
}

export interface FeedResult {
  source: Source;
  articles: Article[];
  error?: string;
}

/** Reads all the feeds at once. If one fails, the error is recorded and the others continue. */
export function readFeeds(sources: Source[] = SOURCES): Promise<FeedResult[]> {
  return Promise.all(
    sources.map(async (source) => {
      try {
        const articles = await download(source);
        return articles.length ? { source, articles } : { source, articles, error: 'the feed was empty' };
      } catch (error) {
        return { source, articles: [], error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

/** Keeps the recent articles and removes repeated links. */
export function recentUnique(articles: Article[], now: Date, hours: number): Article[] {
  const limit = now.getTime() - hours * 3_600_000;
  const byLink = new Map<string, Article>();
  for (const article of articles) {
    if (article.date.getTime() >= limit && !byLink.has(article.link)) byLink.set(article.link, article);
  }
  return [...byLink.values()];
}
