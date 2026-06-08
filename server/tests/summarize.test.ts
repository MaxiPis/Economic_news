import { expect, test } from 'vitest';
import type { Article } from '../src/news/feeds.ts';
import { analyze, prepareText, checkAnswer, unifyKeyword } from '../src/llm/summarize.ts';

const article = (title: string, description = ''): Article => ({ outlet: 'A', title, description, link: 'https://a.cl', date: new Date() });
const articles = [article('Trump llama a iran a firmar', 'Estados Unidos espera un acuerdo en 5 días por el Estrecho de Ormuz')];
const response = (changes = {}) =>
  JSON.stringify({
    title: 'Trump llama a Irán a firmar', summary: 'Estados Unidos espera que Irán firme un acuerdo dentro de 5 días.',
    keywords: ['EE.UU.', 'Irán', 'Ormuz', 'Rusia'], topic: 'diplomacy', countries: ['Irán', 'China'], people: ['Donald Trump', 'Vladimir Putin'],
    places: ['Estrecho de Ormuz'], ...changes,
  });

test('accepts a faithful answer and removes what is not in the articles', () => {
  expect(checkAnswer(response(), articles)).toMatchObject({
    title: 'Trump llama a Irán a firmar', keywords: ['EE.UU.', 'Irán', 'Ormuz'], countries: ['Irán'], people: ['Donald Trump'],
  });
});

test('keeps the original title if the model changed the words', () => {
  expect(checkAnswer(response({ title: 'Trump amenaza a Irán' }), articles).title).toBe('Trump llama a iran a firmar');
});

test('rejects an invented number and retries once', async () => {
  expect(() => checkAnswer(response({ summary: 'Estados Unidos espera que Irán firme dentro de 9 días.' }), articles)).toThrow(/number/);
  const responses = ['{}', response()];
  const prompts: string[] = [];
  const model = { name: 'x', generate: async (i: string) => (prompts.push(i), responses.shift()!) };
  expect((await analyze(model, articles)).topic).toBe('diplomacy');
  expect(prompts[1]).toMatch(/rejected/);
});

test('limits the text to 8 articles and keeps the main one first', () => {
  const text = prepareText([article('Principal'), ...Array.from({ length: 12 }, (_, i) => article(`Nota ${i}`, i === 11 ? 'con descripción' : ''))]);
  expect(text.match(/^- /gm)).toHaveLength(8);
  expect(text.split('\n')[0]).toBe('- Principal');
  expect(text).toContain('con descripción');
});

test('unifies the ways of writing EE.UU.', () => {
  expect(['EEUU', 'EE.UU.', 'EE UU', 'Estados Unidos'].map(unifyKeyword)).toEqual(Array(4).fill('EE.UU.'));
  expect(unifyKeyword('Embajada de Estados Unidos')).toBe('Embajada de Estados Unidos');
});
