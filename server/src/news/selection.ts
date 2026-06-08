// Decides which articles matter, which words repeat and which articles cover the same event.
import type { Article } from './feeds.ts';
import * as lists from './word-lists.ts';
import { SETTINGS } from './word-lists.ts';

// ---------- Text ----------

/** "Irán" -> "iran" */
export const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const splitList = (list: string) => list.split(',').map((p) => p.trim()).filter(Boolean);

// Removes the final "s" so that "ataque" and "ataques" are the same word.
const singular = (keyword: string) => (keyword.length > 3 ? keyword.replace(/s$/, '') : keyword);

const toSet = (list: string) => new Set(splitList(list).flatMap((p) => [p, singular(p)]));
const STOP_WORDS = toSet(lists.STOP_WORDS);
const GENERIC = toSet(lists.GENERIC);
const ACTORS = toSet(lists.FREQUENT_ACTORS);

const EQUIVALENCES = lists.EQUIVALENCES.map(
  ([pattern, form]) => [new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'giu'), form] as const,
);

function unify(text: string): string {
  return EQUIVALENCES.reduce((t, [pattern, form]) => t.replace(pattern, form), text);
}

// ---------- 1. Topic filter ----------

function createFinder(list: string) {
  const patterns = splitList(list).map((p) => p.replace(/\*$/, '[a-z]*'));
  const regex = new RegExp(`\\b(?:${patterns.join('|')})\\b`, 'g');
  return (text: string) => [...new Set(normalize(unify(text)).match(regex))];
}
const findInternational = createFinder(lists.INTERNATIONAL);
const findTopics = createFinder(lists.TOPICS);

/**
 * Says whether the article is used and why, so you can review the discarded ones.
 * - International signal: in the title or in the section of the link.
 * - Topic: one word in the title, or two in the description. If the title names two international
 *   actors ("Trump advierte a Cuba"), one in the description is enough.
 */
export function filterArticle(article: Article): { use: boolean; reason: string } {
  const excluded = lists.EXCLUDED_SECTIONS.find((s) => article.link.includes(s));
  if (excluded) return { use: false, reason: `sección excluida: ${excluded}` };

  const section = lists.INTERNATIONAL_SECTIONS.find((s) => article.link.includes(s));
  const actors = findInternational(article.title);
  const international = actors.join(', ') || section;
  const titleTopics = findTopics(article.title);
  const topics = titleTopics.length ? titleTopics : findTopics(article.description);
  const hasTopic = titleTopics.length > 0 || topics.length >= (actors.length >= 2 ? 1 : 2);

  const detail = `internacional: ${international ?? 'no'} | tema: ${topics.join(', ') || 'no'}`;
  if (international && hasTopic) return { use: true, reason: detail };
  if (international) return { use: false, reason: `falta tema claro (${detail})` };
  if (hasTopic) return { use: false, reason: `falta señal internacional en el título (${detail})` };
  return { use: false, reason: `sin señales claras (${detail})` };
}

// ---------- 2. Keywords ----------

/** Returns normalized key -> original form. Includes pairs such as "Consejo de Seguridad". */
export function extractKeywords(originalText: string, withPairs = true): Map<string, string> {
  const text = unify(originalText);
  const keywords = new Map<string, string>();
  let previous: { key: string; start: number; end: number } | undefined;

  for (const m of text.matchAll(/\p{L}[\p{L}\p{N}]*/gu)) {
    const key = singular(normalize(m[0]));
    if (key.length < 2 || STOP_WORDS.has(key) || STOP_WORDS.has(normalize(m[0])) || GENERIC.has(key)) continue;
    const current = { key, start: m.index, end: m.index + m[0].length };
    if (!keywords.has(key)) keywords.set(key, m[0]);
    // Two words in a row, or joined by "de", make a pair.
    if (withPairs && previous && /^( |-| de | del | de la )$/.test(text.slice(previous.end, current.start))) {
      keywords.set(`${previous.key} ${key}`, text.slice(previous.start, current.end));
    }
    previous = current;
  }
  return keywords;
}

export interface KeywordUsage {
  keyword: string;
  outlets: string[];
  articles: Article[];
}

