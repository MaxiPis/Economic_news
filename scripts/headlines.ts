// Entry point: npm run headlines
// For a past day: npm run headlines -- 2026-05-25
import { fileURLToPath } from 'node:url';
import { SOURCES, readFeeds } from '../server/src/news/feeds.ts';
import { chileDay, endOfDay } from '../server/src/news/dates.ts';
import { readArchives } from '../server/src/news/archives.ts';
import { SETTINGS } from '../server/src/news/word-lists.ts';
import { processHeadlines } from './process.ts';

const FILE = fileURLToPath(new URL('./data/titulares.xlsx', import.meta.url));

async function main() {
  const day = process.argv[2];
  const today = chileDay(new Date());
  if (day && day >= today) throw new Error('The date must be before today. For today, leave the date out.');
  const now = day ? endOfDay(day) : new Date();
  console.log(day ? `Looking for news from ${day} in the archives of 5 outlets...` : `Reading ${SOURCES.length} feeds...`);
  const feeds = day ? await readArchives(now, SETTINGS.hours) : await readFeeds();
  for (const { source, articles, error } of feeds) {
    console.log(error ? `  ✗ ${source.outlet}: ${error} (${source.url})` : `  ✓ ${source.outlet}: ${articles.length} articles`);
  }
  const articles = feeds.flatMap((f) => f.articles);
  if (!articles.length) throw new Error('No source responded. The Excel file was not changed.');

  const r = await processHeadlines(articles, now, FILE);

  console.log('\nOutlet: recent articles / articles used');
  for (const outlet of new Set(feeds.map((f) => f.source.outlet))) {
    const count = (list: typeof articles) => list.filter((n) => n.outlet === outlet).length;
    console.log(`  ${outlet}: ${count(r.recent)} / ${count(r.used)}`);
  }
  console.log('\nMost repeated keywords across outlets:');
  console.log('  ' + r.keywords.slice(0, 15).map((p) => `${p.keyword} (${p.outlets.length})`).join(', '));

  console.log(`\nTop 5 for ${r.today}:`);
  r.top.forEach((g, i) => {
    console.log(`  ${i + 1}. ${g.articles[0]!.title}${g.repeated ? ' [repeated from yesterday]' : ''}`);
    console.log(`     ${g.outlets.length} outlet(s), ${g.articles.length} article(s): ${g.outlets.join(', ')}`);
  });
  if (r.top.length < 5) console.log(`  Only found ${r.top.length} events.`);
  if (r.lost) console.log(`\nWarning: ${r.lost} row(s) of that day with your notes no longer appear and were removed.`);
  console.log(`\nSaved to ${FILE}`);
}

main().catch((error) => {
  console.error(`\nError: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
