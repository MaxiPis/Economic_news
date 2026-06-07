// Lecturas de la API.
import type pg from 'pg';

const CAMPOS = `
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

/** Las 5 noticias de un día. Sin fecha, las del último día guardado. */
export async function noticiasDelDia(pool: pg.Pool, dia?: string) {
  const { rows } = await pool.query(
    `select ${CAMPOS} from daily_rankings r
     where r.date = coalesce($1::date, (select max(date) from daily_rankings)) order by r.position`,
    [dia ?? null],
  );
  return { date: rows[0]?.date ?? dia ?? null, items: rows };
}

export async function noticia(pool: pg.Pool, id: number) {
  const { rows } = await pool.query(
    `select ${CAMPOS}, coalesce((select json_agg(json_build_object('id', o.id::int, 'date', o.date, 'title', o.title) order by o.date desc)
       from daily_rankings o where o.event_id = r.event_id and o.id <> r.id), '[]') as "otherDays"
     from daily_rankings r where r.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Todas las noticias guardadas, de la más nueva a la más antigua. */
export async function archivo(pool: pg.Pool, opciones: { pagina: number; cantidad: number; palabra?: string }) {
  const filtro = `($1::text is null or exists (
    select 1 from ranking_keywords rk join keywords k on k.id = rk.keyword_id where rk.ranking_id = r.id and k.name = $1))`;
  const palabra = opciones.palabra ?? null;
  const total = await pool.query<{ n: number }>(`select count(*)::int as n from daily_rankings r where ${filtro}`, [palabra]);
  const { rows } = await pool.query(
    `select ${CAMPOS} from daily_rankings r where ${filtro} order by r.date desc, r.position limit $2 offset $3`,
    [palabra, opciones.cantidad, (opciones.pagina - 1) * opciones.cantidad],
  );
  return { page: opciones.pagina, pages: Math.max(1, Math.ceil(total.rows[0]!.n / opciones.cantidad)), total: total.rows[0]!.n, items: rows };
}

/** Palabras clave que aparecen en más noticias durante los últimos días guardados. */
export async function tendencias(pool: pg.Pool, dias: number, limite = 10) {
  const { rows } = await pool.query(
    `select k.name as keyword, count(*)::int as count
     from ranking_keywords rk join keywords k on k.id = rk.keyword_id join daily_rankings r on r.id = rk.ranking_id
     where r.date > (select max(date) from daily_rankings) - $1::int
     group by k.name order by count desc, k.name limit $2`,
    [dias, limite],
  );
  return { days: dias, items: rows };
}