/** Collects, for each word or pair, the articles and outlets that use it. */
function indexKeywords(articles: Article[], isUseful: (p: KeywordUsage) => boolean): KeywordUsage[] {
  const index = new Map<string, KeywordUsage>();
  for (const article of articles) {
    for (const [key, keyword] of extractKeywords(`${article.title}. ${article.description}`)) {
      const entry = index.get(key) ?? { keyword, outlets: [], articles: [] };
      entry.articles.push(article);
      if (!entry.outlets.includes(article.outlet)) entry.outlets.push(article.outlet);
      index.set(key, entry);
    }
  }
  for (const [key, entry] of index) if (!isUseful(entry)) index.delete(key);
  // If "Wall Street" appears as often as "wall", the pair is enough.
  for (const [key, pair] of index) {
    if (!key.includes(' ')) continue;
    for (const single of key.split(' ')) {
      if (index.get(single)?.articles.length === pair.articles.length) index.delete(single);
    }
  }
  return [...index.values()];
}

/** Sorts by number of DISTINCT outlets; the number of articles only breaks ties. */
export function repeatedKeywords(articles: Article[]): KeywordUsage[] {
  return indexKeywords(articles, (p) => p.outlets.length >= 2).sort(
    (a, b) => b.outlets.length - a.outlets.length || b.articles.length - a.articles.length || a.keyword.localeCompare(b.keyword, 'es'),
  );
}

// ---------- 3. Similarity between articles ----------

/** Counts how many articles each word appears in. */
function countArticles(articles: Article[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const article of articles) {
    for (const key of extractKeywords(`${article.title}. ${article.description}`, false).keys()) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

/** From how many articles on a word is so common that it no longer tells events apart. */
const commonThreshold = (total: number) => Math.max(5, total * SETTINGS.commonFraction);

/**
 * Creates a function that compares two articles (0 = nothing in common, 1 = the same).
 * It is the "cosine similarity": rare words weigh more, and title words weigh double.
 */
export function createComparer(articles: Article[]) {
  const counts = countArticles(articles);
  const vectors = new Map<Article, Map<string, number>>();
  for (const article of articles) {
    const inTitle = extractKeywords(article.title, false);
    const vector = new Map<string, number>();
    for (const key of extractKeywords(`${article.title}. ${article.description}`, false).keys()) {
      const n = counts.get(key) ?? 1;
      if (ACTORS.has(key) || n > commonThreshold(articles.length)) continue;
      vector.set(key, Math.log(1 + articles.length / n) * (inTitle.has(key) ? 2 : 1));
    }
    const norm = Math.hypot(...vector.values()) || 1;
    for (const [key, weight] of vector) vector.set(key, weight / norm);
    vectors.set(article, vector);
  }
  return (a: Article, b: Article): number => {
    const [va, vb] = [vectors.get(a)!, vectors.get(b)!];
    const common = [...va.keys()].filter((key) => vb.has(key));
    if (common.length < SETTINGS.sharedWords) return 0;
    return common.reduce((sum, key) => sum + va.get(key)! * vb.get(key)!, 0);
  };
}

type Comparer = ReturnType<typeof createComparer>;

const average = (a: Article[], b: Article[], compare: Comparer) =>
  a.reduce((sum, x) => sum + b.reduce((s, y) => s + compare(x, y), 0), 0) / (a.length * b.length);

/** Two groups can only be joined if more than half of their article pairs have something in common. */
const mostlyAgree = (a: Article[], b: Article[], compare: Comparer) =>
  a.flatMap((x) => b.filter((y) => compare(x, y) > 0)).length > (a.length * b.length) / 2;

// ---------- 4. Groups and Top 5 ----------

export interface Group {
  articles: Article[]; // the first one is the most representative
  outlets: string[];
  keywords: string[];
  latest: Date;
}

/**
 * Sometimes one event fills the papers. Its words are so common that day that they are useless
 * for comparing, so it is detected separately: they are the two most used words, if above the threshold.
 * The second can be a frequent actor if there is no other: "Irán" and "EEUU".
 */
function findMegatopic(articles: Article[]): [string, string] | undefined {
  const common = [...countArticles(articles)]
    .filter(([, n]) => n > commonThreshold(articles.length))
    .sort((x, y) => y[1] - x[1])
    .map(([key]) => key);
  const [a, b] = common.filter((key) => !ACTORS.has(key));
  const second = b ?? common.find((key) => ACTORS.has(key));
  return a && second ? [a, second] : undefined;
}

/** Do more than half of the articles mention all these words? */
function areAbout(articles: Article[], keywords: string[]): boolean {
  const matching = articles.filter((n) => {
    const own = extractKeywords(`${n.title}. ${n.description}`, false);
    return keywords.every((p) => own.has(p));
  }).length;
  return matching > articles.length / 2;
}

/**
 * Joins the two most similar groups, step by step. ALL their articles are compared:
 * this way A does not end up with C just because both resemble B.
 */
export function groupArticles(articles: Article[]): Group[] {
  const compare = createComparer(articles);
  let groups = articles.map((article) => [article]);
  for (;;) {
    let best = { value: SETTINGS.minSimilarity, i: -1, j: -1 };
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const value = average(groups[i]!, groups[j]!, compare);
        if (value > best.value && mostlyAgree(groups[i]!, groups[j]!, compare)) best = { value, i, j };
      }
    }
    if (best.i < 0) break;
    groups[best.i]!.push(...groups[best.j]!);
    groups.splice(best.j, 1);
  }

  // Megatopic articles left in single-outlet groups move to a general group.
  // Angles covered by several outlets (for example, a UN session) stay separate.
  const megatopic = findMegatopic(articles);
  if (megatopic) {
    const general = groups.filter((g) => new Set(g.map((n) => n.outlet)).size === 1 && areAbout(g, megatopic));
    if (general.length) groups = [...groups.filter((g) => !general.includes(g)), general.flat()];
  }
  return groups.map((g) => describeGroup(g, compare)).sort(compareGroups);
}

