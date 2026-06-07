// Escrituras del proceso diario.
import type pg from 'pg';
import type { Imagen } from '../imagenes/buscar.ts';
import type { Nota } from '../noticias/feeds.ts';
import { sumarDias } from '../noticias/fechas.ts';
import { transaccion } from './conexion.ts';

export interface Noticia {
  eventoId: number | null; // null = hecho nuevo
  titulo: string;
  resumen: string | null;
  tema: string;
  paises: string[];
  palabras: string[];
  imagen: Imagen | null;
  medios: string[];
  notas: Nota[];
}

export interface HechoAnterior {
  eventoId: number;
  notas: Nota[];
}

/** El Top 5 del día anterior, para reconocer los hechos que continúan. */
export async function hechosDeAyer(pool: pg.Pool, dia: string): Promise<HechoAnterior[]> {
  const { rows } = await pool.query<{ event_id: string; outlet: string; title: string; url: string; description: string | null; published_at: Date }>(
    `select r.event_id, a.outlet, a.title, a.url, a.description, a.published_at
     from daily_rankings r
     join ranking_articles ra on ra.ranking_id = r.id
     join articles a on a.id = ra.article_id
     where r.date = $1 order by r.position, a.id`,
    [sumarDias(dia, -1)],
  );
  const hechos = new Map<number, Nota[]>();
  for (const f of rows) {
    const notas = hechos.get(Number(f.event_id)) ?? [];
    notas.push({ medio: f.outlet, titulo: f.title, enlace: f.url, descripcion: f.description ?? '', fecha: f.published_at });
    hechos.set(Number(f.event_id), notas);
  }
  return [...hechos].map(([eventoId, notas]) => ({ eventoId, notas }));
}

/** Reemplaza las noticias de un día. Repetirlo no duplica nada. */
export async function guardarDia(pool: pg.Pool, dia: string, noticias: Noticia[]): Promise<void> {
  await transaccion(pool, async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('guardar-dia'))");
    await db.query('delete from daily_rankings where date = $1', [dia]);
    for (const [i, n] of noticias.entries()) {
      const eventoId =
        n.eventoId ?? (await db.query<{ id: string }>('insert into events (created_on) values ($1) returning id', [dia])).rows[0]!.id;
      const { rows } = await db.query<{ id: string }>(
        `insert into daily_rankings (event_id, date, position, title, summary, topic, countries, outlet_count, article_count,
           image_url, image_page_url, image_alt, image_author, image_license, image_license_url)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) returning id`,
        [eventoId, dia, i + 1, n.titulo, n.resumen, n.tema, n.paises, n.medios.length, n.notas.length,
          n.imagen?.url, n.imagen?.pagina, n.imagen?.descripcion, n.imagen?.autor, n.imagen?.licencia, n.imagen?.licenciaUrl],
      );
      const rankingId = rows[0]!.id;
      for (const nota of n.notas) {
        await db.query(
          `with nota as (
             insert into articles (url, outlet, title, description, published_at) values ($2, $3, $4, $5, $6)
             on conflict (url) do update set title = excluded.title, description = coalesce(excluded.description, articles.description)
             returning id)
           insert into ranking_articles (ranking_id, article_id) select $1, id from nota on conflict do nothing`,
          [rankingId, nota.enlace, nota.medio, nota.titulo, nota.descripcion || null, nota.fecha],
        );
      }
      for (const [posicion, palabra] of n.palabras.entries()) {
        await db.query(
          `with palabra as (
             insert into keywords (name) values ($2) on conflict (name) do update set name = excluded.name returning id)
           insert into ranking_keywords (ranking_id, keyword_id, position) select $1, id, $3 from palabra on conflict do nothing`,
          [rankingId, palabra, posicion],
        );
      }
    }
    // Hechos que ya no aparecen en ningún día.
    await db.query('delete from events e where not exists (select 1 from daily_rankings r where r.event_id = e.id)');
  });
}

export async function iniciarEjecucion(pool: pg.Pool, dia: string, modelo: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>('insert into job_runs (date, model) values ($1, $2) returning id', [dia, modelo]);
  return rows[0]!.id;
}

export async function terminarEjecucion(
  pool: pg.Pool,
  id: string,
  datos: { estado: 'completo' | 'con avisos' | 'fallido'; avisos: string[]; titulares?: number; usados?: number },
): Promise<void> {
  await pool.query(
    'update job_runs set finished_at = now(), status = $2, warnings = $3, headline_count = $4, used_count = $5 where id = $1',
    [id, datos.estado, datos.avisos, datos.titulares ?? null, datos.usados ?? null],
  );
}
