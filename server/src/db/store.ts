// Writes of the daily process.
import type pg from 'pg';
import type { Image } from '../images/search.ts';
import type { Article } from '../news/feeds.ts';
import { addDays } from '../news/dates.ts';
import { transaction } from './connection.ts';

export interface Story {
  eventId: number | null; // null = new event
  title: string;
  summary: string | null;
  topic: string;
  countries: string[];
  keywords: string[];
  image: Image | null;
  outlets: string[];
  articles: Article[];
}

export interface PreviousEvent {
  eventId: number;
  articles: Article[];
}

/** The previous day's Top 5, to recognize the events that continue. */
export async function yesterdayEvents(pool: pg.Pool, day: string): Promise<PreviousEvent[]> {
  const { rows } = await pool.query<{ event_id: string; outlet: string; title: string; url: string; description: string | null; published_at: Date }>(
    `select r.event_id, a.outlet, a.title, a.url, a.description, a.published_at
     from daily_rankings r
     join ranking_articles ra on ra.ranking_id = r.id
     join articles a on a.id = ra.article_id
     where r.date = $1 order by r.position, a.id`,
    [addDays(day, -1)],
  );
  const events = new Map<number, Article[]>();
  for (const f of rows) {
    const articles = events.get(Number(f.event_id)) ?? [];
    articles.push({ outlet: f.outlet, title: f.title, link: f.url, description: f.description ?? '', date: f.published_at });
    events.set(Number(f.event_id), articles);
  }
  return [...events].map(([eventId, articles]) => ({ eventId, articles }));
}

/** Replaces the stories of a day. Repeating it duplicates nothing. */
export async function saveDay(pool: pg.Pool, day: string, stories: Story[]): Promise<void> {
  await transaction(pool, async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('save-day'))");
    await db.query('delete from daily_rankings where date = $1', [day]);
    for (const [i, n] of stories.entries()) {
      const eventId =
        n.eventId ?? (await db.query<{ id: string }>('insert into events (created_on) values ($1) returning id', [day])).rows[0]!.id;
      const { rows } = await db.query<{ id: string }>(
        `insert into daily_rankings (event_id, date, position, title, summary, topic, countries, outlet_count, article_count,
           image_url, image_page_url, image_alt, image_author, image_license, image_license_url)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) returning id`,
        [eventId, day, i + 1, n.title, n.summary, n.topic, n.countries, n.outlets.length, n.articles.length,
          n.image?.url, n.image?.pageUrl, n.image?.description, n.image?.author, n.image?.license, n.image?.licenseUrl],
      );
      const rankingId = rows[0]!.id;
      for (const article of n.articles) {
        await db.query(
          `with article as (
             insert into articles (url, outlet, title, description, published_at) values ($2, $3, $4, $5, $6)
             on conflict (url) do update set title = excluded.title, description = coalesce(excluded.description, articles.description)
             returning id)
           insert into ranking_articles (ranking_id, article_id) select $1, id from article on conflict do nothing`,
          [rankingId, article.link, article.outlet, article.title, article.description || null, article.date],
        );
      }
      for (const [position, keyword] of n.keywords.entries()) {
        await db.query(
          `with keyword as (
             insert into keywords (name) values ($2) on conflict (name) do update set name = excluded.name returning id)
           insert into ranking_keywords (ranking_id, keyword_id, position) select $1, id, $3 from keyword on conflict do nothing`,
          [rankingId, keyword, position],
        );
      }
    }
    // Events that no longer appear on any day.
    await db.query('delete from events e where not exists (select 1 from daily_rankings r where r.event_id = e.id)');
  });
}

export async function startRun(pool: pg.Pool, day: string, model: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>('insert into job_runs (date, model) values ($1, $2) returning id', [day, model]);
  return rows[0]!.id;
}

export async function finishRun(
  pool: pg.Pool,
  id: string,
  data: { status: 'completed' | 'completed_with_warnings' | 'failed'; warnings: string[]; headlines?: number; used?: number },
): Promise<void> {
  await pool.query(
    'update job_runs set finished_at = now(), status = $2, warnings = $3, headline_count = $4, used_count = $5 where id = $1',
    [id, data.status, data.warnings, data.headlines ?? null, data.used ?? null],
  );
}
