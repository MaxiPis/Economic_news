// The process for one day: choose the stories, summarize them, find images and save.
import type pg from 'pg';
import { type Story, saveDay, yesterdayEvents, startRun, finishRun } from '../db/store.ts';
import { type ImageFinder, type Candidate, type Image, firstImage } from '../images/search.ts';
import type { Model } from '../llm/model.ts';
import { type Analysis, analyze } from '../llm/summarize.ts';
import { analyzeWithoutModel } from '../llm/fallback.ts';
import type { Article, FeedResult } from '../news/feeds.ts';
import { recentUnique } from '../news/feeds.ts';
import { chileDay } from '../news/dates.ts';
import { SETTINGS } from '../news/word-lists.ts';
import { type Group, groupArticles, pickTop, isRepeated, filterArticle, mentions } from '../news/selection.ts';

export interface Dependencies {
  pool: pg.Pool;
  model: Model | null;
  search: ImageFinder;
  log?: (message: string) => void;
}

/** An article with its original title first; those rebuilt from the link go last. */
const sortArticles = (group: Group) =>
  [...group.articles].sort((a, b) => Number(!!a.rebuiltTitle) - Number(!!b.rebuiltTitle));

/**
 * People and places to look for a photo, only if they are in the main title or in two other headlines.
 * This way a story is not illustrated with someone who is barely mentioned.
 */
export function imageCandidates(a: Analysis, articles: Article[]): Candidate[] {
  const isProminent = (name: string) =>
    mentions(a.title, name) || articles.filter((n) => mentions(n.title, name)).length >= 2;
  return [
    ...a.people.filter((p) => isProminent(p) || isProminent(p.split(' ').at(-1)!)).map((name): Candidate => ({ name, type: 'person' })),
    ...a.places.filter(isProminent).map((name): Candidate => ({ name, type: 'place' })),
  ];
}

export async function processDay(feeds: FeedResult[], now: Date, { pool, model, search, log = console.log }: Dependencies) {
  const day = chileDay(now);
  const run = await startRun(pool, day, model?.name ?? 'none');
  const warnings: string[] = [];
  const warn = (message: string) => {
    warnings.push(message);
    log(`  Warning: ${message}`);
  };
  try {
    for (const f of feeds) if (f.error) warn(`${f.source.outlet}: ${f.error}`);
    const recent = recentUnique(feeds.flatMap((f) => f.articles), now, SETTINGS.hours);
    const used = recent.filter((n) => filterArticle(n).use);
    // A title rebuilt from the link is hard to read: it is only useful if another outlet covers the same event.
    const groups = groupArticles(used).filter((g) => g.outlets.length > 1 || g.articles.some((n) => !n.rebuiltTitle));
    const top = pickTop(groups);
    // With no stories nothing is saved, so a day that was already fine is not erased.
    if (!top.length) throw new Error('No international news found. The database was not changed.');

    const yesterday = await yesterdayEvents(pool, day);
    const stories: Story[] = [];
    const usedPhotos = new Set<string>();
    for (const group of top) {
      const articles = sortArticles(group);
      let analysis: Analysis | null = null;
      // With a single headline and no description, the model would have to make things up.
      if (model && (articles.length > 1 || articles[0]!.description)) {
        try {
          analysis = await analyze(model, articles);
        } catch (error) {
          warn(`no model summary for "${articles[0]!.title}": ${error instanceof Error ? error.message : error}`);
        }
      }
      analysis ??= analyzeWithoutModel(articles, group.keywords);
      let image: Image | null = null;
      try {
        image = await firstImage(imageCandidates(analysis, articles), usedPhotos, search);
      } catch (error) {
        warn(`no photo for "${articles[0]!.title}": ${error instanceof Error ? error.message : error}`);
      }
      const continuing = yesterday.find((h) => isRepeated(group, [h.articles]) && !stories.some((n) => n.eventId === h.eventId));
      stories.push({
        eventId: continuing?.eventId ?? null,
        title: analysis.title,
        summary: analysis.summary || null,
        topic: analysis.topic,
        countries: analysis.countries,
        keywords: analysis.keywords.length ? analysis.keywords : group.keywords.slice(0, 4),
        image,
        outlets: group.outlets,
        articles,
      });
      log(`  ${stories.length}. ${stories.at(-1)!.title} (${group.outlets.length} outlets)`);
    }
    await saveDay(pool, day, stories);
    await finishRun(pool, run, { status: warnings.length ? 'completed_with_warnings' : 'completed', warnings, headlines: recent.length, used: used.length });
    return { day, stories, warnings };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finishRun(pool, run, { status: 'failed', warnings: [...warnings, message] }).catch(() => {});
    throw error;
  }
}
