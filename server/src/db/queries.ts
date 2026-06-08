// API reads.
import type pg from 'pg';

const FIELDS = `
  r.id::int, r.date, r.position, r.title, r.summary, r.topic, r.countries,
  r.outlet_count as "outletCount", r.article_count as "articleCount",
  case when r.image_url is null then null else json_build_object(
    'url', r.image_url, 'pageUrl', r.image_page_url, 'alt', r.image_alt,
    'author', r.image_author, 'license', r.image_license, 'licenseUrl', r.image_license_url) end as image,
  coalesce((select json_agg(k.name order by rk.position)
    from ranking_keywords rk join keywords k on k.id = rk.keyword_id where rk.ranking_id = r.id), '[]') as keywords,
  (select json_agg(json_build_object('outlet', a.outlet, 'title', a.title, 'url', a.url, 'publishedAt', a.published_at)
      order by a.published_at desc)
    from ranking_articles ra join articles a on a.id = ra.article_id where ra.ranking_id = r.id) as articles`;

/** The 5 stories of a day. Without a date, those of the last saved day. */
export async function storiesOfDay(pool: pg.Pool, day?: string) {
  const { rows } = await pool.query(
    `select ${FIELDS} from daily_rankings r
     where r.date = coalesce($1::date, (select max(date) from daily_rankings)) order by r.position`,
    [day ?? null],
  );
  return { date: rows[0]?.date ?? day ?? null, items: rows };
}

export async function story(pool: pg.Pool, id: number) {
  const { rows } = await pool.query(
    `select ${FIELDS}, coalesce((select json_agg(json_build_object('id', o.id::int, 'date', o.date, 'title', o.title) order by o.date desc)
       from daily_rankings o where o.event_id = r.event_id and o.id <> r.id), '[]') as "otherDays"
     from daily_rankings r where r.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Every saved story, from newest to oldest. */
export async function archive(pool: pg.Pool, options: { page: number; limit: number; keyword?: string }) {
  const filter = `($1::text is null or exists (
    select 1 from ranking_keywords rk join keywords k on k.id = rk.keyword_id where rk.ranking_id = r.id and k.name = $1))`;
  const keyword = options.keyword ?? null;
  const total = await pool.query<{ n: number }>(`select count(*)::int as n from daily_rankings r where ${filter}`, [keyword]);
  const { rows } = await pool.query(
    `select ${FIELDS} from daily_rankings r where ${filter} order by r.date desc, r.position limit $2 offset $3`,
    [keyword, options.limit, (options.page - 1) * options.limit],
  );
  return { page: options.page, pages: Math.max(1, Math.ceil(total.rows[0]!.n / options.limit)), total: total.rows[0]!.n, items: rows };
}

/** Keywords that appear in the most stories over the last saved days. */
export async function trending(pool: pg.Pool, days: number, limit = 10) {
  const { rows } = await pool.query(
    `select k.name as keyword, count(*)::int as count
     from ranking_keywords rk join keywords k on k.id = rk.keyword_id join daily_rankings r on r.id = rk.ranking_id
     where r.date > (select max(date) from daily_rankings) - $1::int
     group by k.name order by count desc, k.name limit $2`,
    [days, limit],
  );
  return { days: days, items: rows };
}