/** The group's 8 most repeated words. Pairs only count if they look like proper names. */
function groupKeywords(articles: Article[]): string[] {
  const isUseful = (p: KeywordUsage) => !/[ -]/.test(p.keyword) || /^\p{Lu}.*[ -]\p{Lu}[^ -]*$/u.test(p.keyword);
  return indexKeywords(articles, isUseful)
    .sort((a, b) => b.articles.length - a.articles.length)
    .slice(0, 8)
    .map((p) => p.keyword);
}

function describeGroup(articles: Article[], compare: Comparer): Group {
  const keywords = groupKeywords(articles);
  // The best title for the group has many of its keywords and little else.
  const keys = new Set(keywords.flatMap((p) => [...extractKeywords(p, false).keys()]));
  const score = (n: Article) => {
    const hits = [...extractKeywords(n.title, false).keys()].filter((c) => keys.has(c)).length;
    return hits / Math.sqrt(n.title.split(' ').length) + average([n], articles, compare);
  };
  return {
    articles: [...articles].sort((a, b) => score(b) - score(a)),
    outlets: [...new Set(articles.map((n) => n.outlet))],
    keywords,
    latest: new Date(Math.max(...articles.map((n) => n.date.getTime()))),
  };
}

/** More distinct outlets, then more articles, then the most recent. */
const compareGroups = (a: Group, b: Group) =>
  b.outlets.length - a.outlets.length || b.articles.length - a.articles.length || b.latest.getTime() - a.latest.getTime();

/** Takes the first 5 groups, with a maximum for the megatopic so it does not fill the Top 5. */
export function pickTop(groups: Group[], limit = 5): Group[] {
  const megatopic = findMegatopic(groups.flatMap((g) => g.articles));
  let megatopicCount = 0;
  const chosen = groups.filter((group) => {
    if (!megatopic || !areAbout(group.articles, [megatopic[0]])) return true;
    return ++megatopicCount <= SETTINGS.maxPerMegatopic;
  });
  return chosen.slice(0, limit);
}

/**
 * Does this group continue an event from yesterday? Yes, if they share an article or at least
 * 3 keywords (not counting frequent actors, such as Trump).
 */
export function isRepeated(group: Group, yesterdayGroups: Article[][]): boolean {
  const keysOf = (keywords: string[]) =>
    [...extractKeywords(keywords.join('. '), false).keys()].filter((c) => !ACTORS.has(c));
  const links = new Set(group.articles.map((n) => n.link));
  const keys = new Set(keysOf(group.keywords));
  return yesterdayGroups.some(
    (yesterday) =>
      yesterday.some((n) => links.has(n.link)) ||
      keysOf(groupKeywords(yesterday)).filter((c) => keys.has(c)).length >= 3,
  );
}

/** Does the text name this, with whole words? "petrolera" does not name Petro. */
export function mentions(text: string, name: string): boolean {
  const keywords = (t: string) => ` ${normalize(t).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return keywords(name).trim() !== '' && keywords(text).includes(keywords(name));
}
