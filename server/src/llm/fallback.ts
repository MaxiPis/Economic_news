// Fallback when there is no model or its answer is not usable: simple rules over the text.
import type { Article } from '../news/feeds.ts';
import { mentions, normalize } from '../news/selection.ts';
import { type Analysis, type Topic, unifyKeyword } from './summarize.ts';

// In order: the first one found in the headlines wins.
const RULES: [Topic, RegExp][] = [
  ['markets', /\b(wall street|bolsas?|dolar|ipsa|acciones|mercados?|fed|tasas?|inflacion)\b/],
  ['elections', /\b(eleccion\w*|elector\w*|encuestas?|presidenciales|candidat\w*|balotaje|segunda vuelta)\b/],
  ['protests', /\b(protestas?|manifesta\w*|huelgas?|paro nacional|bloqueos)\b/],
  ['conflict', /\b(ataques?|bombarde\w*|misil\w*|guerra|drones?|ofensiva|militar\w*|tropas|muertos|fallecidos)\b/],
  ['trade', /\b(arancel\w*|comercio|comercial\w*|exporta\w*|importaci\w*)\b/],
  ['energy', /\b(petrole\w*|crudo|gas|energ\w*|opep|ormuz)\b/],
  ['diplomacy', /\b(acuerdos?|pacto|cumbre|onu|canciller\w*|embaja\w*|diploma\w*|tregua|sanciones)\b/],
  ['politics', /\b(president\w*|gobierno|congreso|senado|parlament\w*|ministr\w*)\b/],
];

// Wikipedia articles of the most frequent names, to look for a photo without guessing.
const PEOPLE: Record<string, string> = {
  trump: 'Donald Trump', putin: 'Vladímir Putin', zelenski: 'Volodímir Zelenski', netanyahu: 'Benjamín Netanyahu', milei: 'Javier Milei',
  lula: 'Luiz Inácio Lula da Silva', petro: 'Gustavo Petro', sheinbaum: 'Claudia Sheinbaum', macron: 'Emmanuel Macron', rubio: 'Marco Rubio',
  'rodrigo paz': 'Rodrigo Paz Pereira', 'evo morales': 'Evo Morales', guterres: 'António Guterres', kast: 'José Antonio Kast', 'xi jinping': 'Xi Jinping',
};
const PLACES: Record<string, string> = {
  'wall street': 'Wall Street', ormuz: 'Estrecho de Ormuz', kiev: 'Kiev', habana: 'La Habana', taiwan: 'Taipéi', teheran: 'Teherán',
  moscu: 'Moscú', bruselas: 'Bruselas', pekin: 'Pekín', caracas: 'Caracas',
};

export function analyzeWithoutModel(articles: Article[], keywords: string[]): Analysis {
  // The main title weighs more than the others.
  const search = (text: string) => RULES.find(([, rule]) => rule.test(normalize(text)))?.[0];
  const title = normalize(articles[0]!.title);
  const known = (list: Record<string, string>) => Object.keys(list).filter((n) => mentions(title, n)).map((n) => list[n]!);
  const names = keywords.map(unifyKeyword).filter((p) => /^\p{Lu}/u.test(p));
  return {
    title: articles[0]!.title,
    summary: articles.find((n) => n.description)?.description ?? '',
    keywords: (names.length >= 2 ? names : keywords).slice(0, 4),
    topic: search(articles[0]!.title) ?? search(articles.map((n) => n.title).join('. ')) ?? 'other',
    countries: [],
    people: known(PEOPLE),
    places: known(PLACES),
  };
}
