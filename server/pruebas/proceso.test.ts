import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { crearApp } from '../src/api/app.ts';
import { migrar } from '../src/db/migrar.ts';
import type { Candidato, Imagen } from '../src/imagenes/buscar.ts';
import { procesarDia } from '../src/jobs/procesar.ts';
import type { Modelo } from '../src/llm/modelo.ts';
import type { Nota, ResultadoFeed } from '../src/noticias/feeds.ts';
import { baseDePrueba } from './base.ts';

const LUNES = new Date('2026-03-09T20:00:00Z');
const MARTES = new Date('2026-03-10T20:00:00Z');
let n = 0;
const nota = (medio: string, titulo: string, descripcion: string, fecha: Date): Nota => ({
  medio, titulo, descripcion, fecha, enlace: `https://ejemplo.cl/mundo/${++n}`,
});
const feed = (...notas: Nota[]): ResultadoFeed => ({ fuente: { medio: notas[0]!.medio, url: 'x' }, notas });
const ormuz = (fecha: Date) => [
  nota('A', 'Irán amenaza con cerrar el estrecho de Ormuz a petroleros', 'Sube el petróleo tras la amenaza', fecha),
  nota('B', 'Petroleros evitan el estrecho de Ormuz por amenaza de Irán', 'El petróleo sube 4%', fecha),
];
const japon = (fecha: Date) => nota('C', 'Japón aprueba presupuesto récord de defensa', 'El parlamento votó a favor del gasto militar', fecha);

const modelo: Modelo = {
  nombre: 'simulado',
  async generar(_i, texto) {
    const esOrmuz = texto.includes('Ormuz');
    return JSON.stringify({
      titulo: 'otro título', resumen: esOrmuz ? 'Irán amenaza con cerrar Ormuz y el petróleo sube 4% en los mercados.' : 'El parlamento de Japón aprobó un gasto militar récord.',
      palabras: esOrmuz ? ['Irán', 'Ormuz', 'petróleo'] : ['Japón', 'defensa'], tema: esOrmuz ? 'energia' : 'politica',
      paises: esOrmuz ? ['Irán'] : ['Japón'], personas: [], lugares: esOrmuz ? ['Ormuz'] : [],
    });
  },
};
const foto: Imagen = { url: 'https://upload.wikimedia.org/a.jpg', pagina: 'https://commons.wikimedia.org/a', descripcion: 'Ormuz', autor: 'Ana', licencia: 'CC BY 4.0', licenciaUrl: null };
const buscar = async ({ nombre }: Candidato) => (nombre === 'Ormuz' ? foto : null);

let pool: pg.Pool;
let cerrar: () => Promise<void>;
const dependencias = () => ({ pool, modelo, buscar, avisar: () => {} });
const api = () => request(crearApp(pool));
const contar = async (tabla: string) => (await pool.query(`select count(*)::int as n from ${tabla}`)).rows[0].n;

beforeAll(async () => {
  ({ pool, cerrar } = await baseDePrueba());
  await procesarDia([feed(...ormuz(LUNES)), feed(japon(LUNES))], LUNES, dependencias());
});
afterAll(() => cerrar());

test('las migraciones se pueden repetir', async () => {
  expect(await migrar(pool)).toEqual([]);
});

test('entrega las noticias del día, ordenadas y completas', async () => {
  const { body } = await api().get('/api/news').expect(200);
  expect(body.date).toBe('2026-03-09');
  expect(body.items).toHaveLength(2);
  expect(body.items[0]).toMatchObject({
    position: 1, outletCount: 2, topic: 'energia', keywords: ['Irán', 'Ormuz', 'petróleo'], image: { author: 'Ana', license: 'CC BY 4.0' },
  });
  expect(body.items[0].articles).toHaveLength(2);
  expect(body.items[1].image).toBeNull();
});

test('repetir el mismo día no duplica nada', async () => {
  const antes = await Promise.all(['events', 'daily_rankings', 'keywords'].map(contar));
  await procesarDia([feed(...ormuz(LUNES)), feed(japon(LUNES))], LUNES, dependencias());
  expect(await Promise.all(['events', 'daily_rankings', 'keywords'].map(contar))).toEqual(antes);
});

test('un hecho que sigue al día siguiente conserva su identidad, y un medio caído no detiene el proceso', async () => {
  const caido: ResultadoFeed = { fuente: { medio: 'D', url: 'x' }, notas: [], error: 'HTTP 500' };
  const { avisos } = await procesarDia([feed(...ormuz(MARTES)), caido], MARTES, dependencias());
  expect(avisos).toEqual(['D: HTTP 500']);
  const { body } = await api().get('/api/news?date=2026-03-10').expect(200);
  const detalle = await api().get(`/api/news/${body.items[0].id}`).expect(200);
  expect(detalle.body.otherDays).toMatchObject([{ date: '2026-03-09' }]);
});

test('si no hay noticias, falla y conserva lo guardado', async () => {
  const antes = await contar('daily_rankings');
  await expect(procesarDia([feed(nota('A', 'Gana Colo Colo', '', MARTES))], MARTES, dependencias())).rejects.toThrow(/No encontré/);
  expect(await contar('daily_rankings')).toBe(antes);
  expect((await pool.query("select status from job_runs order by id desc limit 1")).rows[0].status).toBe('fallido');
});

test('si el modelo falla, guarda la descripción del medio', async () => {
  const roto: Modelo = { nombre: 'roto', generar: async () => 'esto no es JSON' };
  const dia = new Date('2026-03-20T20:00:00Z');
  const { noticias, avisos } = await procesarDia([feed(japon(dia))], dia, { ...dependencias(), modelo: roto });
  expect(noticias[0]!.resumen).toBe('El parlamento votó a favor del gasto militar');
  expect(avisos).toHaveLength(1);
});

test('el archivo se recorre por páginas y se filtra por palabra', async () => {
  const todo = await api().get('/api/news/archive').expect(200);
  expect(todo.body).toMatchObject({ page: 1, pages: 1, total: 4 });
  expect(todo.body.items[0].date).toBe('2026-03-20');
  const filtrado = await api().get('/api/news/archive').query({ keyword: 'Ormuz' }).expect(200);
  expect(filtrado.body.total).toBe(2);
});

test('las tendencias cuentan noticias', async () => {
  const { body } = await api().get('/api/keywords/trending').expect(200);
  expect(body.items[0]).toEqual({ keyword: 'Irán', count: 2 });
});

test('rechaza datos inválidos y rutas desconocidas', async () => {
  await api().get('/api/news?date=ayer').expect(400);
  await api().get('/api/news/archive?page=0').expect(400);
  await api().get('/api/news/abc').expect(400);
  await api().get('/api/news/999999').expect(404);
  await api().get('/api/nada').expect(404);
});
