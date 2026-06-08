// npm run history -- 2026-05-25 [2026-05-31]: processes one or more past days.
import { connect } from '../db/connection.ts';
import { migrar } from '../db/migrate.ts';
import { findImage } from '../images/search.ts';
import { configuredModel } from '../llm/model.ts';
import { chileDay, endOfDay, addDays } from '../news/dates.ts';
import { readArchives } from '../news/archives.ts';
import { SETTINGS } from '../news/word-lists.ts';
import { processDay } from './process-day.ts';

const [from, to = from] = process.argv.slice(2).filter((a) => a !== '--neon');
if (!from || !to || from > to || to >= chileDay(new Date())) {
  console.error('Usage: npm run history -- 2026-05-25 [2026-05-31]. The dates must be before today.');
  process.exit(1);
}
endOfDay(from);
endOfDay(to);

const pool = connect();
try {
  await migrar(pool);
  for (let day = from; day <= to; day = addDays(day, 1)) {
    console.log(`\n${day}`);
    try {
      const now = endOfDay(day);
      await processDay(await readArchives(now, SETTINGS.hours), now, { pool, model: configuredModel(), search: findImage });
    } catch (error) {
      console.error(`  Error on ${day}: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1; // the other days continue
    }
  }
} finally {
  await pool.end();
}
