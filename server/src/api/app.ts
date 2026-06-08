import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type pg from 'pg';
import { z } from 'zod';
import { archive, story, storiesOfDay, trending } from '../db/queries.ts';

const PER_PAGE = 4;
const Day = z.object({ date: z.iso.date().optional() });
const Id = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const Archive = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1), keyword: z.string().trim().min(1).max(60).optional() });
const Trending = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/** Creates the application. "web" is the folder with the built site. */
export function createApp(pool: pg.Pool, web?: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org'], 'upgrade-insecure-requests': null },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'public, max-age=60');
    next();
  });
  api.get('/health', async (_req, res) => {
    await pool.query('select 1');
    res.set('Cache-Control', 'no-store').json({ ok: true });
  });
  api.get('/news', async (req, res) => {
    res.json(await storiesOfDay(pool, Day.parse(req.query).date));
  });
  api.get('/news/archive', async (req, res) => {
    const { page, keyword } = Archive.parse(req.query);
    res.json(await archive(pool, { page: page, limit: PER_PAGE, keyword: keyword }));
  });
  api.get('/news/:id', async (req, res) => {
    const found = await story(pool, Id.parse(req.params).id);
    if (found) res.json(found);
    else res.status(404).json({ error: 'That story does not exist.' });
  });
  api.get('/keywords/trending', async (req, res) => {
    res.json(await trending(pool, Trending.parse(req.query).days));
  });
  api.use((_req, res) => {
    res.status(404).json({ error: 'That route does not exist.' });
  });
  app.use('/api', api);

  if (web && existsSync(join(web, 'index.html'))) {
    app.use('/assets', express.static(join(web, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(web, { index: false }));
    // Site addresses, such as /noticias, are resolved by React.
    app.get('/{*path}', (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(join(web, 'index.html'));
    });
  }

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    res.set('Cache-Control', 'no-store');
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'The request parameters are not valid.' });
    } else if (error.status >= 400 && error.status < 500) {
      res.status(error.status).json({ error: 'The request could not be handled.' });
    } else {
      console.error(error);
      res.status(500).json({ error: 'Something failed on the server.' });
    }
  };
  app.use(handleError);
  return app;
}
