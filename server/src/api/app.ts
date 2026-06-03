import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type pg from 'pg';
import { z } from 'zod';
import { archivo, noticia, noticiasDelDia, tendencias } from '../db/consultas.ts';

const POR_PAGINA = 4;
const Dia = z.object({ date: z.iso.date().optional() });
const Id = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const Archivo = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1), keyword: z.string().trim().min(1).max(60).optional() });
const Tendencias = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/** Crea la aplicación. "web" es la carpeta con la página ya compilada. */
export function crearApp(pool: pg.Pool, web?: string) {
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
    res.json(await noticiasDelDia(pool, Dia.parse(req.query).date));
  });
  api.get('/news/archive', async (req, res) => {
    const { page, keyword } = Archivo.parse(req.query);
    res.json(await archivo(pool, { pagina: page, cantidad: POR_PAGINA, palabra: keyword }));
  });
  api.get('/news/:id', async (req, res) => {
    const encontrada = await noticia(pool, Id.parse(req.params).id);
    if (encontrada) res.json(encontrada);
    else res.status(404).json({ error: 'No existe esa noticia.' });
  });
  api.get('/keywords/trending', async (req, res) => {
    res.json(await tendencias(pool, Tendencias.parse(req.query).days));
  });
  api.use((_req, res) => {
    res.status(404).json({ error: 'No existe esa ruta.' });
  });
  app.use('/api', api);

  if (web && existsSync(join(web, 'index.html'))) {
    app.use('/assets', express.static(join(web, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(web, { index: false }));
    // Las direcciones de la web, como /noticias, las resuelve React.
    app.get('/{*ruta}', (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(join(web, 'index.html'));
    });
  }

  const manejarError: ErrorRequestHandler = (error, _req, res, _next) => {
    res.set('Cache-Control', 'no-store');
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Los datos de la consulta no son válidos.' });
    } else if (error.status >= 400 && error.status < 500) {
      res.status(error.status).json({ error: 'No se pudo atender la consulta.' });
    } else {
      console.error(error);
      res.status(500).json({ error: 'Algo falló en el servidor.' });
    }
  };
  app.use(manejarError);
  return app;
}
