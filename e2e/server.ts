// Server for the browser tests: fixed data in a temporary schema of the local database.
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/src/api/app.ts';
import { saveDay, type Story } from '../server/src/db/store.ts';
import { testDatabase } from '../server/tests/database.ts';

const TITLES = ['Acuerdo por Ormuz', 'Elecciones en Colombia', 'Ataque contra Kiev', 'Protestas en Bolivia', 'El dólar cae'];
const TOPICS = ['diplomacy', 'elections', 'conflict', 'protests', 'markets'];

const stories = (day: string): Story[] =>
  TITLES.map((title, i) => ({
    eventId: null,
    title: `${title} (${day})`,
    summary: `Resumen de ${title}.`,
    topic: TOPICS[i]!,
    countries: [],
    keywords: [title.split(' ').at(-1)!, 'Economía'],
    image: null,
    outlets: ['La Tercera', 'La Nación'],
    articles: ['La Tercera', 'La Nación'].map((outlet, k) => ({
      outlet, title: `${title} según ${outlet}`, link: `https://ejemplo.cl/${day}/${i}/${k}`, description: '', date: new Date(`${day}T12:00:00Z`),
    })),
  }));

const database = await testDatabase();
await saveDay(database.pool, '2026-05-24', stories('2026-05-24'));
await saveDay(database.pool, '2026-05-25', stories('2026-05-25'));
const server = createApp(database.pool, fileURLToPath(new URL('../client/dist', import.meta.url))).listen(4173, '127.0.0.1');

for (const warning of ['SIGTERM', 'SIGINT'] as const) {
  process.once(warning, () => {
    server.close();
    server.closeAllConnections();
    void database.close().then(() => process.exit(0));
  });
}
