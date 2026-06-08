import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createApp } from '../src/api/app.ts';
import { migrar } from '../src/db/migrate.ts';
import type { Candidate, Image } from '../src/images/search.ts';
import { processDay } from '../src/jobs/process-day.ts';
import type { Model } from '../src/llm/model.ts';
import type { Article, FeedResult } from '../src/news/feeds.ts';
import { testDatabase } from './database.ts';

const MONDAY = new Date('2026-03-09T20:00:00Z');
const TUESDAY = new Date('2026-03-10T20:00:00Z');
let n = 0;
const article = (outlet: string, title: string, description: string, date: Date): Article => ({
  outlet, title, description, date, link: `https://ejemplo.cl/mundo/${++n}`,
});
const feed = (...articles: Article[]): FeedResult => ({ source: { outlet: articles[0]!.outlet, url: 'x' }, articles });
const hormuz = (date: Date) => [
  article('A', 'Irán amenaza con cerrar el estrecho de Ormuz a petroleros', 'Sube el petróleo tras la amenaza', date),
  article('B', 'Petroleros evitan el estrecho de Ormuz por amenaza de Irán', 'El petróleo sube 4%', date),
];
const japan = (date: Date) => article('C', 'Japón aprueba presupuesto récord de defensa', 'El parlamento votó a favor del gasto militar', date);

const model: Model = {
  name: 'mock',
  async generate(_i, text) {
    const isHormuz = text.includes('Ormuz');
    return JSON.stringify({
      title: 'otro título', summary: isHormuz ? 'Irán amenaza con cerrar Ormuz y el petróleo sube 4% en los mercados.' : 'El parlamento de Japón aprobó un gasto militar récord.',
      keywords: isHormuz ? ['Irán', 'Ormuz', 'petróleo'] : ['Japón', 'defensa'], topic: isHormuz ? 'energy' : 'politics',
      countries: isHormuz ? ['Irán'] : ['Japón'], people: [], places: isHormuz ? ['Ormuz'] : [],
    });
  },
};
const photo: Image = { url: 'https://upload.wikimedia.org/a.jpg', pageUrl: 'https://commons.wikimedia.org/a', description: 'Ormuz', author: 'Ana', license: 'CC BY 4.0', licenseUrl: null };
const search = async ({ name }: Candidate) => (name === 'Ormuz' ? photo : null);

let pool: pg.Pool;
let close: () => Promise<void>;
const dependencies = () => ({ pool, model, search, log: () => {} });
const api = () => request(createApp(pool));
const count = async (table: string) => (await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n;

beforeAll(async () => {
  ({ pool, close } = await testDatabase());
  await processDay([feed(...hormuz(MONDAY)), feed(japan(MONDAY))], MONDAY, dependencies());
});
afterAll(() => close());

test('migrations can be repeated', async () => {
  expect(await migrar(pool)).toEqual([]);
});

test('returns the stories of the day, sorted and complete', async () => {
  const { body } = await api().get('/api/news').expect(200);
  expect(body.date).toBe('2026-03-09');
  expect(body.items).toHaveLength(2);
  expect(body.items[0]).toMatchObject({
    position: 1, outletCount: 2, topic: 'energy', keywords: ['Irán', 'Ormuz', 'petróleo'], image: { author: 'Ana', license: 'CC BY 4.0' },
  });
  expect(body.items[0].articles).toHaveLength(2);
  expect(body.items[1].image).toBeNull();
});

test('repeating the same day duplicates nothing', async () => {
  const before = await Promise.all(['events', 'daily_rankings', 'keywords'].map(count));
  await processDay([feed(...hormuz(MONDAY)), feed(japan(MONDAY))], MONDAY, dependencies());
  expect(await Promise.all(['events', 'daily_rankings', 'keywords'].map(count))).toEqual(before);
});

test('an event that continues the next day keeps its identity, and an outlet that is down does not stop the process', async () => {
  const down: FeedResult = { source: { outlet: 'D', url: 'x' }, articles: [], error: 'HTTP 500' };
  const { warnings } = await processDay([feed(...hormuz(TUESDAY)), down], TUESDAY, dependencies());
  expect(warnings).toEqual(['D: HTTP 500']);
  const { body } = await api().get('/api/news?date=2026-03-10').expect(200);
  const detail = await api().get(`/api/news/${body.items[0].id}`).expect(200);
  expect(detail.body.otherDays).toMatchObject([{ date: '2026-03-09' }]);
});

test('with no news, it fails and keeps what was saved', async () => {
  const before = await count('daily_rankings');
  await expect(processDay([feed(article('A', 'Gana Colo Colo', '', TUESDAY))], TUESDAY, dependencies())).rejects.toThrow(/No international news/);
  expect(await count('daily_rankings')).toBe(before);
  expect((await pool.query("select status from job_runs order by id desc limit 1")).rows[0].status).toBe('failed');
});

test('if the model fails, it saves the outlet\'s description', async () => {
  const broken: Model = { name: 'broken', generate: async () => 'this is not JSON' };
  const day = new Date('2026-03-20T20:00:00Z');
  const { stories, warnings } = await processDay([feed(japan(day))], day, { ...dependencies(), model: broken });
  expect(stories[0]!.summary).toBe('El parlamento votó a favor del gasto militar');
  expect(warnings).toHaveLength(1);
});

test('the archive is paginated and filtered by keyword', async () => {
  const all = await api().get('/api/news/archive').expect(200);
  expect(all.body).toMatchObject({ page: 1, pages: 1, total: 4 });
  expect(all.body.items[0].date).toBe('2026-03-20');
  const filtered = await api().get('/api/news/archive').query({ keyword: 'Ormuz' }).expect(200);
  expect(filtered.body.total).toBe(2);
});

test('trending counts stories', async () => {
  const { body } = await api().get('/api/keywords/trending').expect(200);
  expect(body.items[0]).toEqual({ keyword: 'Irán', count: 2 });
});

test('rejects invalid input and unknown routes', async () => {
  await api().get('/api/news?date=ayer').expect(400);
  await api().get('/api/news/archive?page=0').expect(400);
  await api().get('/api/news/abc').expect(400);
  await api().get('/api/news/999999').expect(404);
  await api().get('/api/nada').expect(404);
});
