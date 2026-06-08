import { afterEach, expect, test, vi } from 'vitest';
import { findImage, firstImage } from '../src/images/search.ts';
import { imageCandidates } from '../src/jobs/process-day.ts';

const respond = (page: object, license = 'CC BY-SA 4.0') =>
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json({
      query: {
        pages: [
          url.includes('es.wikipedia')
            ? page
            : { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/a.jpg?utm=1', descriptionurl: 'https://commons.wikimedia.org/a', extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<b>Ana</b>' } } }] },
        ],
      },
    }),
  );
afterEach(() => vi.unstubAllGlobals());
const person = { name: 'Ana Paz', type: 'person' } as const;

test('accepts a public figure and keeps the credit', async () => {
  respond({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'política boliviana' });
  expect(await findImage(person)).toMatchObject({ url: 'https://upload.wikimedia.org/a.jpg', author: 'Ana', license: 'CC BY-SA 4.0' });
});

test('discards namesakes, objects, war images and non-free licenses', async () => {
  respond({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'futbolista española' });
  expect(await findImage(person)).toBeNull();
  respond({ title: 'Escudo', pageimage: 'Policia.jpg', description: 'arma defensiva' });
  expect(await findImage({ name: 'Escudo', type: 'place' })).toBeNull();
  respond({ title: 'Gaza', pageimage: 'Images_of_war.jpg', coordinates: [{}] });
  expect(await findImage({ name: 'Gaza', type: 'place' })).toBeNull();
  respond({ title: 'La Habana', pageimage: 'HavanaMontage.png', coordinates: [{}] });
  expect(await findImage({ name: 'La Habana', type: 'place' })).toBeNull();
  respond({ title: 'Ana Paz', pageimage: 'Ana.jpg', description: 'política' }, 'CC BY-NC 4.0');
  expect(await findImage(person)).toBeNull();
}, 15_000);

test('does not repeat the photo of another story', async () => {
  const photo = { url: 'a', pageUrl: '', description: '', author: '', license: '', licenseUrl: null };
  expect(await firstImage([person], new Set(['a']), async () => photo)).toBeNull();
});

test('only searches for those prominent in the headlines, with whole words', () => {
  const article = (title: string) => ({ title, outlet: 'A', link: title, description: '', date: new Date() });
  const analysis = {
    title: 'Argentina rechaza la exploración petrolera', summary: '', keywords: [], topic: 'energy', countries: [],
    people: ['Gustavo Petro', 'Javier Milei', 'Ana Paz'], places: ['Casa Blanca'],
  } as const;
  const articles = [article(analysis.title), article('Milei responde'), article('Milei viaja'), article('Ana Paz opina')];
  expect(imageCandidates({ ...analysis, keywords: [], countries: [], people: [...analysis.people], places: [...analysis.places] }, articles)).toEqual([
    { name: 'Javier Milei', type: 'person' },
  ]);
});

test('discards the article if Wikipedia leads to another name', async () => {
  respond({ title: 'Casablanca', pageimage: 'Casablanca.jpg', coordinates: [{}] });
  expect(await findImage({ name: 'Casa Blanca', type: 'place' })).toBeNull();
});
