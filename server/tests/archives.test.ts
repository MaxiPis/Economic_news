// Tests of the past archives, with made-up data and no internet.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { endOfDay } from '../src/news/dates.ts';
import { bioBioArticles, cnnArticles, dfArticles, titleFromLink } from '../src/news/archives.ts';

test('the end of the day follows Chile\'s winter and summer time', () => {
  assert.equal(endOfDay('2026-05-25').toISOString(), '2026-05-26T03:59:59.000Z');
  assert.equal(endOfDay('2026-12-25').toISOString(), '2026-12-26T02:59:59.000Z');
  assert.throws(() => endOfDay('25-05-2026'), /is not a valid date/);
  assert.throws(() => endOfDay('2026-02-31'), /is not a valid date/);
});

test('Diario Financiero: uses the image title and the publication day', () => {
  const url = (day: string, mod: string) => `<url><loc>https://df.cl/internacional/x</loc><lastmod>${mod}</lastmod>
    <image:image><image:loc>https://df.cl/artic/${day}/imag/a.jpg</image:loc><image:title><![CDATA[Irán &quot;avanza&quot;]]></image:title></image:image></url>`;
  const [sameDay, edited] = dfArticles(url('20260525', '2026-05-25T21:00:00Z') + url('20260525', '2026-06-04T15:00:00Z'));
  assert.equal(sameDay!.title, 'Irán "avanza"');
  assert.equal(sameDay!.date.toISOString(), '2026-05-25T21:00:00.000Z');
  assert.equal(edited!.date.toISOString(), '2026-05-25T16:00:00.000Z');
});

test('BioBioChile and CNN Chile: the title comes from the link', () => {
  assert.equal(titleFromLink('https://a.cl/mundo/eeuu-e-iran-firman/'), 'Eeuu e iran firman');
  const bio = bioBioArticles('<url><loc>https://b.cl/noticias/internacional/eeuu/2026/05/25/trump-llama.shtml</loc><lastmod>2026-05-25T23:30:00-04:00</lastmod></url>');
  assert.equal(bio[0]!.title, 'Trump llama');
  assert.equal(bio[0]!.date.toISOString(), '2026-05-26T03:30:00.000Z');
  assert.equal(cnnArticles('<url><loc>https://c.cl/mundo/paz/</loc><lastmod>2026-05-25T10:00:00+00:00</lastmod></url>')[0]!.title, 'Paz');
});
