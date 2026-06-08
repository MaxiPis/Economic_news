// npm run daily: processes today's news.
import { connect } from '../db/connection.ts';
import { migrar } from '../db/migrate.ts';
import { findImage } from '../images/search.ts';
import { configuredModel } from '../llm/model.ts';
import { readFeeds } from '../news/feeds.ts';
import { processDay } from './process-day.ts';

const pool = connect();
try {
  await migrar(pool);
  const { day, stories } = await processDay(await readFeeds(), new Date(), { pool, model: configuredModel(), search: findImage });
  console.log(`Done: ${stories.length} stories saved for ${day}.`);
} catch (error) {
  console.error('Error:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
